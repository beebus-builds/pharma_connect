import { describe, it, expect, vi, beforeEach } from "vitest";
import { NextRequest } from "next/server";

// `vi.mock` factories are hoisted above the imports, so the shared spies have
// to be created with `vi.hoisted` (same pattern as the other API tests). The
// transaction helper is mocked to run its callback against the same spy bag,
// which keeps the route's tx usage assertable.
const { prisma, tx, getServerSession, resolveTenantLocation, runInTransaction, mailSend, expireHold } =
  vi.hoisted(() => {
  const tx = {
    request: { create: vi.fn(), update: vi.fn() },
    hold: { create: vi.fn(), updateMany: vi.fn() },
    pharmacyStock: { findUnique: vi.fn(), updateMany: vi.fn(), update: vi.fn() },
    stockHistory: { create: vi.fn() },
  };
  const prisma = {
    pharmacy: { findUnique: vi.fn() },
    medicine: { findUnique: vi.fn() },
    pharmacyStock: { findUnique: vi.fn() },
    hold: { findFirst: vi.fn(), findUnique: vi.fn(), updateMany: vi.fn() },
  };
  return {
    prisma,
    tx,
    getServerSession: vi.fn(),
    resolveTenantLocation: vi.fn(
      async (): Promise<{ id: string; name: string } | null> => ({ id: "loc1", name: "Main branch" })
    ),
    runInTransaction: vi.fn(async (fn: (client: typeof tx) => Promise<unknown>) => fn(tx)),
    mailSend: vi.fn(),
    expireHold: vi.fn(async () => true),
  };
  });

vi.mock("@/lib/prisma", () => ({ prisma }));
vi.mock("@/lib/dbTransaction", () => ({ runInTransaction }));
vi.mock("@/lib/tenant", () => ({ resolveTenantLocation }));
vi.mock("next-auth", () => ({ getServerSession }));
vi.mock("@/lib/auth", () => ({ authOptions: {} }));
vi.mock("@/lib/rateLimit", () => ({ rateLimit: vi.fn(async () => null) }));
vi.mock("@/lib/mail", () => ({ sendEmailInBackground: mailSend }));
vi.mock("@/lib/holdSweep", () => ({ expireHold }));

import { POST } from "../holds/route";
import { PATCH } from "../holds/[id]/route";

const PATIENT = { id: "pat1", name: "Ram", email: "ram@example.com", role: "PATIENT" };
const PHARMACY = {
  id: "pharma-user-1",
  name: "Staff",
  email: "staff@himalaya.test",
  role: "PHARMACY",
  pharmacyId: "ph1",
};
const OTHER_PHARMACY = { ...PHARMACY, id: "pharma-user-2", pharmacyId: "ph2" };

/** The look-alike-free code alphabet from lib/holds. */
const CODE_RE = /^[2-9A-HJ-NP-Z]{6}$/;

function holdFixture(overrides: Record<string, unknown> = {}) {
  return {
    id: "h1",
    requestId: "r1",
    status: "PENDING",
    quantity: 2,
    code: null,
    expiresAt: null,
    note: null,
    confirmedAt: null,
    pickedUpAt: null,
    createdAt: new Date(),
    updatedAt: new Date(),
    request: {
      id: "r1",
      patientId: "pat1",
      pharmacyId: "ph1",
      locationId: "loc1",
      medicineId: "med1",
      status: "PENDING",
      createdAt: new Date(),
      patient: { id: "pat1", name: "Ram", email: "ram@example.com" },
      pharmacy: { id: "ph1", name: "Himalaya Medical" },
      location: { id: "loc1", name: "Main branch", address: "New Road, Kathmandu" },
      medicine: { id: "med1", genericName: "Paracetamol", brandName: "Napa", strength: "500mg" },
    },
    ...overrides,
  };
}

const stockRow = (quantity: number, expiryDate: Date | null = null) => ({
  id: "st1",
  pharmacyId: "ph1",
  locationId: "loc1",
  medicineId: "med1",
  quantity,
  expiryDate,
});

const confirmedAt = () => new Date(Date.now() + 60 * 60 * 1000);

function postReq(body: unknown) {
  return new NextRequest("https://pharmaconnect.test/api/holds", {
    method: "POST",
    body: typeof body === "string" ? body : JSON.stringify(body),
    headers: { "content-type": "application/json" },
  });
}

function patchReq(body: unknown) {
  return new NextRequest("https://pharmaconnect.test/api/holds/h1", {
    method: "PATCH",
    body: typeof body === "string" ? body : JSON.stringify(body),
    headers: { "content-type": "application/json" },
  });
}

