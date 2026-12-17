import { describe, it, expect } from "vitest";
import {
  DEFAULT_HOLD_HOURS,
  HOLD_DURATIONS_HOURS,
  MAX_HOLD_QUANTITY,
  PENDING_TTL_MS,
  effectiveHoldStatus,
  generateHoldCode,
  holdExpiry,
  isConfirmedExpired,
  isPendingStale,
} from "../holds";

const NOW = new Date("2026-12-17T00:00:00Z");

describe("hold codes", () => {
  it("generates 6-char codes from the look-alike-free alphabet", () => {
    const alphabet = new Set("23456789ABCDEFGHJKMNPQRSTUVWXYZ".split(""));
    for (let i = 0; i < 200; i++) {
      const code = generateHoldCode();
      expect(code).toHaveLength(6);
      for (const ch of code) expect(alphabet.has(ch)).toBe(true);
      // Explicitly: no 0/O/1/I/L anywhere.
      expect(code).not.toMatch(/[01OIL]/);
    }
  });

  it("does not repeat itself across draws", () => {
    const seen = new Set<string>();
    for (let i = 0; i < 1000; i++) seen.add(generateHoldCode());
    // 32^6 ≈ 1.07B space — 1000 draws should be virtually all distinct.
    expect(seen.size).toBeGreaterThan(950);
  });
});

describe("hold expiry math", () => {
  it("adds the chosen duration to the confirm moment", () => {
    expect(holdExpiry(NOW, 2).getTime()).toBe(NOW.getTime() + 2 * 60 * 60 * 1000);
    expect(holdExpiry(NOW, 24).getTime()).toBe(NOW.getTime() + 24 * 60 * 60 * 1000);
    expect(holdExpiry(NOW).getTime()).toBe(NOW.getTime() + DEFAULT_HOLD_HOURS * 60 * 60 * 1000);
  });

  it("exposes the allowed durations and caps", () => {
    expect(HOLD_DURATIONS_HOURS).toEqual([2, 4, 24]);
    expect(MAX_HOLD_QUANTITY).toBe(10);
    expect(PENDING_TTL_MS).toBe(48 * 60 * 60 * 1000);
  });
});

describe("expiry detection", () => {
  const confirmed = {
    status: "CONFIRMED" as const,
    expiresAt: new Date("2026-12-17T04:00:00Z"),
    createdAt: NOW,
  };

  it("flags confirmed holds at or past expiresAt", () => {
    expect(isConfirmedExpired(confirmed, new Date("2026-12-17T03:59:59Z"))).toBe(false);
    expect(isConfirmedExpired(confirmed, new Date("2026-12-17T04:00:00Z"))).toBe(true);
    expect(isConfirmedExpired(confirmed, new Date("2026-12-17T05:00:00Z"))).toBe(true);
  });

  it("ignores non-confirmed or undated holds", () => {
    expect(isConfirmedExpired({ ...confirmed, status: "PENDING" }, NOW)).toBe(false);
    expect(isConfirmedExpired({ ...confirmed, expiresAt: null }, NOW)).toBe(false);
    expect(isConfirmedExpired({ ...confirmed, status: "PICKED_UP" }, new Date("2027-01-01"))).toBe(false);
  });

  it("accepts ISO strings for expiresAt", () => {
    expect(isConfirmedExpired({ ...confirmed, expiresAt: "2026-12-17T04:00:00Z" }, NOW)).toBe(false);
    expect(isConfirmedExpired({ ...confirmed, expiresAt: "2026-12-16T04:00:00Z" }, NOW)).toBe(true);
  });

  it("flags pending holds older than the TTL, exactly at the boundary", () => {
    const pending = { status: "PENDING" as const, expiresAt: null, createdAt: NOW };
    expect(isPendingStale(pending, new Date(NOW.getTime() + PENDING_TTL_MS - 1))).toBe(false);
    expect(isPendingStale(pending, new Date(NOW.getTime() + PENDING_TTL_MS))).toBe(true);
    expect(isPendingStale({ ...pending, status: "CONFIRMED" }, new Date("2027-06-01"))).toBe(false);
  });
});

describe("effectiveHoldStatus", () => {
  it("reports lapsed rows as EXPIRED before the sweep persists it", () => {
    expect(
      effectiveHoldStatus(
        { status: "CONFIRMED", expiresAt: new Date("2026-12-17T04:00:00Z"), createdAt: NOW },
        new Date("2026-12-17T04:00:01Z")
      )
    ).toBe("EXPIRED");
    expect(
      effectiveHoldStatus({ status: "PENDING", expiresAt: null, createdAt: NOW }, new Date(NOW.getTime() + PENDING_TTL_MS + 1))
    ).toBe("EXPIRED");
  });

  it("passes live and terminal statuses through untouched", () => {
    const live = { status: "CONFIRMED" as const, expiresAt: new Date("2026-12-17T04:00:00Z"), createdAt: NOW };
    expect(effectiveHoldStatus(live, NOW)).toBe("CONFIRMED");
    expect(effectiveHoldStatus({ ...live, status: "PICKED_UP" }, new Date("2027-01-01"))).toBe("PICKED_UP");
    expect(effectiveHoldStatus({ ...live, status: "DECLINED" }, new Date("2027-01-01"))).toBe("DECLINED");
    expect(effectiveHoldStatus({ ...live, status: "CANCELLED" }, new Date("2027-01-01"))).toBe("CANCELLED");
  });
});