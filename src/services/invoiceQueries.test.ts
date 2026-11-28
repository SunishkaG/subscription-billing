import { Prisma, type PrismaClient } from "@prisma/client";
import { describe, expect, it, vi } from "vitest";
import { getInvoiceSortSql, parseInvoiceListParams, queryInvoices } from "./invoiceQueries";

describe("invoice list queries", () => {
  it("parses URL query params with safe defaults and falls back on invalid values", () => {
    expect(
      parseInvoiceListParams({
        q: " acme ",
        status: "ISSUED",
        overdue: "true",
        sortBy: "amount",
        sortDir: "desc",
        page: "3",
        pageSize: "10",
      }),
    ).toEqual({
      q: "acme",
      status: "ISSUED",
      overdue: "true",
      ownerId: undefined,
      sortBy: "amount",
      sortDir: "desc",
      page: 3,
      pageSize: 10,
    });

    expect(
      parseInvoiceListParams({
        status: "INVALID",
        sortBy: "hacked",
        page: "-5",
      }),
    ).toEqual({
      sortBy: "dueDate",
      sortDir: "asc",
      page: 1,
      pageSize: 20,
    });
  });

  it("includes stable i.id ASC tie-breaker in every sort mapping", () => {
    for (const sortBy of ["dueDate", "amount", "status"] as const) {
      for (const sortDir of ["asc", "desc"] as const) {
        const sql = getInvoiceSortSql(sortBy, sortDir);
        expect(sql.strings.join(" ")).toContain("i.id ASC");
      }
    }
  });

  it("applies owner/collaborator SQL scoping for account managers and omits it for billing admin", async () => {
    const queryRawMock = vi.fn().mockResolvedValue([
      {
        id: "inv-1",
        invoice_number: "INV-001001",
        subscription_id: "sub-1",
        customer_name: "Acme Corp",
        billing_email: "ap@acme.test",
        plan_name: "Pro",
        billing_cycle: "MONTHLY",
        owner_id: "00000000-0000-0000-0000-000000000002",
        owner_name: "Mgr 1",
        period_start: new Date("2026-11-01T00:00:00Z"),
        period_end: new Date("2026-11-30T00:00:00Z"),
        amount: new Prisma.Decimal("199.00"),
        due_date: new Date("2020-01-01T00:00:00Z"),
        status: "ISSUED",
        total_count: BigInt(1),
      },
    ]);
    const fakePrisma = { $queryRaw: queryRawMock } as unknown as PrismaClient;

    const mgrResult = await queryInvoices(
      { id: "00000000-0000-0000-0000-000000000002", role: "ACCOUNT_MANAGER" },
      { q: "acme", overdue: "true", page: 1, pageSize: 20 },
      fakePrisma,
    );
    expect(mgrResult.totalCount).toBe(1);
    expect(mgrResult.items[0]?.isOverdue).toBe(true);
    const mgrSql = (queryRawMock.mock.calls[0]?.[0] as Prisma.Sql).strings.join(" ");
    expect(mgrSql).toContain("subscription_collaborators");

    queryRawMock.mockClear();
    await queryInvoices(
      { id: "00000000-0000-0000-0000-000000000001", role: "BILLING_ADMIN" },
      { page: 1, pageSize: 20 },
      fakePrisma,
    );
    const adminSql = (queryRawMock.mock.calls[0]?.[0] as Prisma.Sql).strings.join(" ");
    expect(adminSql).not.toContain("subscription_collaborators");
  });
});
