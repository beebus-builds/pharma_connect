# SPECS 7A — Reserve & Hold

**Goal:** let a patient *reserve* in-stock medicine at a branch — pharmacy confirms,
stock is committed, patient gets a pickup code — so a confirmed medicine is actually
there when they arrive. Closes the "they said they had it, I walked over, it was gone"
gap that today ends at a chat message.

**Non-goals (v1):** delivery, payment at pickup, partial picks, grace periods for late
arrivals, holding out-of-stock items (that stays the normal request flow), socket push
for hold events (email + dashboard cover it).

---

## 1. User flows

**Patient**
1. Sees an in-stock medicine (storefront, search results, map popup).
2. Taps **Reserve** → dialog: quantity (1–10), optional note → submit.
   (Guests get the login prompt, same as `Request`.)
3. Pharmacy confirms → email with a **6-character pickup code**, expiry time, address,
   directions link. Dashboard row shows the code + live countdown.
4. Shows up, reads the code at the counter. Pharmacy marks **Picked up**.

**Pharmacy**
1. Dashboard **Holds** queue: pending holds with patient, medicine, quantity, note.
2. **Confirm** (pick hold duration: 2 h / 4 h / 24 h, default 4 h) → code generated,
   stock decremented, patient emailed. Or **Decline** → patient emailed.
3. Active holds list shows code, countdown, patient name. **Mark picked up** when served.

**Nobody shows up** → hold expires: stock is restored, both sides get one email each.

---

## 2. Key design decisions

| # | Decision | Choice | Why |
|---|---|---|---|
| D1 | Where hold state lives | New `Hold` model, 1:1 with `Request` (satellite) | Matches the existing `Conversation` / `PrescriptionAttachment` pattern on `Request`. Keeps `RequestStatus` untouched — dashboards, emails, filters keep working. |
| D2 | Stock accounting | **Hard decrement on confirm**; restore on expire/cancel | No `reservedUnits` counter to drift (the schema explicitly prefers derived state). Search/console stay truthful with zero query changes. `StockHistory` already records every move. |
| D3 | Pending holds | Do **not** touch stock | A request must not freeze inventory before the pharmacy agrees. |
| D4 | Expiry enforcement | **Lazy on read + daily cron sweep** | Correctness never depends on a scheduler (Render free tier sleeps; Vercel Hobby crons are daily-only). The sweep exists so expiry emails fire even if nobody visits. Upgrade path: 15-min cron on Vercel Pro, or an interval in the realtime service. |
| D5 | Pickup code | Random 6 chars, alphabet without look-alikes (`23456789ABCDEFGHJKMNPQRSTUVWXYZ`), no unique constraint | Counter is a human eyeball match against the pharmacy's own dashboard row, not a lookup key. 32⁶ ≈ 1.07 B — collisions across *active* holds are negligible; a per-pharmacy active-hold check is overkill for v1. |
| D6 | Confirm ⇄ request status | Confirming a hold also sets `Request.status = AVAILABLE` (no generic status email — the hold email supersedes it) | One source of truth for the patient's dashboard; avoids a double email. |
| D7 | Idempotent create | An existing `PENDING`/`CONFIRMED` hold for the same (patient, location, medicine) is returned instead of duplicated | Prevents hold-spam on the last unit from one impatient double-tap. |

---

## 3. Data model

One additive migration — backward-compatible per contributing rules.

```prisma
enum HoldStatus {
  PENDING    /// created by patient, awaiting pharmacy
  CONFIRMED  /// pharmacy confirmed; stock decremented; code issued
  PICKED_UP  /// served at the counter
  DECLINED   /// pharmacy said no
  EXPIRED    /// window passed (or pending > 48 h) — stock restored
  CANCELLED  /// patient pulled out — stock restored if it was confirmed
}

model Hold {
  id          String     @id @default(cuid())
  requestId   String     @unique
  request     Request    @relation(fields: [requestId], references: [id], onDelete: Cascade)
  status      HoldStatus @default(PENDING)
  quantity    Int        @default(1)
  /// Set on confirm. Shown to the patient; matched by eye at the counter.
  code        String?    @db.VarChar(8)
  /// Set on confirm; the moment the hold lapses. UTC like everything else.
  expiresAt   DateTime?
  note        String?    @db.VarChar(300)
  confirmedAt DateTime?
  pickedUpAt  DateTime?
  createdAt   DateTime   @default(now())
  updatedAt   DateTime   @updatedAt

  @@index([status, expiresAt])
  @@index([status, createdAt])
}
```

`Request` gains the inverse relation only:

```prisma
model Request {
  // ...existing fields...
  hold  Hold?   /// SPECS 7A: set when the request was made as a reserve
}
```

