import { describe, expect, it } from "vitest";
import { getCurrentBillingPeriod } from "./billingPeriods";

describe("anchored billing period calculation", () => {
  it("clamps month-end anchor (Jan 31 -> Feb 28 -> Mar 31) without drifting", () => {
    // Non-leap year 2026: Jan 31 start
    const jan = getCurrentBillingPeriod("2026-01-31", "MONTHLY", "2026-02-10");
    expect(jan).toEqual({
      ok: true,
      periodStart: "2026-01-31",
      periodEnd: "2026-02-27",
      dueDate: "2026-02-14",
    });

    const feb = getCurrentBillingPeriod("2026-01-31", "MONTHLY", "2026-03-15");
    expect(feb).toEqual({
      ok: true,
      periodStart: "2026-02-28",
      periodEnd: "2026-03-30",
      dueDate: "2026-03-14",
    });

    const mar = getCurrentBillingPeriod("2026-01-31", "MONTHLY", "2026-04-05");
    expect(mar).toEqual({
      ok: true,
      periodStart: "2026-03-31",
      periodEnd: "2026-04-29",
      dueDate: "2026-04-14",
    });
  });

  it("handles leap year Feb 29 monthly and annual anchors cleanly", () => {
    // Monthly started 2024-01-31 in leap year 2024 -> Feb 29, then Mar 31
    const leapFeb = getCurrentBillingPeriod("2024-01-31", "MONTHLY", "2024-02-29");
    expect(leapFeb).toEqual({
      ok: true,
      periodStart: "2024-02-29",
      periodEnd: "2024-03-30",
      dueDate: "2024-03-14",
    });

    // Annual started 2024-02-29: 2025 clamps to Feb 28, 2028 returns to Feb 29
    const year2025 = getCurrentBillingPeriod("2024-02-29", "ANNUAL", "2025-06-01");
    expect(year2025).toEqual({
      ok: true,
      periodStart: "2025-02-28",
      periodEnd: "2026-02-27",
      dueDate: "2025-03-14",
    });

    const year2028 = getCurrentBillingPeriod("2024-02-29", "ANNUAL", "2028-02-29");
    expect(year2028).toEqual({
      ok: true,
      periodStart: "2028-02-29",
      periodEnd: "2029-02-27",
      dueDate: "2028-03-14",
    });
  });

  it("reports failure with reason when subscription has not started yet", () => {
    const future = getCurrentBillingPeriod("2026-12-01", "MONTHLY", "2026-11-28");
    expect(future).toEqual({
      ok: false,
      reason: "Subscription has not started yet (starts 2026-12-01)",
    });
  });
});
