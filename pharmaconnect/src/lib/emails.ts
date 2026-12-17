/** Branded transactional email templates for PharmaConnect. */

function baseUrl(): string {
  return (process.env.NEXTAUTH_URL ?? "http://localhost:3000").replace(/\/$/, "");
}

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function layout(title: string, heading: string, bodyHtml: string): string {
  return `<!doctype html>
<html><body style="margin:0;padding:0;background:#f1f5f9;font-family:Arial,Helvetica,sans-serif;">
<div style="max-width:560px;margin:0 auto;padding:24px;">
<div style="background:#ffffff;border-radius:12px;overflow:hidden;border:1px solid #e2e8f0;">
<div style="background:#0f766e;padding:20px 24px;color:#ffffff;">
<div style="font-size:20px;font-weight:bold;">PharmaConnect</div>
<div style="font-size:13px;opacity:0.9;">Find medicines near you in Nepal</div>
</div>
<div style="padding:24px;">
<h1 style="font-size:20px;color:#0f172a;margin:0 0 12px;">${heading}</h1>
<div style="font-size:14px;line-height:1.6;color:#334155;">${bodyHtml}</div>
</div>
<div style="padding:16px 24px;background:#f8fafc;border-top:1px solid #e2e8f0;font-size:12px;color:#64748b;">
<p style="margin:0;">${escapeHtml(title)} — PharmaConnect · Kathmandu, Nepal</p>
<p style="margin:4px 0 0;">You received this because you have a PharmaConnect account. Never share verification links or passwords.</p>
</div>
</div>
</div>
</body></html>`;
}

function button(url: string, label: string): string {
  return `<p style="margin:20px 0;"><a href="${url}" style="display:inline-block;padding:12px 22px;background:#0f766e;color:#ffffff;text-decoration:none;border-radius:8px;font-weight:bold;">${label}</a></p><p style="font-size:12px;color:#64748b;">If the button doesn't work, copy this link:<br/><span style="word-break:break-all;">${url}</span></p>`;
}

/** Nepal local time (UTC+5:45) — when an expiry window matters to the reader. */
function formatInKathmandu(date: Date): string {
  return date.toLocaleString("en-US", {
    timeZone: "Asia/Kathmandu",
    weekday: "short",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
  });
}

export function verificationEmail(name: string, token: string) {
  const url = `${baseUrl()}/auth/verify?token=${token}`;
  const safeName = escapeHtml(name || "there");
  return {
    subject: "Verify your PharmaConnect account",
    text: `Hi ${name || "there"},\n\nWelcome to PharmaConnect! Please verify your email within 24 hours:\n${url}\n\nAfter verifying you can search medicines, send requests to nearby pharmacies, and chat with them.\n\n— PharmaConnect team`,
    html: layout(
      "Email verification",
      `Welcome, ${safeName}! Verify your email`,
      `<p>Thanks for joining <strong>PharmaConnect</strong> — Nepal's medicine finder.</p>
       <p>Please confirm this email address within <strong>24 hours</strong> so you can:</p>
       <ul><li>Search medicines near you</li><li>Send stock requests to pharmacies</li><li>Chat with pharmacists</li></ul>
       ${button(url, "Verify my email")}`
    ),
  };
}

export function welcomeEmail(name: string, role: string) {
  const safeName = escapeHtml(name || "there");
  const isPharmacy = role === "PHARMACY";
  const cta = isPharmacy
    ? `<p><strong>Next steps for your pharmacy:</strong></p>
       <ul><li>Add your medicine stock from the pharmacy dashboard</li><li>Respond to patient requests quickly to earn trust</li><li>Get <strong>Verified</strong> by the admin to stand out</li></ul>
       ${button(`${baseUrl()}/dashboard/pharmacy`, "Open pharmacy dashboard")}`
    : `<p><strong>Get started in 1 minute:</strong></p>
       <ul><li>Search any medicine (e.g. Paracetamol) near you</li><li>Send a request to the nearest in-stock pharmacy</li><li>Chat to confirm price & pickup time</li></ul>
       ${button(`${baseUrl()}/`, "Search medicines now")}`;
  return {
    subject: isPharmacy
      ? "Your pharmacy is live — add stock to get requests"
      : "You're verified — find medicines near you",
    text: `Hi ${name || "there"},\n\nYour PharmaConnect email is verified. ${isPharmacy ? "Open your pharmacy dashboard, add stock, and respond to patient requests." : "Search medicines, send requests to nearby pharmacies, and chat to confirm pickup."}\n\n${baseUrl()}\n\n— PharmaConnect team`,
    html: layout(
      "Welcome",
      `You're in, ${safeName}!`,
      `<p>Your email is verified. Here's how to get value from PharmaConnect today:</p>${cta}
       <p style="font-size:12px;color:#64748b;">Tip: enable location so we can show the nearest in-stock pharmacies.</p>`
    ),
  };
}