No changes to `PharmacyStock` — quantity is the single truth (D2).

**Stock movement ledger** (all via `StockHistory`, existing table):

| Event | History note | Quantity |
|---|---|---|
| Confirm | `HELD 2 for pickup (K7M2QF)` | −2 (conditional, see §5) |
| Pick up | `PICKED UP (K7M2QF)` | 0 |
| Expire / cancel a confirmed hold | `HOLD EXPIRED — 2 released` / `HOLD CANCELLED — 2 released` | +2 *if the stock row still exists* |
| Expire a pending hold | none (stock never moved) | 0 |

If the pharmacy deleted the stock row while a hold was live, both the restore and the
ledger row are skipped — a deleted product stays deleted and the Hold row itself
records the outcome. Pharmacy re-adds manually.

---

## 4. Domain logic — `src/lib/holds.ts`

Pure, unit-tested helpers (mirrors `lib/inventory.ts` style):

```ts
export const HOLD_DURATIONS_HOURS = [2, 4, 24] as const;
export const DEFAULT_HOLD_HOURS = 4;
export const MAX_HOLD_QUANTITY = 10;
export const PENDING_TTL_MS = 48 * 60 * 60 * 1000; // auto-expire ignored requests

export function generateHoldCode(): string;          // 6 chars, safe alphabet, crypto.getRandomValues
export function holdExpiry(now: Date, hours: number): Date;
export function isConfirmedExpired(hold, now: Date): boolean;   // CONFIRMED && expiresAt <= now
export function isPendingStale(hold, now: Date): boolean;       // PENDING && createdAt + TTL <= now
export function effectiveHoldStatus(hold, now: Date): HoldStatus; // lazy view: EXPIRED wins over stored status
```

`effectiveHoldStatus` is what read paths render **before** persisting the transition,
so a stale row never shows "Confirmed" for two minutes past expiry.

---

## 5. API surface

All handlers follow existing conventions: `getServerSession(authOptions)`, Zod via
`lib/validations.ts`, `rateLimit()`, `runInTransaction()`, `sendEmailInBackground()`.

### `POST /api/holds` — PATIENT, rate limit 10/min

Body (`holdCreateSchema`): `{ pharmacyId, medicineId, locationId?, quantity? = 1, note? }`

1. Validate pharmacy + medicine exist; `resolveTenantLocation(pharmacyId, locationId ?? null)`.
2. Load `PharmacyStock` at that location. Reject: no row / `quantity === 0` /
   expired batch (`expiryDate <= now`) → `409` with a specific message
   ("This batch is expired — ask the pharmacy instead").
3. Idempotency (D7): existing `PENDING`/`CONFIRMED` hold for same
   (patient, location, medicine) → return it, `200`, no second email.
4. Transaction: create `Request { status: PENDING }` + `Hold { status: PENDING, quantity, note }`.
5. Email pharmacy (`newHoldRequestEmail`). → `201 { request, hold }`.

Quantity is capped at `min(MAX_HOLD_QUANTITY, stock.quantity)` — the dialog clamps,
the server re-clamps (never fails a reserve just because the ask was 12 of 3).

### `PATCH /api/holds/[id]` — role-gated by hold ownership

Body (`holdActionSchema`, discriminated on `action`):

| Action | Who | Guard | Effect |
|---|---|---|---|
| `CONFIRM` `{ durationHours?: 2\|4\|24 }` | pharmacy (owner) | `status = PENDING` | Transaction: conditional stock decrement → generate code → `expiresAt = now + hours` → `status = CONFIRMED`, `confirmedAt` → `Request.status = AVAILABLE` → history row. Email patient (`holdConfirmedEmail`: code, expiry, address, directions). |
| `DECLINE` `{}` | pharmacy | `status = PENDING` | `status = DECLINED`. Email patient (`holdDeclinedEmail`). No stock movement. |
| `PICKED_UP` `{}` | pharmacy | `status = CONFIRMED && !expired` | `status = PICKED_UP`, `pickedUpAt`, history row. No email (patient is holding the box). |
| `CANCEL` `{}` | patient (owner) | `status ∈ {PENDING, CONFIRMED}` | `status = CANCELLED`; if it was CONFIRMED → restore stock + history. Email pharmacy (`holdCancelledEmail`). Request stays `PENDING` — chat flow unaffected. |

**Conditional stock decrement (the one race that matters)** — two confirms, or a confirm
plus a manual console edit, can't oversell:

```ts
const decremented = await tx.pharmacyStock.updateMany({
  where: { id: stock.id, quantity: { gte: hold.quantity } },
  data: { quantity: { decrement: hold.quantity } },
});
if (decremented.count === 0) → rollback, respond 409
  { error: "Stock changed since this hold was placed — adjust or decline." }
```

