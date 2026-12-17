import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { requestCreateSchema } from "@/lib/validations";
import { rateLimit } from "@/lib/rateLimit";
import { resolveTenantLocation } from "@/lib/tenant";
import { sendEmailInBackground } from "@/lib/mail";
import { newRequestEmail } from "@/lib/emails";
import { effectiveHoldStatus } from "@/lib/holds";
import { expireHold } from "@/lib/holdSweep";

const REQUEST_INCLUDE = {
  patient: { select: { id: true, name: true, email: true } },
  pharmacy: { select: { id: true, name: true } },
  location: true,
  medicine: true,
  /** SPECS 7A: the reserve attached to this request, if any. */
  hold: true,
} as const;

export async function GET(req: NextRequest) {
  const session = await getServerSession(authOptions);
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const where =
    session.user.role === "PHARMACY"
      ? { pharmacyId: session.user.pharmacyId ?? "" }
      : { patientId: session.user.id };

  const fetchRequests = () =>
    prisma.request.findMany({ where, include: REQUEST_INCLUDE, orderBy: { createdAt: "desc" } });

  let requests = await fetchRequests();

  // SPECS 7A D4 (lazy): persist any lapsed hold transition before rendering,
  // so no view ever shows a dead hold as live. The filter is in-memory and
  // usually empty; the shared guarded transition is a no-op when the cron
  // already expired the hold, so stock is restored and emails fire exactly once.
  const now = new Date();
  const lapsed = requests.filter(
    (r) => r.hold && r.hold.status !== "EXPIRED" && effectiveHoldStatus(r.hold, now) === "EXPIRED"
  );
  if (lapsed.length > 0) {
    for (const r of lapsed) {
      try {
        await expireHold(r.hold!.id, now);
      } catch (error) {
        console.error(`[holds] lazy expiry failed for ${r.hold!.id}:`, error);
      }
    }
    requests = await fetchRequests();
  }

  return NextResponse.json({ requests });
}

export async function POST(req: NextRequest) {
  try {
    const limited = await rateLimit(req, 20, 60000);
    if (limited) return limited;

    const session = await getServerSession(authOptions);
    if (!session || session.user.role !== "PATIENT") {
      return NextResponse.json({ error: "Only patients can create requests" }, { status: 403 });
    }

    const body = await req.json();
    const parsed = requestCreateSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: "Validation failed", fieldErrors: parsed.error.flatten().fieldErrors },
        { status: 400 }
      );
    }

    const { pharmacyId, medicineId, locationId } = parsed.data;

    const [pharmacy, medicine] = await Promise.all([
      prisma.pharmacy.findUnique({
        where: { id: pharmacyId },
        include: { user: { select: { email: true } } },
      }),
      prisma.medicine.findUnique({ where: { id: medicineId } }),
    ]);

    if (!pharmacy) return NextResponse.json({ error: "Pharmacy not found" }, { status: 404 });
    if (!medicine) return NextResponse.json({ error: "Medicine not found" }, { status: 404 });

    const location = await resolveTenantLocation(pharmacyId, locationId ?? null);
    if (!location) return NextResponse.json({ error: "Branch not found" }, { status: 404 });

    const request = await prisma.request.create({
      data: {
        patientId: session.user.id,
        pharmacyId,
        locationId: location.id,
        medicineId,
        status: "PENDING",
      },
      include: {
        patient: { select: { id: true, name: true, email: true } },
        pharmacy: { select: { id: true, name: true } },
        location: true,
        medicine: { select: { id: true, genericName: true, brandName: true, strength: true } },
      },
    });

    // Notify the pharmacy owner so new requests don't sit unseen.
    if (pharmacy.user?.email) {
      const medicineLabel = `${request.medicine.genericName} (${request.medicine.brandName})`;
      const tpl = newRequestEmail({
        pharmacyName: pharmacy.name,
        patientName: request.patient.name,
        medicineLabel,
      });
      sendEmailInBackground({
        to: pharmacy.user.email,
        subject: tpl.subject,
        text: tpl.text,
        html: tpl.html,
      });
    }

    return NextResponse.json({ request }, { status: 201 });
  } catch (error) {
    console.error("Create request error:", error);
    return NextResponse.json({ error: "Something went wrong. Please try again." }, { status: 500 });
  }
}
