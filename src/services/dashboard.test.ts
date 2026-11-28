import { Prisma, type PrismaClient } from "@prisma/client";
import { describe, expect, it, vi } from "vitest";
import { getDashboardData } from "./dashboard";

describe("dashboard aggregations", () => {
  it("pads all 8 Monday-start weeks including empty weeks and scopes queries for managers", async () => {
    const queryRawMock = vi
      .fn()
      // 1. headlines
      .mockResolvedValueOnce([
        {
          issued_this_month_count: BigInt(12),
          revenue_this_month: new Prisma.Decimal("4500.00"),
          receivables_total: new Prisma.Decimal("1200.00"),
          overdue_count: BigInt(2),
        },
      ])
      // 2. credit notes
      .mockResolvedValueOnce([{ credit_notes_this_month: new Prisma.Decimal("250.00") }])
      // 3. status breakdown
      .mockResolvedValueOnce([
        { status: "ISSUED", cnt: BigInt(3), total: new Prisma.Decimal("1200.00") },
        { status: "PAID", cnt: BigInt(8), total: new Prisma.Decimal("4500.00") },
      ])
      // 4. plan breakdown
      .mockResolvedValueOnce([
        { plan_name: "Enterprise", cnt: BigInt(4), total: new Prisma.Decimal("4000.00") },
      ])
      // 5. weekly revenue (only 2 non-empty weeks)
      .mockResolvedValueOnce([
        { week_start: new Date("2026-10-12T00:00:00Z"), revenue: new Prisma.Decimal("1000.00") },
        { week_start: new Date("2026-11-23T00:00:00Z"), revenue: new Prisma.Decimal("3500.00") },
      ]);

    const fakePrisma = { $queryRaw: queryRawMock } as unknown as PrismaClient;

    const data = await getDashboardData(
      { id: "00000000-0000-0000-0000-000000000002", role: "ACCOUNT_MANAGER" },
      fakePrisma,
      "2026-11-28",
    );

    expect(data.headlines).toEqual({
      issuedThisMonthCount: 12,
      revenueCollectedThisMonth: "4500.00",
      creditNotesThisMonth: "250.00",
      receivablesTotal: "1200.00",
      overdueCount: 2,
    });
    expect(data.byStatus.map((s) => s.status)).toEqual(["DRAFT", "ISSUED", "PAID", "VOID"]);
    expect(data.byStatus.find((s) => s.status === "DRAFT")?.count).toBe(0);
    expect(data.weeklyRevenue).toHaveLength(8);
    expect(data.weeklyRevenue[0]?.weekStart).toBe("2026-10-05");
    expect(data.weeklyRevenue[0]?.revenue).toBe("0.00");
    expect(data.weeklyRevenue[1]?.revenue).toBe("1000.00");
    expect(data.weeklyRevenue[7]?.weekStart).toBe("2026-11-23");
    expect(data.weeklyRevenue[7]?.revenue).toBe("3500.00");

    // Manager SQL must contain collaborator scope check
    const firstSql = (queryRawMock.mock.calls[0]?.[0] as Prisma.Sql).strings.join(" ");
    expect(firstSql).toContain("subscription_collaborators");
  });
});