const patchCtx = { params: Promise.resolve({ id: "h1" }) };

beforeEach(() => {
  vi.clearAllMocks();
  getServerSession.mockResolvedValue(null);
  prisma.pharmacy.findUnique.mockResolvedValue({
    id: "ph1",
    name: "Himalaya Medical",
    user: { email: "staff@himalaya.test" },
  });
  prisma.medicine.findUnique.mockResolvedValue({ id: "med1" });
  prisma.pharmacyStock.findUnique.mockResolvedValue(stockRow(5));
  prisma.hold.findFirst.mockResolvedValue(null);
  prisma.hold.findUnique.mockResolvedValue(holdFixture());
  prisma.hold.updateMany.mockResolvedValue({ count: 1 });
  tx.request.create.mockResolvedValue({ id: "r1" });
  tx.request.update.mockResolvedValue({ id: "r1", status: "AVAILABLE" });
  tx.hold.create.mockResolvedValue({
    id: "h1",
    requestId: "r1",
    status: "PENDING",
    quantity: 2,
    code: null,
    expiresAt: null,
    note: null,
  });
  tx.hold.updateMany.mockResolvedValue({ count: 1 });
  tx.pharmacyStock.findUnique.mockResolvedValue(stockRow(5));
  tx.pharmacyStock.updateMany.mockResolvedValue({ count: 1 });
  tx.pharmacyStock.update.mockResolvedValue(stockRow(7));
  tx.stockHistory.create.mockResolvedValue({ id: "sh1" });
});

describe("POST /api/holds", () => {
  it("403s guests and non-patients", async () => {
    expect((await POST(postReq({ pharmacyId: "ph1", medicineId: "med1" }))).status).toBe(403);
    getServerSession.mockResolvedValue({ user: PHARMACY });
    expect((await POST(postReq({ pharmacyId: "ph1", medicineId: "med1" }))).status).toBe(403);
    expect(runInTransaction).not.toHaveBeenCalled();
  });

  it("400s malformed, empty and out-of-range bodies", async () => {
    getServerSession.mockResolvedValue({ user: PATIENT });
    expect((await POST(postReq("{not json"))).status).toBe(400);
    expect((await POST(postReq({}))).status).toBe(400);
    expect((await POST(postReq({ pharmacyId: "ph1", medicineId: "med1", quantity: 0 }))).status).toBe(400);
    expect((await POST(postReq({ pharmacyId: "ph1", medicineId: "med1", quantity: 1001 }))).status).toBe(400);
    expect((await POST(postReq({ pharmacyId: "ph1", medicineId: "med1", quantity: 2.5 }))).status).toBe(400);
    expect(runInTransaction).not.toHaveBeenCalled();
  });

  it("404s an unknown pharmacy, medicine or branch", async () => {
    getServerSession.mockResolvedValue({ user: PATIENT });
    prisma.pharmacy.findUnique.mockResolvedValue(null);
    expect((await POST(postReq({ pharmacyId: "nope", medicineId: "med1" }))).status).toBe(404);

    prisma.pharmacy.findUnique.mockResolvedValue({ id: "ph1" });
    prisma.medicine.findUnique.mockResolvedValue(null);
    expect((await POST(postReq({ pharmacyId: "ph1", medicineId: "nope" }))).status).toBe(404);

    prisma.medicine.findUnique.mockResolvedValue({ id: "med1" });
    resolveTenantLocation.mockResolvedValueOnce(null);
    expect((await POST(postReq({ pharmacyId: "ph1", medicineId: "med1" }))).status).toBe(404);
  });

  it("409s out-of-stock and expired batches without opening a transaction", async () => {
    getServerSession.mockResolvedValue({ user: PATIENT });
    prisma.pharmacyStock.findUnique.mockResolvedValue(stockRow(0));
    expect((await POST(postReq({ pharmacyId: "ph1", medicineId: "med1" }))).status).toBe(409);

    prisma.pharmacyStock.findUnique.mockResolvedValue(stockRow(4, new Date("2026-12-01T00:00:00Z")));
    const res = await POST(postReq({ pharmacyId: "ph1", medicineId: "med1" }));
    expect(res.status).toBe(409);
    await expect(res.json()).resolves.toMatchObject({ error: expect.stringContaining("expired") });
    expect(runInTransaction).not.toHaveBeenCalled();
  });

  it("creates the request and a pending hold in one transaction", async () => {
    getServerSession.mockResolvedValue({ user: PATIENT });
    const res = await POST(
      postReq({ pharmacyId: "ph1", medicineId: "med1", quantity: 2, note: "  for my father  " })
    );
    expect(res.status).toBe(201);
    expect(tx.request.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          patientId: "pat1",
          pharmacyId: "ph1",
          locationId: "loc1",
          medicineId: "med1",
          status: "PENDING",
        }),
      })
    );
    expect(tx.hold.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ requestId: "r1", quantity: 2, note: "for my father" }),
      })
    );
    const body = await res.json();
    expect(body.hold).toBeDefined();
    // The pharmacy hears about the reserve immediately.
    expect(mailSend).toHaveBeenCalledTimes(1);
    expect(mailSend.mock.calls[0][0]).toMatchObject({ to: "staff@himalaya.test" });
  });

  it("clamps the ask to the per-hold cap and to available stock", async () => {
    getServerSession.mockResolvedValue({ user: PATIENT });
    // SPECS 7A: asking for 12 of 3 in stock reserves 3 — it does not fail.
    prisma.pharmacyStock.findUnique.mockResolvedValue(stockRow(3));
    await POST(postReq({ pharmacyId: "ph1", medicineId: "med1", quantity: 12 }));
    expect(tx.hold.create).toHaveBeenLastCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ quantity: 3 }) })
    );

    // Plenty in stock: the per-hold anti-hoarding cap still applies.
    prisma.pharmacyStock.findUnique.mockResolvedValue(stockRow(50));
    await POST(postReq({ pharmacyId: "ph1", medicineId: "med1", quantity: 12 }));
    expect(tx.hold.create).toHaveBeenLastCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ quantity: 10 }) })
    );
  });

  it("returns the existing live hold instead of stacking duplicates", async () => {
    getServerSession.mockResolvedValue({ user: PATIENT });
    prisma.hold.findFirst.mockResolvedValue(holdFixture({ status: "CONFIRMED", code: "K7M2QF" }));
    const res = await POST(postReq({ pharmacyId: "ph1", medicineId: "med1" }));
    expect(res.status).toBe(200);
    await expect(res.json()).resolves.toMatchObject({ alreadyReserved: true, requestId: "r1" });
    expect(runInTransaction).not.toHaveBeenCalled();
  });

  it("500s when the database fails", async () => {
    getServerSession.mockResolvedValue({ user: PATIENT });
    tx.request.create.mockRejectedValue(new Error("db down"));
    expect((await POST(postReq({ pharmacyId: "ph1", medicineId: "med1" }))).status).toBe(500);
  });
});

