import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { holdActionSchema } from "@/lib/validations";
import { runInTransaction } from "@/lib/dbTransaction";
import {
  DEFAULT_HOLD_HOURS,
  effectiveHoldStatus,
  generateHoldCode,
  holdExpiry,
} from "@/lib/holds";
import { expireHold } from "@/lib/holdSweep";
import { sendEmailInBackground } from "@/lib/mail";
import { holdCancelledEmail, holdConfirmedEmail, holdDeclinedEmail } from "@/lib/emails";

/**
 * SPECS 7A: act on a hold.
 * - Pharmacy (owner): CONFIRM (commits stock + issues the pickup code),
 *   DECLINE, PICKED_UP.
 * - Patient (owner): CANCEL (restores stock if the hold was confirmed).
 *
 * Every transition is guarded by a conditional update, so a double-tap, two
 * staff members, or the expiry sweep can never apply a transition twice.
 */

/** Thrown inside the transaction to roll it back and surface a 409. */
class HoldConflict extends Error {
  constructor(readonly reason: "state" | "stock", readonly available?: number) {
    super("hold conflict");
  }
}

const HOLD_INCLUDE = {
  request: {
    include: {
      patient: { select: { id: true, name: true, email: true } },
      pharmacy: { select: { id: true, name: true } },
      location: { select: { id: true, name: true, address: true, latitude: true, longitude: true } },
      medicine: { select: { id: true, genericName: true, brandName: true, strength: true } },
    },
  },
} as const;

function conflict(message: string) {
  return NextResponse.json({ error: message }, { status: 409 });
}

function statusPhrase(status: string) {
  return status.toLowerCase().replace("_", " ");
}

