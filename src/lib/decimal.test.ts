import { describe, expect, it } from "vitest";
import { formatDisplayCurrency, formatMoney, parsePositiveMoney } from "./decimal";

describe("decimal money helpers", () => {
  it("parses exact decimal strings without floating-point precision loss", () => {
    expect(parsePositiveMoney("9999999999.99").toFixed(2)).toBe("9999999999.99");
    expect(parsePositiveMoney("19.9").toFixed(2)).toBe("19.90");
    expect(formatMoney("0.10")).toBe("0.10");
  });

  it("rejects zero, negative, and >2 decimal place inputs", () => {
    expect(() => parsePositiveMoney("0")).toThrow();
    expect(() => parsePositiveMoney("-10.00")).toThrow();
    expect(() => parsePositiveMoney("10.123")).toThrow();
    expect(() => parsePositiveMoney("abc")).toThrow();
  });

  it("formats currency cleanly via string grouping", () => {
    expect(formatDisplayCurrency("1234567.5")).toBe("₹1,234,567.50");
  });
});
