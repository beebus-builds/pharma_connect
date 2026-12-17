import { NextRequest, NextResponse } from "next/server";
import { sweepExpiredHolds } from "@/lib/holdSweep";

export const dynamic = "force-dynamic";

/**
 * SPECS 7A: daily hold-expiry sweep. Expires confirmed holds past their window
 * (restoring the committed stock) and pending holds the pharmacy ignored for
 * 48 h. The lazy read-path sweeps share the same guarded transitions, so this
 * cron is the backstop that makes expiry emails independent of user visits.
 */
export async function GET(req: NextRequest) {
  const secret = process.env.CRON_SECRET?.trim();
  if (!secret) {
    return NextResponse.json({ error: "CRON_SECRET not configured" }, { status: 503 });
  }
  const auth = req.headers.get("authorization");
  if (auth !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const result = await sweepExpiredHolds();
  return NextResponse.json({ ok: true, ...result });
}