describe("PATCH /api/holds/[id]", () => {
  it("401s without a session and 404s an unknown hold", async () => {
    expect((await PATCH(patchReq({ action: "DECLINE" }), patchCtx)).status).toBe(401);

    getServerSession.mockResolvedValue({ user: PHARMACY });
    prisma.hold.findUnique.mockResolvedValue(null);
    expect((await PATCH(patchReq({ action: "DECLINE" }), patchCtx)).status).toBe(404);
  });

  it("400s an unknown action or non-JSON body", async () => {
    getServerSession.mockResolvedValue({ user: PHARMACY });
    expect((await PATCH(patchReq({ action: "NOPE" }), patchCtx)).status).toBe(400);
    expect((await PATCH(patchReq("{oops"), patchCtx)).status).toBe(400);
  });

  it("gates actions by role and ownership", async () => {
    // A patient may not confirm, decline or pick up.
    getServerSession.mockResolvedValue({ user: PATIENT });
    expect((await PATCH(patchReq({ action: "CONFIRM" }), patchCtx)).status).toBe(403);
    expect((await PATCH(patchReq({ action: "DECLINE" }), patchCtx)).status).toBe(403);
    expect((await PATCH(patchReq({ action: "PICKED_UP" }), patchCtx)).status).toBe(403);

    // Another pharmacy may not act on this hold.
    getServerSession.mockResolvedValue({ user: OTHER_PHARMACY });
    expect((await PATCH(patchReq({ action: "DECLINE" }), patchCtx)).status).toBe(403);

    // The owning pharmacy may not cancel.
    getServerSession.mockResolvedValue({ user: PHARMACY });
    expect((await PATCH(patchReq({ action: "CANCEL" }), patchCtx)).status).toBe(403);

    expect(tx.hold.updateMany).not.toHaveBeenCalled();
    expect(prisma.hold.updateMany).not.toHaveBeenCalled();
  });

  it("CONFIRM commits stock, issues a code and answers the request", async () => {
    getServerSession.mockResolvedValue({ user: PHARMACY });
    const res = await PATCH(patchReq({ action: "CONFIRM", durationHours: 4 }), patchCtx);
    expect(res.status).toBe(200);

    // Stock checked, then conditionally decremented — exactly the hold quantity.
    expect(tx.pharmacyStock.updateMany).toHaveBeenCalledWith({
      where: { id: "st1", quantity: { gte: 2 } },
      data: { quantity: { decrement: 2 } },
    });

    // The claim carries the generated code and a real expiry window.
    const claim = tx.hold.updateMany.mock.calls[0][0];
    expect(claim.where).toEqual({ id: "h1", status: "PENDING" });
    expect(claim.data.status).toBe("CONFIRMED");
    expect(claim.data.code).toMatch(CODE_RE);
    expect(claim.data.expiresAt).toBeInstanceOf(Date);
    expect(claim.data.confirmedAt).toBeInstanceOf(Date);
    expect(claim.data.expiresAt.getTime() - claim.data.confirmedAt.getTime()).toBe(4 * 60 * 60 * 1000);

    // Ledger row + the underlying request is answered.
    expect(tx.stockHistory.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          oldQuantity: 5,
          newQuantity: 3,
          delta: -2,
          note: expect.stringMatching(/^HELD 2 for pickup \([2-9A-HJ-NP-Z]{6}\)$/),
        }),
      })
    );
    expect(tx.request.update).toHaveBeenCalledWith({ where: { id: "r1" }, data: { status: "AVAILABLE" } });

    // The patient gets the code by email.
    expect(mailSend).toHaveBeenCalledTimes(1);
    expect(mailSend.mock.calls[0][0]).toMatchObject({
      to: "ram@example.com",
      subject: expect.stringContaining("pickup code"),
    });
  });

  it("defaults the confirm duration to 4 hours", async () => {
    getServerSession.mockResolvedValue({ user: PHARMACY });
    await PATCH(patchReq({ action: "CONFIRM" }), patchCtx);
    const claim = tx.hold.updateMany.mock.calls[0][0];
    expect(claim.data.expiresAt.getTime() - claim.data.confirmedAt.getTime()).toBe(4 * 60 * 60 * 1000);
  });

  it("409s a confirm when stock no longer covers the hold", async () => {
    getServerSession.mockResolvedValue({ user: PHARMACY });
    tx.pharmacyStock.findUnique.mockResolvedValue(stockRow(1));
    const res = await PATCH(patchReq({ action: "CONFIRM" }), patchCtx);
    expect(res.status).toBe(409);
    await expect(res.json()).resolves.toMatchObject({ error: expect.stringContaining("Stock changed") });
    // Nothing was claimed, decremented or logged.
    expect(tx.hold.updateMany).not.toHaveBeenCalled();
    expect(tx.pharmacyStock.updateMany).not.toHaveBeenCalled();
    expect(tx.stockHistory.create).not.toHaveBeenCalled();
  });

  it("409s a double confirm without touching stock", async () => {
    getServerSession.mockResolvedValue({ user: PHARMACY });
    prisma.hold.findUnique.mockResolvedValue(
      holdFixture({ status: "CONFIRMED", code: "K7M2QF", expiresAt: confirmedAt() })
    );
    expect((await PATCH(patchReq({ action: "CONFIRM" }), patchCtx)).status).toBe(409);
    expect(tx.pharmacyStock.updateMany).not.toHaveBeenCalled();
  });

  it("409s when the claim loses the race (guarded update affects 0 rows)", async () => {
    getServerSession.mockResolvedValue({ user: PHARMACY });
    tx.hold.updateMany.mockResolvedValue({ count: 0 });
    const res = await PATCH(patchReq({ action: "CONFIRM" }), patchCtx);
    expect(res.status).toBe(409);
    expect(tx.stockHistory.create).not.toHaveBeenCalled();
    expect(tx.request.update).not.toHaveBeenCalled();
  });

  it("PICKED_UP closes the ledger without moving stock", async () => {
    getServerSession.mockResolvedValue({ user: PHARMACY });
    prisma.hold.findUnique.mockResolvedValue(
      holdFixture({ status: "CONFIRMED", code: "K7M2QF", expiresAt: confirmedAt() })
    );
    const res = await PATCH(patchReq({ action: "PICKED_UP" }), patchCtx);
    expect(res.status).toBe(200);

    const claim = tx.hold.updateMany.mock.calls[0][0];
    expect(claim.data.status).toBe("PICKED_UP");
    expect(claim.data.pickedUpAt).toBeInstanceOf(Date);
    expect(tx.stockHistory.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ delta: 0, note: "PICKED UP (K7M2QF)" }),
      })
    );
    // Stock was committed at confirm time — pickup never touches it.
    expect(tx.pharmacyStock.updateMany).not.toHaveBeenCalled();
    expect(tx.pharmacyStock.update).not.toHaveBeenCalled();

    // Pickup is the quiet transition — no email.
    expect(mailSend).not.toHaveBeenCalled();
  });

  it("lazily expires an expired hold instead of picking it up", async () => {
    getServerSession.mockResolvedValue({ user: PHARMACY });
    const lapsedAt = new Date(Date.now() - 60_000);
    prisma.hold.findUnique
      .mockResolvedValueOnce(holdFixture({ status: "CONFIRMED", code: "K7M2QF", expiresAt: lapsedAt }))
      .mockResolvedValueOnce(holdFixture({ status: "EXPIRED", code: "K7M2QF", expiresAt: lapsedAt }));
    const res = await PATCH(patchReq({ action: "PICKED_UP" }), patchCtx);
    expect(res.status).toBe(409);
    await expect(res.json()).resolves.toMatchObject({ error: expect.stringContaining("expired") });
    // The shared guarded transition ran first; the action then saw EXPIRED.
    expect(expireHold).toHaveBeenCalledWith("h1", expect.any(Date));
    expect(tx.hold.updateMany).not.toHaveBeenCalled();
  });

  it("CANCEL restores stock for a confirmed hold, exactly once", async () => {
    getServerSession.mockResolvedValue({ user: PATIENT });
    prisma.hold.findUnique.mockResolvedValue(
      holdFixture({ status: "CONFIRMED", code: "K7M2QF", expiresAt: confirmedAt() })
    );
    tx.pharmacyStock.findUnique.mockResolvedValue(stockRow(3));
    const res = await PATCH(patchReq({ action: "CANCEL" }), patchCtx);
    expect(res.status).toBe(200);

    expect(tx.hold.updateMany).toHaveBeenCalledWith({
      where: { id: "h1", status: "CONFIRMED" },
      data: { status: "CANCELLED" },
    });
    expect(tx.pharmacyStock.update).toHaveBeenCalledWith({
      where: { id: "st1" },
      data: { quantity: { increment: 2 } },
    });
    expect(tx.stockHistory.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          oldQuantity: 3,
          newQuantity: 5,
          delta: 2,
          note: "HOLD CANCELLED — 2 released",
        }),
      })
    );

    // The pharmacy hears the stock is free again.
    expect(mailSend).toHaveBeenCalledTimes(1);
    expect(mailSend.mock.calls[0][0]).toMatchObject({ to: "staff@himalaya.test" });
  });

  it("CANCEL of a pending hold moves no stock", async () => {
    getServerSession.mockResolvedValue({ user: PATIENT });
    const res = await PATCH(patchReq({ action: "CANCEL" }), patchCtx);
    expect(res.status).toBe(200);
    expect(tx.hold.updateMany).toHaveBeenCalledWith({
      where: { id: "h1", status: "PENDING" },
      data: { status: "CANCELLED" },
    });
    expect(tx.pharmacyStock.update).not.toHaveBeenCalled();
    expect(tx.stockHistory.create).not.toHaveBeenCalled();
  });

  it("DECLINE marks the hold without stock movement", async () => {
    getServerSession.mockResolvedValue({ user: PHARMACY });
    const res = await PATCH(patchReq({ action: "DECLINE" }), patchCtx);
    expect(res.status).toBe(200);
    expect(prisma.hold.updateMany).toHaveBeenCalledWith({
      where: { id: "h1", status: "PENDING" },
      data: { status: "DECLINED" },
    });
    expect(tx.pharmacyStock.updateMany).not.toHaveBeenCalled();
    expect(mailSend).toHaveBeenCalledTimes(1);
    expect(mailSend.mock.calls[0][0]).toMatchObject({ to: "ram@example.com" });
  });

  it("409s a decline that lost the race", async () => {
    getServerSession.mockResolvedValue({ user: PHARMACY });
    prisma.hold.updateMany.mockResolvedValue({ count: 0 });
    expect((await PATCH(patchReq({ action: "DECLINE" }), patchCtx)).status).toBe(409);
  });

  it("500s when the database fails", async () => {
    getServerSession.mockResolvedValue({ user: PHARMACY });
    tx.pharmacyStock.findUnique.mockRejectedValue(new Error("db down"));
    expect((await PATCH(patchReq({ action: "CONFIRM" }), patchCtx)).status).toBe(500);
  });
});