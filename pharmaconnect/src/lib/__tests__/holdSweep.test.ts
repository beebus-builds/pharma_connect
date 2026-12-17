import { describe, it, expect, vi, beforeEach } from "vitest";

// `vi.mock` factories are hoisted above the imports, so the shared spies have
// to be created with `vi.hoisted` (same pattern as the other API tests). The
// transaction helper runs its callback against the same spy bag.
const { prisma, tx, sendEmailInBackground } = vi.hoisted(() => {
  const tx = {
    hold: { updateMany: vi.fn() },
    pharmacyStock: { findUnique: vi.fn(), update: vi.fn() },
    stockHistory: { create: vi.fn() },
  };
  const prisma = {
    hold: { findUnique: vi.fn(), updateMany: vi.fn(), findMany: vi.fn() },
  };
  return { prisma, tx, sendEmailInBackground: vi.fn() };
});

vi.mock("@/lib/prisma", () => ({ prisma }));
vi.mock("@/lib/dbTransaction", () => ({
  runInTransaction: vi.fn(async (fn: (client: typeof tx) => Promise<unknown>) => fn(tx)),
}));
vi.mock("@/lib/mail", () => ({ sendEmailInBackground }));

import { expireHold, sweepExpiredHolds } from "../holdSweep";

const NOW = new Date("2026-12-17T12:00:00Z");

/** A confirmed hold that lapsed two hours before NOW. */
function holdRow(overrides: Record<string, unknown> = {}) {
  return {
    id: "h1",
    requestId: "r1",
    status: "CONFIRMED",
    quantity: 2,
    code: "K7M2QF",
    expiresAt: new Date("2026-12-17T10:00:00Z"),
    note: null,
    confirmedAt: new Date("2026-12-17T08:00:00Z"),
    pickedUpAt: null,
    createdAt: new Date("2026-12-17T08:00:00Z"),
    updatedAt: NOW,
    request: {
      id: "r1",
      patientId: "pat1",
      pharmacyId: "ph1",
      locationId: "loc1",
      medicineId: "med1",
      patient: { name: "Ram", email: "ram@example.com" },
      pharmacy: { name: "Himalaya Medical", user: { email: "staff@himalaya.test" } },
      medicine: { genericName: "Paracetamol", brandName: "Napa", strength: "500mg" },
    },
    ...overrides,
  };
}

const stalePending = () =>
  holdRow({
    status: "PENDING",
    expiresAt: null,
    code: null,
    confirmedAt: null,
    createdAt: new Date(NOW.getTime() - 49 * 60 * 60 * 1000),
  });

beforeEach(() => {
  vi.clearAllMocks();
  prisma.hold.findUnique.mockResolvedValue(holdRow());
  prisma.hold.updateMany.mockResolvedValue({ count: 1 });
  prisma.hold.findMany.mockResolvedValue([]);
  tx.hold.updateMany.mockResolvedValue({ count: 1 });
  tx.pharmacyStock.findUnique.mockResolvedValue({ id: "st1", quantity: 3 });
  tx.pharmacyStock.update.mockResolvedValue({ id: "st1", quantity: 5 });
  tx.stockHistory.create.mockResolvedValue({ id: "sh1" });
});