export function passwordResetEmail(name: string, token: string) {
  const url = `${baseUrl()}/reset-password?token=${token}`;
  return {
    subject: "Reset your PharmaConnect password",
    text: `Hi ${name || "there"},\n\nWe received a password reset request. This link expires in 60 minutes:\n${url}\n\nIf you didn't request this, you can ignore this email.\n\n— PharmaConnect team`,
    html: layout(
      "Password reset",
      "Reset your password",
      `<p>Hi ${escapeHtml(name || "there")},</p><p>Click below to set a new password. This link <strong>expires in 60 minutes</strong>.</p>${button(url, "Reset password")}<p style="font-size:12px;color:#64748b;">Didn't ask for this? Just ignore the email — your password stays unchanged.</p>`
    ),
  };
}

export function passwordChangedEmail(name: string) {
  return {
    subject: "Your PharmaConnect password was changed",
    text: `Hi ${name || "there"},\n\nYour password was just changed. If this was you, no action needed. If not, reset your password immediately.\n\n— PharmaConnect team`,
    html: layout(
      "Security notice",
      "Password changed",
      `<p>Hi ${escapeHtml(name || "there")},</p><p>Your PharmaConnect password was just changed. If this was you, you're all set.</p><p>If you didn't do this, <a href="${baseUrl()}/forgot-password">reset your password now</a> and contact support.</p>`
    ),
  };
}

export function newRequestEmail(opts: {
  pharmacyName: string;
  patientName: string;
  medicineLabel: string;
}) {
  return {
    subject: `New medicine request: ${opts.medicineLabel}`,
    text: `Hi ${opts.pharmacyName},\n\n${opts.patientName} just requested ${opts.medicineLabel} from your pharmacy. Open your dashboard to mark it Available or Unavailable.\n\n${baseUrl()}/dashboard/pharmacy\n\n— PharmaConnect`,
    html: layout(
      "New request",
      `New request: ${escapeHtml(opts.medicineLabel)}`,
      `<p>Hi ${escapeHtml(opts.pharmacyName)},</p><p><strong>${escapeHtml(opts.patientName)}</strong> requested <strong>${escapeHtml(opts.medicineLabel)}</strong>.</p><p>Respond quickly — patients usually visit the first pharmacy that confirms stock.</p>${button(`${baseUrl()}/dashboard/pharmacy`, "Review request")}`
    ),
  };
}

export function requestStatusEmail(opts: {
  patientName: string;
  pharmacyName: string;
  medicineLabel: string;
  status: "AVAILABLE" | "UNAVAILABLE" | "PENDING";
}) {
  const available = opts.status === "AVAILABLE";
  return {
    subject: available
      ? `${opts.medicineLabel} is available at ${opts.pharmacyName}`
      : `Update on your ${opts.medicineLabel} request`,
    text: `Hi ${opts.patientName},\n\n${opts.pharmacyName} marked your request for ${opts.medicineLabel} as ${opts.status}.\n${available ? "Visit or call them soon to confirm pickup." : "Try another nearby pharmacy from the search page."}\n\n${baseUrl()}/\n\n— PharmaConnect`,
    html: layout(
      "Request update",
      available ? "Good news — it's in stock!" : "Request update",
      `<p>Hi ${escapeHtml(opts.patientName)},</p><p><strong>${escapeHtml(opts.pharmacyName)}</strong> marked <strong>${escapeHtml(opts.medicineLabel)}</strong> as <strong>${opts.status}</strong>.</p>${available ? `<p>Call or visit soon to confirm pickup before stock runs out.</p>${button(`${baseUrl()}/dashboard/patient`, "View my requests")}` : `<p>Don't worry — try another nearby pharmacy:</p>${button(`${baseUrl()}/`, "Search again")}`}`
    ),
  };
}

