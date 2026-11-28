import { Prisma } from "@prisma/client";

const MONEY_REGEX = /^\d+(?:\.\d{1,2})?$/;

/**
 * Validates and normalizes an exact positive decimal string (up to 2 decimal places)
 * without converting through IEEE-754 floating point.
 */
export function parsePositiveMoney(raw: string): Prisma.Decimal {
  const trimmed = raw.trim();
  if (!MONEY_REGEX.test(trimmed)) {
    throw new Error("Amount must be a valid decimal with up to 2 decimal places");
  }
  const dec = new Prisma.Decimal(trimmed);
  if (dec.lte(0)) {
    throw new Error("Amount must be greater than 0");
  }
  return dec;
}

export function toDecimal(value: Prisma.Decimal | string): Prisma.Decimal {
  return value instanceof Prisma.Decimal ? value : new Prisma.Decimal(value);
}

export function formatMoney(value: Prisma.Decimal | string): string {
  return toDecimal(value).toFixed(2);
}

/**
 * Formats a decimal string with grouping commas using pure string math (never float).
 */
export function formatDisplayCurrency(value: Prisma.Decimal | string): string {
  const fixed = formatMoney(value);
  const [intPart = "0", fracPart = "00"] = fixed.split(".");
  const grouped = intPart.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  return `₹${grouped}.${fracPart}`;
}
