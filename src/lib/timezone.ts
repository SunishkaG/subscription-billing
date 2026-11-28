/**
 * Single source of truth for business timezone ("today", "this month", weeks).
 */
export const APP_TIMEZONE = "Asia/Kolkata";

const IST_DATE_FORMATTER = new Intl.DateTimeFormat("en-CA", {
  timeZone: APP_TIMEZONE,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

/**
 * Returns today's calendar date in Asia/Kolkata as YYYY-MM-DD.
 */
export function getTodayIstDateString(now: Date = new Date()): string {
  return IST_DATE_FORMATTER.format(now);
}

/**
 * Parses a YYYY-MM-DD string into a UTC Date at midnight (for Prisma @db.Date columns).
 */
export function parseDateOnly(isoDate: string): Date {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate);
  if (!match) {
    throw new Error(`Invalid date-only string: ${isoDate}`);
  }
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const date = new Date(Date.UTC(year, month - 1, day));
  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day
  ) {
    throw new Error(`Invalid calendar date: ${isoDate}`);
  }
  return date;
}

/**
 * Formats a UTC Date (representing a @db.Date column) back to YYYY-MM-DD.
 */
export function formatDateOnly(date: Date): string {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, "0");
  const d = String(date.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function getMonthBoundsIst(todayIst: string = getTodayIstDateString()): {
  monthStart: string;
  nextMonthStart: string;
} {
  const [y, m] = todayIst.split("-").map(Number);
  const year = y ?? 2026;
  const month = m ?? 1;
  const monthStart = `${year}-${String(month).padStart(2, "0")}-01`;
  const nextYear = month === 12 ? year + 1 : year;
  const nextMonth = month === 12 ? 1 : month + 1;
  const nextMonthStart = `${nextYear}-${String(nextMonth).padStart(2, "0")}-01`;
  return { monthStart, nextMonthStart };
}

/**
 * Returns the Monday (YYYY-MM-DD) of the week containing `isoDate` (Monday-start weeks).
 */
export function getMondayOfWeek(isoDate: string): string {
  const dt = parseDateOnly(isoDate);
  const day = dt.getUTCDay(); // 0 = Sun, 1 = Mon, ...
  const diffToMonday = day === 0 ? -6 : 1 - day;
  dt.setUTCDate(dt.getUTCDate() + diffToMonday);
  return formatDateOnly(dt);
}

/**
 * Returns the 8 Monday week-start dates ending with the current week's Monday (IST).
 */
export function getLast8WeekMondaysIst(todayIst: string = getTodayIstDateString()): string[] {
  const currentMonday = getMondayOfWeek(todayIst);
  const base = parseDateOnly(currentMonday);
  const weeks: string[] = [];
  for (let i = 7; i >= 0; i -= 1) {
    const dt = new Date(base.getTime());
    dt.setUTCDate(dt.getUTCDate() - i * 7);
    weeks.push(formatDateOnly(dt));
  }
  return weeks;
}