export function newMessageEmail(opts: {
  recipientName: string;
  senderName: string;
  medicineLabel: string;
  preview: string;
}) {
  const preview = opts.preview.length > 140 ? opts.preview.slice(0, 140) + "…" : opts.preview;
  return {
    subject: `New message from ${opts.senderName} (${opts.medicineLabel})`,
    text: `Hi ${opts.recipientName},\n\n${opts.senderName} sent you a message about ${opts.medicineLabel}:\n"${preview}"\n\nReply here: ${baseUrl()}/dashboard/patient\n\n— PharmaConnect`,
    html: layout(
      "New message",
      `New message from ${escapeHtml(opts.senderName)}`,
      `<p>Hi ${escapeHtml(opts.recipientName)},</p><p>About <strong>${escapeHtml(opts.medicineLabel)}</strong>:</p><blockquote style="border-left:3px solid #0f766e;padding-left:12px;color:#334155;">${escapeHtml(preview)}</blockquote>${button(`${baseUrl()}/chat`, "Open chat")}`
    ),
  };
}

export function pharmacyVerifiedEmail(pharmacyName: string, verified: boolean) {
  return {
    subject: verified
      ? "Your pharmacy is now Verified on PharmaConnect"
      : "Your pharmacy verification was removed",
    text: verified
      ? `Congratulations ${pharmacyName}!\n\nYour pharmacy is now VERIFIED on PharmaConnect. Patients will see a Verified badge on your listing, map pin, and profile — respond fast to requests to make the most of it.\n\n${baseUrl()}/dashboard/pharmacy`
      : `Hi ${pharmacyName},\n\nYour Verified badge was removed. Make sure your license, address, and stock are accurate, then contact support for re-verification.`,
    html: layout(
      verified ? "Verified" : "Verification update",
      verified ? "You're Verified!" : "Verification update",
      verified
        ? `<p>Congratulations, <strong>${escapeHtml(pharmacyName)}</strong>!</p><p>Your pharmacy now shows a <strong>Verified badge</strong> on cards, map pins, and your profile. Keep stock fresh and response times fast.</p>${button(`${baseUrl()}/dashboard/pharmacy`, "Open dashboard")}`
        : `<p>Hi ${escapeHtml(pharmacyName)},</p><p>Your Verified badge was removed. Check your license details, address pin, and stock accuracy, then reply to support for re-review.</p>`
    ),
  };
}

export function reportStatusEmail(opts: {
  reporterName: string;
  pharmacyName: string;
  status: string;
}) {
  return {
    subject: `Update on your report for ${opts.pharmacyName}`,
    text: `Hi ${opts.reporterName},\n\nThanks for keeping PharmaConnect accurate. Your report for ${opts.pharmacyName} is now ${opts.status}.\n\n— PharmaConnect team`,
    html: layout(
      "Report update",
      "Thanks for your report",
      `<p>Hi ${escapeHtml(opts.reporterName)},</p><p>Your report for <strong>${escapeHtml(opts.pharmacyName)}</strong> is now <strong>${escapeHtml(opts.status)}</strong>. Thanks for keeping listings accurate for everyone.</p>`
    ),
  };
}

export function lowStockAlertEmail(opts: {
  pharmacyName: string;
  medicineLabel: string;
  quantity: number;
  threshold: number;
}) {
  return {
    subject: `Low stock: ${opts.medicineLabel} (${opts.quantity} left)`,
    text: `Hi ${opts.pharmacyName},\n\nHeads up — ${opts.medicineLabel} is down to ${opts.quantity} units (your alert threshold is ${opts.threshold}).\n\nRestock soon so patients keep finding you in search. Open your dashboard to update stock.\n\n${baseUrl()}/dashboard/pharmacy\n\n— PharmaConnect`,
    html: layout(
      "Low stock",
      `Running low: ${escapeHtml(opts.medicineLabel)}`,
      `<p>Hi ${escapeHtml(opts.pharmacyName)},</p><p><strong>${escapeHtml(opts.medicineLabel)}</strong> is down to <strong>${opts.quantity} units</strong> (alert threshold: ${opts.threshold}).</p><p>Restock soon — listings with zero stock disappear from patient search.</p>${button(`${baseUrl()}/dashboard/pharmacy`, "Update stock")}`
    ),
  };
}