Every state transition uses the same guard (`updateMany({ where: { id, status: X } })`,
`count === 0` → `409`), so a double-tap or a sweep racing a pickup can't double-apply.

### `GET /api/requests` — extended, no new list endpoint

Add `hold: true` to both existing includes. `RequestDTO` gains:

```ts
hold?: null | {
  id: string;
  status: "PENDING" | "CONFIRMED" | "PICKED_UP" | "DECLINED" | "EXPIRED" | "CANCELLED";
  quantity: number;
  code: string | null;
  expiresAt: string | null;
  note: string | null;
};
```

Both dashboards derive their hold views from this list (client-side filter
`hold !== null`) — same fetch they already do. Read paths run the lazy sweep
(§6) for *their own* rows before responding.

### `GET /api/cron/holds` — CRON_SECRET bearer, same auth as `/api/cron/reminders`

Daily sweep (second entry in `vercel.json`, e.g. `30 4 * * *` — stays within Hobby's
2-cron limit):

1. `CONFIRMED && expiresAt < now` → `EXPIRED` (guarded), restore stock if row exists,
   history row, email patient + pharmacy (`holdExpiredEmail`).
2. `PENDING && createdAt < now − 48 h` → `EXPIRED`, email pharmacy
   ("a reserve request lapsed unanswered") and a gentle note to the patient
   ("your request went unanswered — try another pharmacy").

Idempotent by construction: the status guard means a second sweep is a no-op.
Returns `{ ok, expired, restored, stalePending }` like the reminders cron.

**Not built:** `GET /api/holds/[id]`, admin endpoints, socket events.

---

## 6. Expiry model (lazy + sweep)

- **Lazy:** every read path (`GET /api/requests` both roles, `PATCH /api/holds/[id]`)
  first applies `effectiveHoldStatus` to the caller's rows and persists any transition
  it finds (restore stock, fire emails). Always correct, zero infra.
- **Sweep:** the daily cron catches rows nobody touched so emails don't depend on a
  visit. Lazy transitions and the sweep share one code path (`lib/holds` transition
  helper), guarded by status — whichever runs first wins, the other no-ops.
- **Upgrade path:** Vercel Pro → `*/15 * * * *`; or a `setInterval` in the realtime
  service calling this endpoint with the bearer secret (it already has `DATABASE_URL`,
  but Render free-tier sleep makes it the weaker option until paid).

Emails fire at most once per transition because the transition itself is the guard —
same discipline as `Reminder.lastNotifiedAt`, but without the extra column.

---

## 7. Emails — `src/lib/emails.ts`

Five new templates in the existing `layout()` style, all via `sendEmailInBackground`:

| Template | To | Content |
|---|---|---|
| `newHoldRequestEmail` | pharmacy | patient, medicine, quantity, note → dashboard CTA |
| `holdConfirmedEmail` | patient | **code (large, monospace)**, expiry time, quantity, address, directions link, dashboard CTA |
| `holdDeclinedEmail` | patient | gentle no + "search again" CTA |
| `holdCancelledEmail` | pharmacy | patient pulled the hold; stock released |
| `holdExpiredEmail` | patient + pharmacy | window lapsed, stock restored / "ask again next time" |

---

## 8. UI surface

| Surface | Change |
|---|---|
| `StorefrontProducts.tsx` | **Reserve** button beside Request on in-stock rows → `HoldDialog` (quantity stepper clamped to stock & 10, note input, duration hint). Success toast → patient dashboard. |
| Search result cards / map popup (home) | Same Reserve affordance where stock > 0 (phase D — can ship after dashboards). |
| `dashboard/patient` | New **Reservations** card above Requests: status badge, big code + countdown when CONFIRMED, Cancel button, empty state. Reuses `Table`/`Chip`/`EmptyState` primitives. |
| `dashboard/pharmacy` | New **Holds** section: pending queue (Confirm w/ duration picker, Decline) + active list (code, countdown, Mark picked up). Same fetch as Requests. |
| `components/ui/Badge` | `HoldStatusBadge` (PENDING amber, CONFIRMED teal, PICKED_UP green/grey, terminal states muted). |
| Chat | No change in v1 (hold emails carry the important moments). |
| Lite mode | Dialog + lists are text-only — no budget impact; re-run `npm run check:bundle` anyway. |

Countdowns render client-side from `expiresAt` with the existing locale formatting
(`ne-NP` / `en-US`); all timestamps stored UTC.

---

## 9. i18n

New `hold.*` / `patient.reservations*` / `pharmacy.holds*` key groups in **en + ne**
(the i18n test pattern applies). Medicine names stay Latin, per SPECS 3C.

---

## 10. Edge cases & abuse

