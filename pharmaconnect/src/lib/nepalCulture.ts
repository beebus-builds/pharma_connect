/**
 * Nepalese calendar + festival helpers.
 *
 * Uses the platform's own ICU Nepali calendar (`ca-nepali`) instead of a
 * hand-copied Bikram Sambat month-length table: the browser (and Node >= 13
 * with full-icu) already knows the exact BS month lengths, so the date we show
 * in the footer cannot drift the way a static table does. Where the calendar
 * is unavailable every helper returns null and the UI simply omits the line.
 */

import type { MessageKey } from "./i18n";

const DEVANAGARI_DIGITS = "०१२३४५६७८९";

/** "102" -> "१०२". Non-digit characters pass through untouched. */
export function toNepaliDigits(value: string | number): string {
  return String(value).replace(/\d/g, (d) => DEVANAGARI_DIGITS[Number(d)]);
}

export interface NepaliCalendarParts {
  /** BS year, e.g. 2083. */
  year: number;
  /** BS month, 1 (Baisakh) … 12 (Chaitra). */
  month: number;
  /** BS day of month. */
  day: number;
}

function nepaliCalendar(): Intl.DateTimeFormat | null {
  try {
    const format = new Intl.DateTimeFormat("ne-NP-u-ca-nepali", {
      day: "numeric",
      month: "numeric",
      year: "numeric",
    });
    // Some runtimes silently fall back to Gregorian when the calendar is
    // missing; only trust the parts when the resolved calendar really is nepali.
    if (format.resolvedOptions().calendar !== "nepali") return null;
    return format;
  } catch {
    return null;
  }
}

/** Numeric BS parts for a date, or null where the ICU calendar is unavailable. */
export function getNepaliCalendarParts(date: Date = new Date()): NepaliCalendarParts | null {
  const format = nepaliCalendar();
  if (!format) return null;
  try {
    const parts: NepaliCalendarParts = { year: 0, month: 0, day: 0 };
    for (const part of format.formatToParts(date)) {
      if (part.type === "year") parts.year = Number(part.value);
      else if (part.type === "month") parts.month = Number(part.value);
      else if (part.type === "day") parts.day = Number(part.value);
    }
    return parts.year > 0 && parts.month >= 1 && parts.month <= 12 ? parts : null;
  } catch {
    return null;
  }
}

/**
 * Long-form BS date for display. Nepali locale renders real Devanagari month
 * names and digits ("२६ मंसिर २०८३"); English renders the transliteration
 * ("26 Mangsir 2083") so the calendar reads the same way in both languages.
 */
export function formatNepaliDate(date: Date, locale: "en" | "ne"): string | null {
  try {
    const tag = locale === "ne" ? "ne-NP-u-ca-nepali" : "en-US-u-ca-nepali-nu-latn";
    const format = new Intl.DateTimeFormat(tag, {
      day: "numeric",
      month: "long",
      year: "numeric",
    });
    if (format.resolvedOptions().calendar !== "nepali") return null;
    return format.format(date);
  } catch {
    return null;
  }
}

/**
 * Seasonal festival greeting, keyed to the BS month rather than fixed
 * Gregorian dates (Dashain and Tihar move every year):
 * - Ashwin (month 6), days 1–12 ≈ Navaratri through Dashami.
 * - Kartik (month 7), day 24 onwards ≈ the Tihar cluster at the month's end.
 * Returns an i18n key, or null outside those windows.
 */
export function festivalGreetingKey(date: Date = new Date()): MessageKey | null {
  const parts = getNepaliCalendarParts(date);
  if (!parts) return null;
  if (parts.month === 6 && parts.day <= 12) return "culture.dashain";
  if (parts.month === 7 && parts.day >= 24) return "culture.tihar";
  return null;
}
