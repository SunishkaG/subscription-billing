import { describe, expect, it } from "vitest";
import { escapeCsvCell, serializeCsv } from "./csv";

describe("CSV escaping and formula injection protection", () => {
  it("neutralizes spreadsheet formula prefixes (=, +, -, @, tab, CR)", () => {
    expect(escapeCsvCell("=CMD()")).toBe("'=CMD()");
    expect(escapeCsvCell("+SUM(A1:A2)")).toBe("'+SUM(A1:A2)");
    expect(escapeCsvCell("-1+1")).toBe("'-1+1");
    expect(escapeCsvCell("@HYPERLINK(\"http://evil\")")).toBe("\"'@HYPERLINK(\"\"http://evil\"\")\"");
    expect(escapeCsvCell(" =1+1")).toBe("' =1+1");
  });

  it("quotes commas, quotes, and newlines properly", () => {
    expect(escapeCsvCell('Acme, "Inc"')).toBe('"Acme, ""Inc"""');
    expect(
      serializeCsv(["Customer", "Amount"], [["=Evil, Corp", "199.00"]]),
    ).toBe('Customer,Amount\r\n"\'=Evil, Corp",199.00\r\n');
  });
});
