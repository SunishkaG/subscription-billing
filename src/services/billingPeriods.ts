import type { BillingCycle } from "@prisma/client";
import { getTodayIstDateString } from "@/lib/timezone";

export type BillingPeriodResult =
  | {
      ok: true;
      periodStart: string;
      periodEnd: string;
      dueDate: string;
    }
  | {
      ok: false;
      reason: string;
    };

function splitIso(isoDate: string): [number, number, number] {
  const parts = isoDate.split("-").map(Number);
  return [parts[0] ?? 1970, parts[1] ?? 1, parts[2] ?? 1];
}

function formatParts(year: number, month1To12: number, day: number): string {
  return `${year}-${String(month1To12).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

export function addDaysIso(isoDate: string, days: number): string {
  const [y, m, d] = splitIso(isoDate);
  const dt = new Date(Date.UTC(y, m - 1, d + days));
  return dt.toISOString().slice(0, 10);
}

/**
 * Computes an anchored date `offsetMonths` after `(anchorYear, anchorMonth, anchorDay)`,
 * clamping to the last day of shorter months without drifting the anchor day.
 */
export function addAnchoredMonths(
  anchorYear: number,
  anchorMonth1To12: number,
  anchorDay: number,
  offsetMonths: number,
): string {
  const totalZeroMonths = anchorYear * 12 + (anchorMonth1To12 - 1) + offsetMonths;
  const targetYear = Math.floor(totalZeroMonths / 12);
  const targetMonth = (totalZeroMonths % 12) + 1;
  const daysInTargetMonth = new Date(Date.UTC(targetYear, targetMonth, 0)).getUTCDate();
  const clampedDay = Math.min(anchorDay, daysInTargetMonth);
  return formatParts(targetYear, targetMonth, clampedDay);
}

/**
 * Computes the active billing period containing `todayIst` anchored on `startDateIso`.
 * Generated draft invoices are due 14 days after `periodStart`.
 */
export function getCurrentBillingPeriod(
  startDateIso: string,
  cycle: BillingCycle,
  todayIst: string = getTodayIstDateString(),
): BillingPeriodResult {
  if (startDateIso > todayIst) {
    return {
      ok: false,
      reason: `Subscription has not started yet (starts ${startDateIso})`,
    };
  }

  const [startY, startM, startD] = splitIso(startDateIso);
  const [todayY, todayM] = splitIso(todayIst);
  const stepMonths = cycle === "MONTHLY" ? 1 : 12;

  const approxPeriods =
    cycle === "MONTHLY"
      ? (todayY - startY) * 12 + (todayM - startM)
      : todayY - startY;

  let periodIndex = Math.max(0, approxPeriods);
  while (
    periodIndex > 0 &&
    addAnchoredMonths(startY, startM, startD, periodIndex * stepMonths) > todayIst
  ) {
    periodIndex -= 1;
  }
  while (
    addAnchoredMonths(startY, startM, startD, (periodIndex + 1) * stepMonths) <= todayIst
  ) {
    periodIndex += 1;
  }

  const periodStart = addAnchoredMonths(startY, startM, startD, periodIndex * stepMonths);
  const nextPeriodStart = addAnchoredMonths(startY, startM, startD, (periodIndex + 1) * stepMonths);
  const periodEnd = addDaysIso(nextPeriodStart, -1);
  const dueDate = addDaysIso(periodStart, 14);

  return {
    ok: true,
    periodStart,
    periodEnd,
    dueDate,
  };
}