| Case | Behaviour |
|---|---|
| Confirm when stock dropped below quantity | `409`, nothing decremented, pharmacy adjusts or declines. |
| Two staff confirm simultaneously | Status guard — second gets `409`. |
| Pickup after expiry | Rejected (`409`); stock already released. Patient re-requests. *No grace period in v1.* |
| Pharmacy deletes the stock row mid-hold | Restore skipped, history still written. |
| Manual quantity edit while hold CONFIRMED | Allowed — hold stays valid; pharmacy owns the consequences. |
| Patient double-taps Reserve | Idempotent return of the existing hold (D7). |
| Hold spam across medicines | Rate limit 10/min + 48 h pending TTL; pharmacies see the queue and decline. |
| Expired batch listed with qty > 0 | Reserve rejected with the existing expiry warning language. |
| Code collision | Accepted risk (D5); code is matched by eye within one pharmacy's short list. |

---

## 11. Test plan

- `src/lib/__tests__/holds.test.ts` — code generation (length, alphabet, no look-alikes,
  spread over 1 000 draws), expiry math, `effectiveHoldStatus` boundaries
  (exactly-at-expiry → expired), pending TTL.
- `src/lib/__tests__/validations.test.ts` — extend: `holdCreateSchema` (quantity clamp,
  note length), `holdActionSchema` discriminant.
- `src/app/api/__tests__/` — follow the existing route-test pattern for: confirm
  decrements exactly N; oversell → `409` with stock untouched; cancel-after-confirm
  restores once; non-owner PATCH → `403`; cron sweep idempotent on re-run.
- Inspection gate (SPECS.md): fresh-DB migrate clean · `tsc --noEmit` · eslint ·
  `npm test` · manual click-through of §12 acceptance list.

---

## 12. Build plan

**Phase A — data + core API (~1 day)**
- [ ] Migration: `HoldStatus` enum, `Hold` model, `Request.hold` relation
- [ ] `lib/holds.ts` + unit tests
- [ ] `validations.ts`: `holdCreateSchema`, `holdActionSchema`
- [ ] `POST /api/holds`, `PATCH /api/holds/[id]` (all four actions, guards, ledger)
- [ ] `GET /api/requests` includes `hold`; `RequestDTO`/`HoldDTO` types
- [ ] Route tests for confirm/oversell/cancel/ownership

**Phase B — expiry + emails (~½–1 day)**
- [ ] Lazy sweep in both `GET /api/requests` branches + PATCH pre-check
- [ ] `GET /api/cron/holds` + second `vercel.json` entry
- [ ] Five email templates wired into transitions
- [ ] Sweep idempotency test

**Phase C — UI (~1.5–2 days)**
- [ ] `HoldDialog` + Reserve button in `StorefrontProducts`
- [ ] Patient dashboard Reservations card (code, countdown, cancel)
- [ ] Pharmacy dashboard Holds queue (confirm w/ duration, decline, picked up)
- [ ] `HoldStatusBadge`; en + ne strings

**Phase D — polish (~½ day)**
- [ ] Reserve affordance on home search cards / map popup
- [ ] Empty states, lite-mode check, `npm run check:bundle`
- [ ] Manual acceptance click-through (§13)

**Acceptance (mirrors SPECS.md style)**
1. Reserve N units → confirm decrements stock by exactly N; history shows `HELD … (CODE)`.
2. Oversell attempt → `409`, quantity unchanged.
3. Patient email contains the code; dashboard shows code + countdown.
4. Unclaimed hold expires: stock restored exactly once, both parties emailed once,
   re-running the sweep changes nothing.
5. Pending hold ignored for 48 h auto-expires with the lapse email.
6. Pharmacy can match a patient's code against its dashboard at a glance.
7. All inspection gates green.

---

## 13. Open decisions (defaults assumed above)

1. **Decrement-on-confirm vs. soft reserved counter** — spec assumes hard decrement (D2).
2. **Sweep cadence/host** — spec assumes a second daily Vercel cron (Hobby-safe).
   If you're on Vercel Pro, `*/15 * * * *` is a one-line change.
3. **Duration presets** — 2 h / 4 h / 24 h, default 4 h.
4. **Max units per hold** — 10.
5. **Late-pickup grace** — none in v1.

## 14. Later (explicitly out of scope)

- Hold events pushed over the existing socket (pharmacy dashboard updates live).
- "Hold expiring soon" nudge email (needs a `notifiedAt` column — add with the sweep
  if the daily cron proves too coarse).
- Closing-hours-aware expiry (parse `Pharmacy.openingHours` so a 2 h hold at 8:55 pm
  ends at close).
- Batch/lot numbers on stock (unlocks the recall feature, SPECS brainstorm #9).
- Reserve from the emergency `102` flow.