function medicineLabel(medicine: { genericName: string; brandName: string; strength: string }) {
  return `${medicine.genericName} (${medicine.brandName}) ${medicine.strength}`;
}

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const session = await getServerSession(authOptions);
    if (!session) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    let body: unknown;
    try {
      body = await req.json();
    } catch {
      return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
    }

    const parsed = holdActionSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Validation failed", fieldErrors: parsed.error.flatten().fieldErrors },
        { status: 400 }
      );
    }

    let hold = await prisma.hold.findUnique({ where: { id }, include: HOLD_INCLUDE });
    if (!hold) return NextResponse.json({ error: "Hold not found" }, { status: 404 });

    const action = parsed.data.action;
    const isPharmacyOwner =
      session.user.role === "PHARMACY" && session.user.pharmacyId === hold.request.pharmacyId;
    const isPatientOwner =
      session.user.role === "PATIENT" && session.user.id === hold.request.patientId;
    const allowed =
      action === "CANCEL"
        ? isPatientOwner
        : isPharmacyOwner && (action === "CONFIRM" || action === "DECLINE" || action === "PICKED_UP");
    if (!allowed) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

    const now = new Date();
    const stockWhere = {
      locationId_medicineId: {
        locationId: hold.request.locationId,
        medicineId: hold.request.medicineId,
      },
    };

    // SPECS 7A D4 (lazy): persist any lapsed transition before acting, so no
    // action runs against a hold that is already dead. Guarded and shared with
    // the cron — whichever side runs first wins.
    if (hold.status !== "EXPIRED" && effectiveHoldStatus(hold, now) === "EXPIRED") {
      await expireHold(id, now);
      const reread = await prisma.hold.findUnique({ where: { id }, include: HOLD_INCLUDE });
      if (!reread) return NextResponse.json({ error: "Hold not found" }, { status: 404 });
      hold = reread;
    }

    switch (parsed.data.action) {
      case "CONFIRM": {
        if (hold.status !== "PENDING") {
          return conflict(`This hold is already ${statusPhrase(hold.status)}.`);
        }
        const hours = parsed.data.durationHours ?? DEFAULT_HOLD_HOURS;
        const code = generateHoldCode();
        const expiresAt = holdExpiry(now, hours);

        try {
          await runInTransaction(async (tx) => {
            // Stock first: if it no longer covers the hold, throw before the
            // claim is written so nothing partial can commit.
            const stock = await tx.pharmacyStock.findUnique({ where: stockWhere });
            if (!stock || stock.quantity < hold.quantity) {
              throw new HoldConflict("stock", stock?.quantity ?? 0);
            }
            // Guard: a second confirm (double-tap, two staff) affects 0 rows.
            const claimed = await tx.hold.updateMany({
              where: { id, status: "PENDING" },
              data: { status: "CONFIRMED", code, expiresAt, confirmedAt: now },
            });
            if (claimed.count === 0) throw new HoldConflict("state");
            // The conditional decrement is the lock: a concurrent writer that
            // moved the quantity makes this affect 0 rows.
            const decremented = await tx.pharmacyStock.updateMany({
              where: { id: stock.id, quantity: { gte: hold.quantity } },
              data: { quantity: { decrement: hold.quantity } },
            });
            if (decremented.count === 0) throw new HoldConflict("stock", stock.quantity);

            await tx.stockHistory.create({
              data: {
                pharmacyId: hold.request.pharmacyId,
                medicineId: hold.request.medicineId,
                oldQuantity: stock.quantity,
                newQuantity: stock.quantity - hold.quantity,
                delta: -hold.quantity,
                note: `HELD ${hold.quantity} for pickup (${code})`,
                createdById: session.user.id,
              },
            });
            // Confirming a hold answers the underlying request too (SPECS 7A
            // D6); the confirmation email supersedes the generic status mail.
            await tx.request.update({
              where: { id: hold.requestId },
              data: { status: "AVAILABLE" },
            });
          });
        } catch (error) {
          if (error instanceof HoldConflict) {
            if (error.reason === "state") return conflict("This hold was already actioned.");
            return conflict(
              `Stock changed since this hold was placed — ${error.available ?? 0} left. Adjust the quantity or decline.`
            );
          }
          throw error;
        }

        // Tell the patient: the code, the window, and the way there.
        const confirmTpl = holdConfirmedEmail({
          patientName: hold.request.patient.name,
          pharmacyName: hold.request.pharmacy.name,
          medicineLabel: medicineLabel(hold.request.medicine),
          quantity: hold.quantity,
          code,
          expiresAt,
          address: hold.request.location.address,
          latitude: hold.request.location.latitude,
          longitude: hold.request.location.longitude,
        });
        sendEmailInBackground({
          to: hold.request.patient.email,
          subject: confirmTpl.subject,
          text: confirmTpl.text,
          html: confirmTpl.html,
        });

        const updated = await prisma.hold.findUnique({ where: { id }, include: HOLD_INCLUDE });
        return NextResponse.json({ hold: updated });
      }

      case "DECLINE": {
        if (hold.status !== "PENDING") {
          return conflict(`This hold is already ${statusPhrase(hold.status)}.`);
        }
        const declined = await prisma.hold.updateMany({
          where: { id, status: "PENDING" },
          data: { status: "DECLINED" },
        });
        if (declined.count === 0) return conflict("This hold was already actioned.");
        // Pending holds never moved stock, so there is nothing to restore.
        const declineTpl = holdDeclinedEmail({
          patientName: hold.request.patient.name,
          pharmacyName: hold.request.pharmacy.name,
          medicineLabel: medicineLabel(hold.request.medicine),
        });
        sendEmailInBackground({
          to: hold.request.patient.email,
          subject: declineTpl.subject,
          text: declineTpl.text,
          html: declineTpl.html,
        });
        const updated = await prisma.hold.findUnique({ where: { id }, include: HOLD_INCLUDE });
        return NextResponse.json({ hold: updated });
      }

      case "PICKED_UP": {
        if (hold.status === "EXPIRED") {
          return conflict("This hold expired and its stock was released — the patient can reserve again.");
        }
        if (hold.status !== "CONFIRMED") {
          return conflict(`This hold is not active — it is already ${statusPhrase(hold.status)}.`);
        }
        try {
          await runInTransaction(async (tx) => {
            const updated = await tx.hold.updateMany({
              where: { id, status: "CONFIRMED", OR: [{ expiresAt: null }, { expiresAt: { gt: now } }] },
              data: { status: "PICKED_UP", pickedUpAt: now },
            });
            if (updated.count === 0) throw new HoldConflict("state");
            // Stock was committed at confirm time; this row closes the ledger
            // so the counter match is auditable.
            const stock = await tx.pharmacyStock.findUnique({ where: stockWhere });
            const quantity = stock?.quantity ?? 0;
            await tx.stockHistory.create({
              data: {
                pharmacyId: hold.request.pharmacyId,
                medicineId: hold.request.medicineId,
                oldQuantity: quantity,
                newQuantity: quantity,
                delta: 0,
                note: hold.code ? `PICKED UP (${hold.code})` : "PICKED UP",
                createdById: session.user.id,
              },
            });
          });
        } catch (error) {
          if (error instanceof HoldConflict) return conflict("This hold was already actioned.");
          throw error;
        }
        const updated = await prisma.hold.findUnique({ where: { id }, include: HOLD_INCLUDE });
        return NextResponse.json({ hold: updated });
      }

      case "CANCEL": {
        if (hold.status !== "PENDING" && hold.status !== "CONFIRMED") {
          return conflict(`This hold is already ${statusPhrase(hold.status)}.`);
        }
        const wasConfirmed = hold.status === "CONFIRMED";
        try {
          await runInTransaction(async (tx) => {
            const cancelled = await tx.hold.updateMany({
              where: { id, status: hold.status },
              data: { status: "CANCELLED" },
            });
            if (cancelled.count === 0) throw new HoldConflict("state");
            if (!wasConfirmed) return;
            // Only a confirmed hold moved stock. Restore it while the row
            // exists — a product the pharmacy deleted stays deleted; the Hold
            // row itself records the outcome.
            const stock = await tx.pharmacyStock.findUnique({ where: stockWhere });
            if (!stock) return;
            await tx.pharmacyStock.update({
              where: { id: stock.id },
              data: { quantity: { increment: hold.quantity } },
            });
            await tx.stockHistory.create({
              data: {
                pharmacyId: hold.request.pharmacyId,
                medicineId: hold.request.medicineId,
                oldQuantity: stock.quantity,
                newQuantity: stock.quantity + hold.quantity,
                delta: hold.quantity,
                note: `HOLD CANCELLED — ${hold.quantity} released`,
                createdById: session.user.id,
              },
            });
          });
        } catch (error) {
          if (error instanceof HoldConflict) return conflict("This hold was already actioned.");
          throw error;
        }
        // Tell the pharmacy the stock is free again (if it ever was committed).
        const cancelPharmacy = await prisma.pharmacy.findUnique({
          where: { id: hold.request.pharmacyId },
          select: { name: true, user: { select: { email: true } } },
        });
        if (cancelPharmacy?.user?.email) {
          const cancelTpl = holdCancelledEmail({
            pharmacyName: cancelPharmacy.name,
            patientName: hold.request.patient.name,
            medicineLabel: medicineLabel(hold.request.medicine),
            quantity: hold.quantity,
            released: wasConfirmed,
          });
          sendEmailInBackground({
            to: cancelPharmacy.user.email,
            subject: cancelTpl.subject,
            text: cancelTpl.text,
            html: cancelTpl.html,
          });
        }
        const updated = await prisma.hold.findUnique({ where: { id }, include: HOLD_INCLUDE });
        return NextResponse.json({ hold: updated });
      }

      default:
        return NextResponse.json({ error: "Unknown action" }, { status: 400 });
    }
  } catch (error) {
    console.error("Update hold error:", error);
    return NextResponse.json({ error: "Something went wrong. Please try again." }, { status: 500 });
  }
}