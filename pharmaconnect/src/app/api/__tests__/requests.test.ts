import { describe, it, expect, vi, beforeEach } from "vitest";
import { NextRequest } from "next/server";

const { prisma, getServerSession, expireHold } = vi.hoisted(() => {
  const prisma = { request: { findMany: vi.fn() } };
  return {
    prisma,
    getServerSession: vi.fn(),
    expireHold: vi.fn(async () => true),
  };
});

vi.mock("@/lib/prisma", () => ({ prisma }));
vi.mock("next-auth", () => ({ getServerSession }));
vi.mock("@/lib/auth", () => ({ authOptions: {} }));
vi.mock("@/lib/holdSweep", () => ({ expireHold }));

import { GET } from "../requests/route";

const PATIENT = { id: "pat1", name: "Ram", email: "ram@example.com", role: "PATIENT" };
const PHARMACY = {
  id: "pu1",
  name: "Staff",
  email: "staff@himalaya.test",
  role: "PHARMACY",
  pharmacyId: "ph1",
};

const holdBase = {
  id: "h1",
  quantity: 2,
  code: "K7M2QF",
  note: null,
  createdAt: new Date(),
};

const lapsedHold = { ...holdBase, status: "CONFIRMED", expiresAt: new Date(Date.now() - 60_000) };
const liveHold = { ...holdBase, status: "CONFIRMED", expiresAt: new Date(Date.now() + 3_600_000) };
const freshPending = { ...holdBase, status: "PENDING", code: null, expiresAt: null };

function requestRow(hold: Record<string, unknown> | null) {
  return {
    id: "r1",
    status: "PENDING",
    createdAt: new Date(),
    patient: { id: "pat1", name: "Ram", email: "ram@example.com" },
    pharmacy: { id: "ph1", name: "Himalaya Medical" },
    location: { id: "loc1", name: "Main branch", address: "New Road" },
    medicine: { id: "med1", genericName: "Paracetamol", brandName: "Napa", strength: "500mg" },
    hold,
  };
}

function getReq() {
  return new NextRequest("https://pharmaconnect.test/api/requests");
}

beforeEach(() => {
  vi.clearAllMocks();
  getServerSession.mockResolvedValue({ user: PATIENT });
  prisma.request.findMany.mockResolvedValue([]);
});

describe("GET /api/requests — holds", () => {
  it("401s without a session", async () => {
    getServerSession.mockResolvedValue(null);
    expect((await GET(getReq())).status).toBe(401);
  });

  it("scopes by role and returns rows with their holds", async () => {
    prisma.request.findMany.mockResolvedValue([requestRow(liveHold)]);
    const res = await GET(getReq());
    expect(res.status).toBe(200);
    expect(prisma.request.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { patientId: "pat1" } })
    );
    const body = await res.json();
    expect(body.requests[0].hold.status).toBe("CONFIRMED");
    // A live hold is never swept.
    expect(expireHold).not.toHaveBeenCalled();

    prisma.request.findMany.mockClear();
    getServerSession.mockResolvedValue({ user: PHARMACY });
    await GET(getReq());
    expect(prisma.request.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { pharmacyId: "ph1" } })
    );
  });

  it("never sweeps a fresh pending hold", async () => {
    prisma.request.findMany.mockResolvedValue([requestRow(freshPending)]);
    await GET(getReq());
    expect(expireHold).not.toHaveBeenCalled();
    expect(prisma.request.findMany).toHaveBeenCalledTimes(1);
  });

  it("lazily expires lapsed holds and refetches so clients see the new state", async () => {
    prisma.request.findMany
      .mockResolvedValueOnce([requestRow(lapsedHold)])
      .mockResolvedValueOnce([requestRow({ ...lapsedHold, status: "EXPIRED" })]);

    const res = await GET(getReq());
    expect(expireHold).toHaveBeenCalledWith("h1", expect.any(Date));
    expect(prisma.request.findMany).toHaveBeenCalledTimes(2);
    const body = await res.json();
    expect(body.requests[0].hold.status).toBe("EXPIRED");
  });

  it("still returns the list when a lazy expiry fails", async () => {
    prisma.request.findMany.mockResolvedValue([requestRow(lapsedHold)]);
    expireHold.mockRejectedValueOnce(new Error("db down"));
    const res = await GET(getReq());
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.requests).toHaveLength(1);
  });
});