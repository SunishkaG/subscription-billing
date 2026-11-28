import { Prisma, type PrismaClient } from "@prisma/client";
import { describe, expect, it, vi } from "vitest";
import { ForbiddenError } from "@/lib/errors";
import { bulkGenerateCurrentInvoices, exportReceivablesCsv } from "./bulkBilling";

const admin = { id: "admin-1", role: "BILLING_ADMIN" as const };
const manager = { id: "mgr-1", role: "ACCOUNT_MANAGER" as const };

describe("bulk billing and receivables CSV", () => {
  it("forbids account managers from bulk generating or exporting CSV (403)", async () => {
    const fakePrisma = {} as PrismaClient;
    await expect(bulkGenerateCurrentInvoices(manager, fakePrisma, "2026-11-28")).rejects.toThrow(
      ForbiddenError,
    );
    await expect(exportReceivablesCsv(manager, fakePrisma, "2026-11-28")).rejects.toThrow(
      ForbiddenError,
    );
  });

  it("generates once, skips on second run, isolates failures, and reports future start as failed", async () => {
    const subs = [
      {
        id: "sub-active",
        customerName: "Acme Corp",
        planName: "Pro",
        billingCycle: "MONTHLY",
        price: new Prisma.Decimal("99.00"),
        startDate: new Date("2026-10-15T00:00:00Z"),
      },
      {
        id: "sub-future",
        customerName: "Future Co",
        planName: "Starter",
        billingCycle: "MONTHLY",
        price: new Prisma.Decimal("29.00"),
        startDate: new Date("2026-12-05T00:00:00Z"),
      },
      {
        id: "sub-error",
        customerName: "Broken Row",
        planName: "Pro",
        billingCycle: "MONTHLY",
        price: new Prisma.Decimal("49.00"),
        startDate: new Date("2026-09-01T00:00:00Z"),
      },
    ];

    const createdInvoices = new Map<string, { id: string; invoiceNumber: string }>();
    let seq = 1001;

    const fakePrisma = {
      subscription: {
        findMany: vi.fn().mockResolvedValue(subs),
      },
      $transaction: vi.fn().mockImplementation(async (fn: (tx: unknown) => Promise<unknown>) => {
        const tx = {
          $queryRaw: vi.fn().mockImplementation((strings: TemplateStringsArray, ...vals: unknown[]) => {
            const sql = strings.join(" ");
            if (sql.includes("nextval")) {
              return Promise.resolve([{ nextval: BigInt(seq++) }]);
            }
            if (vals[0] === "sub-error") {
              throw new Error("Simulated transient lock error");
            }
            return Promise.resolve([{ id: vals[0] }]);
          }),
          invoice: {
            findFirst: vi.fn().mockImplementation((args: { where: { subscriptionId: string } }) => {
              return Promise.resolve(createdInvoices.get(args.where.subscriptionId) ?? null);
            }),
            create: vi.fn().mockImplementation((args: { data: { subscriptionId: string; invoiceNumber: string; amount: Prisma.Decimal } }) => {
              const record = {
                id: `inv-${args.data.subscriptionId}`,
                invoiceNumber: args.data.invoiceNumber,
                amount: args.data.amount,
              };
              createdInvoices.set(args.data.subscriptionId, record);
              return Promise.resolve(record);
            }),
          },
          invoiceTimelineEvent: {
            create: vi.fn().mockResolvedValue({ id: "ev-1" }),
          },
        };
        return fn(tx);
      }),
    } as unknown as PrismaClient;

    const firstRun = await bulkGenerateCurrentInvoices(admin, fakePrisma, "2026-11-28");
    expect(firstRun.summary).toEqual({ total: 3, generated: 1, skipped: 0, failed: 2 });
    expect(firstRun.results.find((r) => r.subscriptionId === "sub-active")?.outcome).toBe("generated");
    expect(firstRun.results.find((r) => r.subscriptionId === "sub-future")?.outcome).toBe("failed");
    expect(firstRun.results.find((r) => r.subscriptionId === "sub-error")?.outcome).toBe("failed");

    // Second run must skip sub-active (no duplicate created)
    const secondRun = await bulkGenerateCurrentInvoices(admin, fakePrisma, "2026-11-28");
    expect(secondRun.summary).toEqual({ total: 3, generated: 0, skipped: 1, failed: 2 });
    expect(secondRun.results.find((r) => r.subscriptionId === "sub-active")?.outcome).toBe("skipped");
  });

  it("exports issued and overdue receivables CSV with formula injection protection", async () => {
    const fakePrisma = {
      invoice: {
        findMany: vi.fn().mockResolvedValue([
          {
            id: "inv-1",
            invoiceNumber: "INV-001001",
            periodStart: new Date("2026-11-01T00:00:00Z"),
            periodEnd: new Date("2026-11-30T00:00:00Z"),
            amount: new Prisma.Decimal("250.00"),
            dueDate: new Date("2026-11-15T00:00:00Z"),
            status: "ISSUED",
            snapshotCustomerName: "=CMD|'/C calc'!A0",
            snapshotBillingEmail: "ap@evil.test",
            snapshotPlanName: "Pro",
            snapshotBillingCycle: "MONTHLY",
            subscription: {
              customerName: "Fallback",
              billingEmail: "fallback@test",
              planName: "Pro",
              billingCycle: "MONTHLY",
            },
          },
        ]),
      },
    } as unknown as PrismaClient;

    const { filename, csv } = await exportReceivablesCsv(admin, fakePrisma, "2026-11-28");
    expect(filename).toBe("receivables-2026-11-28.csv");
    expect(csv).toContain("'=CMD|'/C calc'!A0");
    expect(csv).toContain("250.00,2026-11-15,ISSUED,YES");
  });
});