describe("expireHold", () => {
  it("returns false and writes nothing for a hold that has not lapsed", async () => {
    prisma.hold.findUnique.mockResolvedValue(
      holdRow({ expiresAt: new Date("2026-12-17T18:00:00Z") })
    );
    expect(await expireHold("h1", NOW)).toBe(false);
    expect(tx.hold.updateMany).not.toHaveBeenCalled();
    expect(sendEmailInBackground).not.toHaveBeenCalled();
  });

  it("returns false for terminal or missing holds", async () => {
    prisma.hold.findUnique.mockResolvedValue(holdRow({ status: "PICKED_UP", expiresAt: null }));
    expect(await expireHold("h1", NOW)).toBe(false);

    prisma.hold.findUnique.mockResolvedValue(null);
    expect(await expireHold("gone", NOW)).toBe(false);
    expect(tx.hold.updateMany).not.toHaveBeenCalled();
    expect(sendEmailInBackground).not.toHaveBeenCalled();
  });

  it("expires a lapsed confirmed hold: restores stock, writes the ledger, emails both sides", async () => {
    expect(await expireHold("h1", NOW)).toBe(true);

    // Guarded transition — only a CONFIRMED row can be expired here.
    expect(tx.hold.updateMany).toHaveBeenCalledWith({
      where: { id: "h1", status: "CONFIRMED" },
      data: { status: "EXPIRED" },
    });
    // Stock restored exactly once, with a ledger row.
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
          note: "HOLD EXPIRED — 2 released",
        }),
      })
    );
    // One email each: patient and pharmacy.
    expect(sendEmailInBackground).toHaveBeenCalledTimes(2);
    const recipients = sendEmailInBackground.mock.calls.map((c) => c[0].to);
    expect(recipients).toContain("ram@example.com");
    expect(recipients).toContain("staff@himalaya.test");
  });

  it("still expires when the stock row is gone, without touching inventory", async () => {
    tx.pharmacyStock.findUnique.mockResolvedValue(null);
    expect(await expireHold("h1", NOW)).toBe(true);
    expect(tx.hold.updateMany).toHaveBeenCalled();
    expect(tx.pharmacyStock.update).not.toHaveBeenCalled();
    expect(tx.stockHistory.create).not.toHaveBeenCalled();
    expect(sendEmailInBackground).toHaveBeenCalledTimes(2);
  });

  it("expires a stale pending hold without any stock movement", async () => {
    prisma.hold.findUnique.mockResolvedValue(stalePending());

    expect(await expireHold("h1", NOW)).toBe(true);
    expect(prisma.hold.updateMany).toHaveBeenCalledWith({
      where: { id: "h1", status: "PENDING" },
      data: { status: "EXPIRED" },
    });
    // Pending holds never reserved stock: no inventory writes at all.
    expect(tx.pharmacyStock.update).not.toHaveBeenCalled();
    expect(tx.stockHistory.create).not.toHaveBeenCalled();
    expect(sendEmailInBackground).toHaveBeenCalledTimes(2);
  });

  it("is a no-op when it loses the race", async () => {
    // Confirmed: the guarded claim affects 0 rows (cron or another reader won).
    tx.hold.updateMany.mockResolvedValue({ count: 0 });
    expect(await expireHold("h1", NOW)).toBe(false);
    expect(tx.pharmacyStock.update).not.toHaveBeenCalled();
    expect(tx.stockHistory.create).not.toHaveBeenCalled();
    expect(sendEmailInBackground).not.toHaveBeenCalled();

    // Pending: same guard, no emails.
    vi.clearAllMocks();
    prisma.hold.findUnique.mockResolvedValue(stalePending());
    prisma.hold.updateMany.mockResolvedValue({ count: 0 });
    expect(await expireHold("h1", NOW)).toBe(false);
    expect(sendEmailInBackground).not.toHaveBeenCalled();
  });
});

describe("sweepExpiredHolds", () => {
  it("expires every candidate and counts the wins", async () => {
    prisma.hold.findMany.mockResolvedValue([{ id: "h1" }, { id: "h2" }]);
    // h1 lapses; h2 has already vanished.
    prisma.hold.findUnique.mockResolvedValueOnce(holdRow()).mockResolvedValueOnce(null);

    const result = await sweepExpiredHolds(NOW);
    expect(result).toEqual({ checked: 2, expired: 1 });
  });

  it("keeps sweeping when one row blows up", async () => {
    prisma.hold.findMany.mockResolvedValue([{ id: "h1" }, { id: "h2" }]);
    prisma.hold.findUnique
      .mockRejectedValueOnce(new Error("db down"))
      .mockResolvedValueOnce(holdRow());

    const result = await sweepExpiredHolds(NOW);
    expect(result).toEqual({ checked: 2, expired: 1 });
  });

  it("queries confirmed-past-window and pending-past-TTL candidates", async () => {
    await sweepExpiredHolds(NOW);
    expect(prisma.hold.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          OR: [
            { status: "CONFIRMED", expiresAt: { lt: NOW } },
            { status: "PENDING", createdAt: { lt: new Date(NOW.getTime() - 48 * 60 * 60 * 1000) } },
          ],
        }),
      })
    );
  });
});