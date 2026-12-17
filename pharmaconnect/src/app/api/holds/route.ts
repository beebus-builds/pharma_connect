import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { holdCreateSchema } from "@/lib/validations";
import { rateLimit } from "@/lib/rateLimit";
import { resolveTenantLocation } from "@/lib/tenant";
import { runInTransaction } from "@/lib/dbTransaction";
import { isExpired } from "@/lib/inventory";
import { MAX_HOLD_QUANTITY } from "@/lib/holds";
import { sendEmailInBackground } from "@/lib/mail";
import { newHoldRequestEmail } from "@/lib/emails";

/**
 * SPECS 7A: create a Reserve & Hold. Creates the Request and its Hold in one
 * transaction. Stock is NOT touched here — the pharmacy's confirm commits it
 * (see /api/holds/[id]).
 */
export async function POST(req: NextRequest) {
  const limited = await rateLimit(req, 10, 60_000);
  if (limited) return limited;

  try {
    const session = await getServerSession(authOptions);
    if (!session || session.user.role !== "PATIENT") {
      return NextResponse.json({ error: "Only patients can reserve medicines" }, { status: 403 });
    }

    let body: unknown;
    try {
      body = await req.json();
    } catch {
      return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
    }

    const parsed = holdCreateSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Validation failed", fieldErrors: parsed.error.flatten().fieldErrors },
        { status: 400 }
      );
    }

    const { pharmacyId, medicineId, quantity, note } = parsed.data;

    const [pharmacy, medicine] = await Promise.all([
      prisma.pharmacy.findUnique({
        where: { id: pharmacyId },
        select: { id: true, name: true, user: { select: { email: true } } },
      }),
      prisma.medicine.findUnique({
        where: { id: medicineId },
        select: { id: true, genericName: true, brandName: true, strength: true },
      }),
    ]);

    if (!pharmacy) return NextResponse.json({ error: "Pharmacy not found" }, { status: 404 });
    if (!medicine) return NextResponse.json({ error: "Medicine not found" }, { status: 404 });

    const location = await resolveTenantLocation(pharmacyId, parsed.data.locationId ?? null);
    if (!location) return NextResponse.json({ error: "Pharmacy or branch not found" }, { status: 404 });

    const stock = await prisma.pharmacyStock.findUnique({
      where: { locationId_medicineId: { locationId: location.id, medicineId } },
    });
    if (!stock || stock.quantity <= 0) {
      return NextResponse.json(
        { error: "This medicine is out of stock at this branch — send a regular request instead." },
        { status: 409 }
      );
    }
    if (isExpired(stock.expiryDate)) {
      return NextResponse.json(
        { error: "This batch is expired — the pharmacy has to refresh it before it can be reserved." },
        { status: 409 }
      );
    }

    // Idempotency: one live hold per patient/branch/medicine. A double-tap or
    // retry returns the existing hold instead of stacking duplicates. Best
    // effort by design — the rate limit closes the check-then-create window
    // for practical purposes; a hard guarantee would need denormalised columns.
    const existing = await prisma.hold.findFirst({
      where: {
        status: { in: ["PENDING", "CONFIRMED"] },
        request: { patientId: session.user.id, locationId: location.id, medicineId },
      },
    });
    if (existing) {
      return NextResponse.json({ hold: existing, requestId: existing.requestId, alreadyReserved: true });
    }

    // The dialog clamps, the server re-clamps: asking for 12 of 3 in stock
    // reserves 3, it does not fail.
    const capped = Math.min(quantity, MAX_HOLD_QUANTITY, stock.quantity);

    const { request, hold } = await runInTransaction(async (tx) => {
      const created = await tx.request.create({
        data: {
          patientId: session.user.id,
          pharmacyId,
          locationId: location.id,
          medicineId,
          status: "PENDING",
        },
      });
      const holdRow = await tx.hold.create({
        data: { requestId: created.id, quantity: capped, note: note ?? null },
      });
      return { request: created, hold: holdRow };
    });

    // Notify the pharmacy owner so the reserve doesn't sit unseen.
    if (pharmacy.user?.email) {
      const tpl = newHoldRequestEmail({
        pharmacyName: pharmacy.name,
        patientName: session.user.name ?? "A patient",
        medicineLabel: `${medicine.genericName} (${medicine.brandName}) ${medicine.strength}`,
        quantity: capped,
        note: note ?? null,
      });
      sendEmailInBackground({
        to: pharmacy.user.email,
        subject: tpl.subject,
        text: tpl.text,
        html: tpl.html,
      });
    }

    return NextResponse.json({ request, hold }, { status: 201 });
  } catch (error) {
    console.error("Create hold error:", error);
    return NextResponse.json({ error: "Something went wrong. Please try again." }, { status: 500 });
  }
}