import { describe, expect, it } from "vitest";
import { APP_TIMEZONE, formatDateOnly, getTodayIstDateString, parseDateOnly } from "./timezone";

describe("timezone helpers", () => {
  it("uses Asia/Kolkata as the single business timezone", () => {
    expect(APP_TIMEZONE).toBe("Asia/Kolkata");
  });

  it("formats UTC instant into IST calendar date", () => {
    // 2026-11-28T20:00:00Z is 2026-11-29T01:30:00+05:30 in IST
    const instant = new Date("2026-11-28T20:00:00.000Z");
    expect(getTodayIstDateString(instant)).toBe("2026-11-29");
  });

  it("round-trips date-only strings without shifting", () => {
    const d = parseDateOnly("2026-02-28");
    expect(formatDateOnly(d)).toBe("2026-02-28");
  });

  it("rejects impossible calendar dates", () => {
    expect(() => parseDateOnly("2026-02-29")).toThrow();
  });
});