export function refillReminderEmail(opts: {
  patientName: string;
  medicineLabel: string;
  daysLeft: number;
}) {
  const dueLabel = opts.daysLeft <= 0 ? "today" : `in ${opts.daysLeft} day${opts.daysLeft === 1 ? "" : "s"}`;
  const safeName = escapeHtml(opts.patientName || "there");
  const safeLabel = escapeHtml(opts.medicineLabel);
  return {
    subject: `Refill soon: ${opts.medicineLabel}`,
    text: `Hi ${opts.patientName || "there"},\n\nYour ${opts.medicineLabel} course is expected to run out ${dueLabel}. Reorder early to avoid a gap — search nearby pharmacies that have it in stock.\n\n${baseUrl()}/?q=${encodeURIComponent(opts.medicineLabel)}\n\n— PharmaConnect`,
    html: layout(
      "Refill reminder",
      `Time to refill: ${safeLabel}`,
      `<p>Hi ${safeName},</p><p>Your <strong>${safeLabel}</strong> course is expected to run out <strong>${escapeHtml(dueLabel)}</strong>. Reorder early to avoid a gap.</p>${button(`${baseUrl()}/?q=${encodeURIComponent(opts.medicineLabel)}`, "Find it nearby")}`
    ),
  };
}

export function subscriptionReceiptEmail(opts: {
  pharmacyName: string;
  amount: number;
  transactionId?: string | null;
  planLabel: string;
  expiresAt: Date;
}) {
  const validUntil = opts.expiresAt.toISOString().slice(0, 10);
  return {
    subject: `PharmaConnect ${opts.planLabel} active`,
    text: `Hi ${opts.pharmacyName},\n\nYour ${opts.planLabel} payment of Rs. ${opts.amount} succeeded${opts.transactionId ? ` (txn ${opts.transactionId})` : ""}. The plan is active until ${validUntil}.\n\n${baseUrl()}/dashboard/pharmacy`,
    html: layout(
      "Payment receipt",
      `${opts.planLabel} active`,
      `<p>Hi ${escapeHtml(opts.pharmacyName)},</p><p>Your <strong>${escapeHtml(opts.planLabel)}</strong> payment of <strong>Rs. ${opts.amount}</strong> succeeded${opts.transactionId ? ` (txn <code>${escapeHtml(opts.transactionId)}</code>)` : ""}. The plan is active until <strong>${validUntil}</strong>.</p>${button(`${baseUrl()}/dashboard/pharmacy`, "Open dashboard")}`
    ),
  };
}

/* ─────────────────────────── SPECS 7A: Reserve & Hold ─────────────────────────── */

/** To the pharmacy the moment a patient asks to reserve stock. */
export function newHoldRequestEmail(opts: {
  pharmacyName: string;
  patientName: string;
  medicineLabel: string;
  quantity: number;
  note?: string | null;
}) {
  const noteBlock = opts.note
    ? `<p style="margin:12px 0;padding:10px 14px;background:#f8fafc;border-left:3px solid #0f766e;border-radius:6px;font-size:13px;">Note from the patient: <em>${escapeHtml(opts.note)}</em></p>`
    : "";
  return {
    subject: `Reserve request: ${opts.quantity}× ${opts.medicineLabel}`,
    text: `Hi ${opts.pharmacyName},\n\n${opts.patientName} wants to reserve ${opts.quantity} × ${opts.medicineLabel} for pickup. Open your dashboard to Confirm (the patient gets a pickup code and the stock is committed) or Decline.\n\n${baseUrl()}/dashboard/pharmacy\n\n— PharmaConnect`,
    html: layout(
      "Reserve request",
      `Reserve request: ${escapeHtml(opts.medicineLabel)}`,
      `<p>Hi ${escapeHtml(opts.pharmacyName)},</p>
       <p><strong>${escapeHtml(opts.patientName)}</strong> wants to reserve <strong>${opts.quantity} × ${escapeHtml(opts.medicineLabel)}</strong> for pickup.</p>
       ${noteBlock}
       <p>Confirming commits the stock and issues the patient a pickup code; declining costs nothing.</p>
       ${button(`${baseUrl()}/dashboard/pharmacy`, "Review reserve request")}`
    ),
  };
}

