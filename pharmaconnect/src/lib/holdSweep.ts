import { prisma } from "@/lib/prisma";
import { runInTransaction } from "@/lib/dbTransaction";
import { sendEmailInBackground } from "@/lib/mail";
import { holdExpiredEmail } from "@/lib/emails";
import { effectiveHoldStatus, PENDING_TTL_MS } from "@/lib/holds";

/**
 * SPECS 7A D4: the single guarded path that expires a lapsed hold — shared by
 * the lazy read-path sweep (GET /api/requests, PATCH /api/holds/[id]) and the
 * daily cron. The status guard means whichever side runs first wins and the
 * other is a no-op: stock is restored exactly once and each party is emailed
 * exactly once.
 */

const HOLD_EMAIL_INCLUDE = {
  request: {
    include: {
      patient: { select: { name: true, email: true } },
      pharmacy: { select: { name: true, user: { select: { email: true } } } },
      medicine: { select: { genericName: true, brandName: true, strength: true } },
    },
  },
} as const;

/**
 * Expire one hold if — and only if — it has lapsed (confirmed past
 * `expiresAt`, or pending beyond the TTL). Returns true when this call won
 * the transition; false for a non-candidate, a missing row, or a lost race.
 */
export async function expireHold(holdId: string, now = new Date()): Promise<boolean> {
  const hold = await prisma.hold.findUnique({ where: { id: holdId }, include: HOLD_EMAIL_INCLUDE });
  if (!hold) return false;

  // Only a stored PENDING/CONFIRMED row that has lapsed is a candidate.
  if (hold.status === "EXPIRED") return false;
  if (effectiveHoldStatus(hold, now) !== "EXPIRED") return false;

  const wasConfirmed = hold.status === "CONFIRMED";
  const medicineLabel = `${hold.request.medicine.genericName} (${hold.request.medicine.brandName}) ${hold.request.medicine.strength}`;

  if (wasConfirmed) {
    const released = await runInTransaction(async (tx) => {
      const expired = await tx.hold.updateMany({
        where: { id: holdId, status: "CONFIRMED" },
        data: { status: "EXPIRED" },
      });
      if (expired.count === 0) return false; // lost the race — someone else acted
      // Restore the committed stock while the row exists. A product the
      // pharmacy deleted stays deleted; the Hold row records the outcome.
      const stock = await tx.pharmacyStock.findUnique({
        where: {
          locationId_medicineId: {
            locationId: hold.request.locationId,
            medicineId: hold.request.medicineId,
          },
        },
      });
      if (!stock) return true;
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
          note: `HOLD EXPIRED — ${hold.quantity} released`,
        },
      });
      return true;
    });
    if (!released) return false;
  } else {
    const expired = await prisma.hold.updateMany({
      where: { id: holdId, status: "PENDING" },
      data: { status: "EXPIRED" },
    });
    if (expired.count === 0) return false;
  }

  // Winner of the guard sends the emails — exactly once per hold. A pending
  // hold never moved stock, so there is nothing to release, but the patient
  // still deserves to know their request died (SPECS 7A §6).
  const common = {
    patientName: hold.request.patient.name,
    pharmacyName: hold.request.pharmacy.name,
    medicineLabel,
    quantity: hold.quantity,
    confirmed: wasConfirmed,
  };
  if (hold.request.patient.email) {
    const tpl = holdExpiredEmail({ ...common, audience: "patient" });
    sendEmailInBackground({
      to: hold.request.patient.email,
      subject: tpl.subject,
      text: tpl.text,
      html: tpl.html,
    });
  }
  if (hold.request.pharmacy.user?.email) {
    const tpl = holdExpiredEmail({ ...common, audience: "pharmacy" });
    sendEmailInBackground({
      to: hold.request.pharmacy.user.email,
      subject: tpl.subject,
      text: tpl.text,
      html: tpl.html,
    });
  }

  return true;
}

/** Bound the run so a pathological backlog can't time the function out; the next tick finishes the rest. */
export const SWEEP_BATCH = 1000;

/** Daily cron body: expire every lapsed hold. One bad row never stops the sweep. */
export async function sweepExpiredHolds(
  now = new Date()
): Promise<{ checked: number; expired: number }> {
  const candidates = await prisma.hold.findMany({
    where: {
      OR: [
        { status: "CONFIRMED", expiresAt: { lt: now } },
        { status: "PENDING", createdAt: { lt: new Date(now.getTime() - PENDING_TTL_MS) } },
      ],
    },
    select: { id: true },
    take: SWEEP_BATCH,
  });

  let expired = 0;
  for (const candidate of candidates) {
    try {
      if (await expireHold(candidate.id, now)) expired += 1;
    } catch (error) {
      console.error(`[holds] sweep failed for ${candidate.id}:`, error);
    }
  }
  return { checked: candidates.length, expired };
}