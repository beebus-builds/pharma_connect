import { describe, it, expect } from "vitest";
import {
  toNepaliDigits,
  getNepaliCalendarParts,
  formatNepaliDate,
  festivalGreetingKey,
} from "../nepalCulture";

describe("toNepaliDigits", () => {
  it("converts Latin digits to Devanagari and leaves other text alone", () => {
    expect(toNepaliDigits("102")).toBe("१०२");
    expect(toNepaliDigits("Rs. 2083")).toBe("Rs. २०८३");
    expect(toNepaliDigits("Baisakh")).toBe("Baisakh");
  });
});

describe("Nepali (BS) calendar", () => {
  it("resolves BS parts where ICU supports the nepali calendar", () => {
    const parts = getNepaliCalendarParts(new Date("2026-12-11T12:00:00+05:45"));
    // Runtimes compiled without the calendar return null by design; the UI
    // then omits the BS line. Only assert where the calendar exists.
    if (parts) {
      expect(parts.year).toBe(2083);
      expect(parts.month).toBeGreaterThanOrEqual(1);
      expect(parts.month).toBeLessThanOrEqual(12);
      expect(parts.day).toBeGreaterThanOrEqual(1);
    }
  });

  it("formats a long BS date in both locales, or returns null unsupported", () => {
    const date = new Date("2026-04-14T12:00:00+05:45");
    const ne = formatNepaliDate(date, "ne");
    const en = formatNepaliDate(date, "en");
    if (ne) expect(ne).toContain("२०८३");
    if (en) expect(en).toContain("2083");
  });

  it("never throws for festival greetings and keys them to BS months", () => {
    expect(() => festivalGreetingKey(new Date())).not.toThrow();
    const key = festivalGreetingKey(new Date("2026-10-05T12:00:00+05:45"));
    // Early October is Ashwin in BS — Dashain season — where supported.
    if (getNepaliCalendarParts(new Date("2026-10-05T12:00:00+05:45"))) {
      expect(key === "culture.dashain" || key === null).toBe(true);
    }
  });
});