/** To the patient once the pharmacy confirms: the code, the window, the way there. */
export function holdConfirmedEmail(opts: {
  patientName: string;
  pharmacyName: string;
  medicineLabel: string;
  quantity: number;
  code: string;
  expiresAt: Date;
  address: string;
  latitude: number;
  longitude: number;
}) {
  const directions = `https://www.google.com/maps/dir/?api=1&destination=${opts.latitude},${opts.longitude}`;
  const expiry = formatInKathmandu(opts.expiresAt);
  return {
    subject: `Reserved: ${opts.medicineLabel} — pickup code ${opts.code}`,
    text: `Hi ${opts.patientName},\n\n${opts.pharmacyName} has reserved ${opts.quantity} × ${opts.medicineLabel} for you.\n\nPickup code: ${opts.code} — show it at the counter.\nCollect before: ${expiry} (Nepal time)\nWhere: ${opts.pharmacyName}, ${opts.address}\nDirections: ${directions}\n\n${baseUrl()}/dashboard/patient\n\n— PharmaConnect`,
    html: layout(
      "Reserve confirmed",
      "Your medicine is reserved",
      `<p>Hi ${escapeHtml(opts.patientName)},</p>
       <p><strong>${escapeHtml(opts.pharmacyName)}</strong> has reserved <strong>${opts.quantity} × ${escapeHtml(opts.medicineLabel)}</strong> for pickup.</p>
       <p style="margin:20px 0;padding:14px 18px;background:#f0fdfa;border:1px solid #99f6e4;border-radius:10px;text-align:center;">
         <span style="font-size:12px;color:#0f766e;text-transform:uppercase;letter-spacing:1px;">Pickup code</span><br/>
         <span style="font-family:'Courier New',monospace;font-size:28px;font-weight:bold;color:#0f172a;letter-spacing:4px;">${escapeHtml(opts.code)}</span>
       </p>
       <p><strong>Show this code at the counter.</strong> Collect before <strong>${escapeHtml(expiry)}</strong> (Nepal time) — after that the stock is released to other patients.</p>
       <p style="font-size:13px;color:#475569;">📍 ${escapeHtml(opts.pharmacyName)}, ${escapeHtml(opts.address)}</p>
       ${button(directions, "Get directions")}`
    ),
  };
}

/** To the patient when the pharmacy declines the reserve. */
export function holdDeclinedEmail(opts: {
  patientName: string;
  pharmacyName: string;
  medicineLabel: string;
}) {
  return {
    subject: `Update on your ${opts.medicineLabel} reserve`,
    text: `Hi ${opts.patientName},\n\n${opts.pharmacyName} could not take your reserve request for ${opts.medicineLabel} — they are not able to set it aside right now.\n\nNo worries: other pharmacies nearby may have it.\n\n${baseUrl()}/\n\n— PharmaConnect`,
    html: layout(
      "Reserve declined",
      "This reserve didn't work out",
      `<p>Hi ${escapeHtml(opts.patientName)},</p><p><strong>${escapeHtml(opts.pharmacyName)}</strong> declined your reserve of <strong>${escapeHtml(opts.medicineLabel)}</strong>. Nothing was charged and no stock was touched.</p><p>Other pharmacies nearby may still have it:</p>${button(`${baseUrl()}/`, "Search again")}`
    ),
  };
}

/** To the pharmacy when the patient cancels; `released` says whether stock went back. */
export function holdCancelledEmail(opts: {
  pharmacyName: string;
  patientName: string;
  medicineLabel: string;
  quantity: number;
  released: boolean;
}) {
  const release = opts.released
    ? ` The ${opts.quantity} unit${opts.quantity === 1 ? "" : "s"} are back in your inventory.`
    : "";
  return {
    subject: `Reserve cancelled: ${opts.quantity}× ${opts.medicineLabel}`,
    text: `Hi ${opts.pharmacyName},\n\n${opts.patientName} cancelled their reserve of ${opts.quantity} × ${opts.medicineLabel}.${release}\n\n${baseUrl()}/dashboard/pharmacy\n\n— PharmaConnect`,
    html: layout(
      "Reserve cancelled",
      "A patient cancelled a reserve",
      `<p>Hi ${escapeHtml(opts.pharmacyName)},</p><p><strong>${escapeHtml(opts.patientName)}</strong> cancelled their reserve of <strong>${opts.quantity} × ${escapeHtml(opts.medicineLabel)}</strong>.${escapeHtml(release.trim())}</p>${button(`${baseUrl()}/dashboard/pharmacy`, "Open dashboard")}`
    ),
  };
}

