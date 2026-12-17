/** SPECS 7A: Reserve & Hold domain rules (pure, unit-tested). */

/** Hold durations a pharmacy can pick when confirming (hours). */
export const HOLD_DURATIONS_HOURS = [2, 4, 24] as const;
export const DEFAULT_HOLD_HOURS = 4;
/** Anti-hoarding cap per hold; the server also clamps to available stock. */
export const MAX_HOLD_QUANTITY = 10;
/** A pending hold the pharmacy ignores this long lapses on its own. */
export const PENDING_TTL_MS = 48 * 60 * 60 * 1000;

/** Mirrors the Prisma `HoldStatus` enum — kept local so this module stays pure. */
export type HoldStatusValue =
  | "PENDING"
  | "CONFIRMED"
  | "PICKED_UP"
  | "DECLINED"
  | "EXPIRED"
  | "CANCELLED";

/**
 * 32-char alphabet without look-alikes (0/O, 1/I/L). 256 % 32 === 0, so the
 * byte-per-character mapping below is unbiased.
 */
const CODE_ALPHABET = "23456789ABCDEFGHJKMNPQRSTUVWXYZ";
const CODE_LENGTH = 6;

/** Short human-readable pickup code, e.g. "K7M2QF". */
export function generateHoldCode(): string {
  const bytes = new Uint8Array(CODE_LENGTH);
  crypto.getRandomValues(bytes);
  let code = "";
  for (let i = 0; i < CODE_LENGTH; i++) code += CODE_ALPHABET[bytes[i] % CODE_ALPHABET.length];
  return code;
}

export function holdExpiry(now: Date, hours: number = DEFAULT_HOLD_HOURS): Date {
  return new Date(now.getTime() + hours * 60 * 60 * 1000);
}

/**
 * The slice of a Hold row these rules need — structurally compatible with the
 * Prisma model, so tests can pass plain objects.
 */
export interface HoldLike {
  status: HoldStatusValue;
  expiresAt: Date | string | null;
  createdAt: Date | string;
}

function toDate(value: Date | string): Date {
  return value instanceof Date ? value : new Date(value);
}

/** CONFIRMED past its expiresAt — the stock must go back. */
export function isConfirmedExpired(hold: HoldLike, now: Date): boolean {
  if (hold.status !== "CONFIRMED" || hold.expiresAt === null) return false;
  return toDate(hold.expiresAt).getTime() <= now.getTime();
}

/** PENDING older than the TTL — the pharmacy never answered. */
export function isPendingStale(hold: HoldLike, now: Date): boolean {
  if (hold.status !== "PENDING") return false;
  return toDate(hold.createdAt).getTime() + PENDING_TTL_MS <= now.getTime();
}

/**
 * Status as it should read *right now*: a stored CONFIRMED/PENDING row that has
 * lapsed reports EXPIRED even before the sweep persists the transition, so no
 * view ever shows a dead hold as live.
 */
export function effectiveHoldStatus(hold: HoldLike, now: Date): HoldStatusValue {
  if (isConfirmedExpired(hold, now) || isPendingStale(hold, now)) return "EXPIRED";
  return hold.status;
}