/**
 * To both sides when a hold lapses. One template, two audiences: the patient
 * hears "search again", the pharmacy hears "stock is back / respond faster".
 * `confirmed` distinguishes an uncollected hold from an unanswered request.
 */
export function holdExpiredEmail(opts: {
  audience: "patient" | "pharmacy";
  patientName: string;
  pharmacyName: string;
  medicineLabel: string;
  quantity: number;
  confirmed: boolean;
}) {
  const { audience, medicineLabel, quantity, confirmed } = opts;
  const safeLabel = escapeHtml(medicineLabel);

  if (audience === "patient") {
    const subject = confirmed
      ? `Your ${medicineLabel} reserve window ended`
      : `Your ${medicineLabel} reserve request lapsed`;
    const body = confirmed
      ? `<p>Hi ${escapeHtml(opts.patientName)},</p><p>Your reserve of <strong>${quantity} × ${safeLabel}</strong> at <strong>${escapeHtml(opts.pharmacyName)}</strong> was not collected in time, so the stock went back on the shelf.</p><p>It is worth another try — or search for another pharmacy that has it:</p>${button(`${baseUrl()}/`, "Search again")}`
      : `<p>Hi ${escapeHtml(opts.patientName)},</p><p>Your reserve request for <strong>${safeLabel}</strong> went unanswered for 48 hours and has lapsed.</p><p>Other pharmacies nearby may have it:</p>${button(`${baseUrl()}/`, "Search again")}`;
    return {
      subject,
      text: confirmed
        ? `Hi ${opts.patientName},\n\nYour reserve of ${quantity} × ${medicineLabel} at ${opts.pharmacyName} was not collected in time — the stock was released back to the pharmacy.\n\nTry again, or find another pharmacy:\n${baseUrl()}/\n\n— PharmaConnect`
        : `Hi ${opts.patientName},\n\nYour reserve request for ${medicineLabel} went unanswered for 48 hours and has lapsed.\n\nFind another pharmacy:\n${baseUrl()}/\n\n— PharmaConnect`,
      html: layout(
        confirmed ? "Reserve expired" : "Reserve lapsed",
        confirmed ? "Your reserve window ended" : "Your reserve request lapsed",
        body
      ),
    };
  }

  const subject = confirmed
    ? `Expired hold: ${quantity}× ${medicineLabel} released`
    : `Unanswered reserve request: ${medicineLabel}`;
  const body = confirmed
    ? `<p>Hi ${escapeHtml(opts.pharmacyName)},</p><p>The confirmed reserve of <strong>${quantity} × ${safeLabel}</strong> was not collected in time. The stock is back in your inventory and shows as available again.</p><p>Confirmed holds that go uncollected tie up stock other patients could buy — worth a quick check of the holds queue.</p>${button(`${baseUrl()}/dashboard/pharmacy`, "Open dashboard")}`
    : `<p>Hi ${escapeHtml(opts.pharmacyName)},</p><p>A patient's reserve request for <strong>${safeLabel}</strong> went unanswered for 48 hours and has lapsed.</p><p>Quick responses keep patients trusting your listings — the requests queue is one tap away.</p>${button(`${baseUrl()}/dashboard/pharmacy`, "Review requests")}`;
  return {
    subject,
    text: confirmed
      ? `Hi ${opts.pharmacyName},\n\nThe confirmed reserve of ${quantity} × ${medicineLabel} expired uncollected. The stock has been released back to your inventory.\n\n${baseUrl()}/dashboard/pharmacy\n\n— PharmaConnect`
      : `Hi ${opts.pharmacyName},\n\nA patient's reserve request for ${medicineLabel} lapsed after 48 hours unanswered.\n\n${baseUrl()}/dashboard/pharmacy\n\n— PharmaConnect`,
    html: layout(
      confirmed ? "Hold expired" : "Reserve request lapsed",
      confirmed ? "An uncollected hold expired" : "A reserve request lapsed",
      body
    ),
  };
}
