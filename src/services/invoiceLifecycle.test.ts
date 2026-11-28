import fs from "node:fs";
import path from "node:path";
import { Prisma, type InvoiceStatus, type PrismaClient } from "@prisma/client";
import { describe, expect, it, vi } from "vitest";
import { BadRequestError, ConflictError, ForbiddenError } from "@/lib/errors";
import {
  addInvoiceNote,
  createManualInvoice,
  issueCreditNote,
  issueInvoice,
  markInvoicePaid,
  updateInvoice,
  voidInvoice,
} from "./invoiceLifecycle";

const admin = { id: "00000000-0000-0000-0000-000000000001", role: "BILLING_ADMIN" as const };
const manager = { id: "00000000-0000-0000-0000-000000000002", role: "ACCOUNT_MANAGER" as const };

function makeTxPrisma(opts: {
  lockedInvoice?: { id: string; status: InvoiceStatus; amount?: Prisma.Decimal } | null;
  invoiceFindUnique?: unknown;
  creditNotes?: Array<{ amount: Prisma.Decimal }>;
  overlapping?: unknown;
  nextval?: bigint;
}) {
  const tx = {
    $queryRaw: vi.fn().mockImplementation((strings: TemplateStringsArray) => {
      const sql = strings.join(" ");
      if (sql.includes("nextval")) {
        return Promise.resolve([{ nextval: opts.nextval ?? BigInt(1001) }]);
      }
      if (sql.includes('FROM "invoices"')) {
        return Promise.resolve(opts.lockedInvoice ? [opts.lockedInvoice] : []);
      }
      return Promise.resolve([{ id: "sub-1" }]);
    }),
    invoice: {
      findFirst: vi.fn().mockResolvedValue(opts.overlapping ?? null),
      findUnique: vi.fn().mockResolvedValue(opts.invoiceFindUnique ?? null),
      create: vi.fn().mockImplementation((args: { data: Record<string, unknown> }) =>
        Promise.resolve({
          id: "inv-1",
          invoiceNumber: args.data.invoiceNumber,
          status: "DRAFT",
          amount: args.data.amount,
          periodStart: args.data.periodStart,
          periodEnd: args.data.periodEnd,
          dueDate: args.data.dueDate,
        }),
      ),
      update: vi.fn().mockImplementation((args: { data: Record<string, unknown> }) =>
        Promise.resolve({
          id: "inv-1",
          periodStart: new Date("2026-11-01T00:00:00Z"),
          periodEnd: new Date("2026-11-30T00:00:00Z"),
          amount: new Prisma.Decimal("100.00"),
          dueDate: new Date("2026-11-20T00:00:00Z"),
          status: args.data.status ?? "ISSUED",
          ...args.data,
        }),
      ),
    },
    creditNote: {
      findMany: vi.fn().mockResolvedValue(opts.creditNotes ?? []),
      create: vi.fn().mockImplementation((args: { data: Record<string, unknown> }) =>
        Promise.resolve({
          id: "cn-1",
          amount: args.data.amount,
          reason: args.data.reason,
          createdAt: new Date("2026-11-28T10:00:00Z"),
        }),
      ),
    },
    invoiceTimelineEvent: {
      create: vi.fn().mockImplementation((args: { data: { note?: string } }) =>
        Promise.resolve({
          id: "ev-1",
          note: args.data.note ?? null,
          createdAt: new Date("2026-11-28T10:00:00Z"),
        }),
      ),
    },
  };

  const prisma = {
    $transaction: vi.fn().mockImplementation((fn: (client: typeof tx) => Promise<unknown>) => fn(tx)),
    subscription: {
      findUnique: vi.fn(),
    },
    invoice: {
      findUnique: vi.fn(),
    },
    invoiceTimelineEvent: tx.invoiceTimelineEvent,
  };

  return { prisma, tx };
}

describe("invoice lifecycle rules", () => {
  it("rejects manual invoice on an archived subscription", async () => {
    const { prisma } = makeTxPrisma({});
    prisma.subscription.findUnique.mockResolvedValue({
      id: "sub-1",
      ownerId: manager.id,
      archivedAt: new Date("2026-11-01T00:00:00Z"),
      collaborators: [],
    });

    await expect(
      createManualInvoice(
        manager,
        {
          subscriptionId: "sub-1",
          periodStart: "2026-11-01",
          periodEnd: "2026-11-30",
          amount: "500.00",
          dueDate: "2026-11-15",
        },
        prisma as unknown as PrismaClient,
      ),
    ).rejects.toThrow(ConflictError);
  });

  it("blocks manager from issuing, paying, voiding, or issuing credit notes (403)", async () => {
    const { prisma } = makeTxPrisma({});
    await expect(issueInvoice(manager, "inv-1", prisma as unknown as PrismaClient)).rejects.toThrow(
      ForbiddenError,
    );
    await expect(
      markInvoicePaid(manager, "inv-1", prisma as unknown as PrismaClient),
    ).rejects.toThrow(ForbiddenError);
    await expect(
      voidInvoice(manager, "inv-1", "Duplicate", prisma as unknown as PrismaClient),
    ).rejects.toThrow(ForbiddenError);
    await expect(
      issueCreditNote(
        manager,
        "inv-1",
        { amount: "50.00", reason: "Refund" },
        prisma as unknown as PrismaClient,
      ),
    ).rejects.toThrow(ForbiddenError);
  });

  it("enforces all legal transitions and rejects every illegal transition", async () => {
    // Legal: DRAFT -> ISSUED (snapshots subscription fields + timeline)
    const draftToIssue = makeTxPrisma({
      lockedInvoice: { id: "inv-1", status: "DRAFT" },
      invoiceFindUnique: {
        id: "inv-1",
        subscription: {
          customerName: "Acme Corp",
          billingEmail: "ap@acme.test",
          planName: "Enterprise",
          billingCycle: "MONTHLY",
        },
      },
    });
    const issued = await issueInvoice(
      admin,
      "inv-1",
      draftToIssue.prisma as unknown as PrismaClient,
    );
    expect(issued.status).toBe("ISSUED");
    expect(draftToIssue.tx.invoice.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          status: "ISSUED",
          snapshotCustomerName: "Acme Corp",
          snapshotBillingEmail: "ap@acme.test",
          snapshotPlanName: "Enterprise",
        }),
      }),
    );
    expect(draftToIssue.tx.invoiceTimelineEvent.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          eventType: "STATUS_CHANGED",
          oldStatus: "DRAFT",
          newStatus: "ISSUED",
        }),
      }),
    );

    // Legal: ISSUED -> PAID
    const issueToPaid = makeTxPrisma({ lockedInvoice: { id: "inv-1", status: "ISSUED" } });
    const paid = await markInvoicePaid(
      admin,
      "inv-1",
      issueToPaid.prisma as unknown as PrismaClient,
    );
    expect(paid.status).toBe("PAID");

    // Legal: DRAFT -> VOID & ISSUED -> VOID
    for (const startStatus of ["DRAFT", "ISSUED"] as const) {
      const toVoid = makeTxPrisma({ lockedInvoice: { id: "inv-1", status: startStatus } });
      const voided = await voidInvoice(
        admin,
        "inv-1",
        "Customer cancelled",
        toVoid.prisma as unknown as PrismaClient,
      );
      expect(voided.status).toBe("VOID");
    }

    // Illegal: DRAFT -> PAID
    const draftToPaid = makeTxPrisma({ lockedInvoice: { id: "inv-1", status: "DRAFT" } });
    await expect(
      markInvoicePaid(admin, "inv-1", draftToPaid.prisma as unknown as PrismaClient),
    ).rejects.toThrow(ConflictError);

    // Illegal: ISSUED -> ISSUED
    const issueAgain = makeTxPrisma({ lockedInvoice: { id: "inv-1", status: "ISSUED" } });
    await expect(
      issueInvoice(admin, "inv-1", issueAgain.prisma as unknown as PrismaClient),
    ).rejects.toThrow(ConflictError);

    // Illegal: PAID -> ISSUED, PAID -> PAID, PAID -> VOID
    const paidLocked = makeTxPrisma({ lockedInvoice: { id: "inv-1", status: "PAID" } });
    await expect(
      issueInvoice(admin, "inv-1", paidLocked.prisma as unknown as PrismaClient),
    ).rejects.toThrow(ConflictError);
    await expect(
      markInvoicePaid(admin, "inv-1", paidLocked.prisma as unknown as PrismaClient),
    ).rejects.toThrow(ConflictError);
    await expect(
      voidInvoice(admin, "inv-1", "Error", paidLocked.prisma as unknown as PrismaClient),
    ).rejects.toThrow(ConflictError);

    // Illegal: VOID -> ISSUED, VOID -> PAID, VOID -> VOID
    const voidLocked = makeTxPrisma({ lockedInvoice: { id: "inv-1", status: "VOID" } });
    await expect(
      issueInvoice(admin, "inv-1", voidLocked.prisma as unknown as PrismaClient),
    ).rejects.toThrow(ConflictError);
    await expect(
      markInvoicePaid(admin, "inv-1", voidLocked.prisma as unknown as PrismaClient),
    ).rejects.toThrow(ConflictError);
    await expect(
      voidInvoice(admin, "inv-1", "Again", voidLocked.prisma as unknown as PrismaClient),
    ).rejects.toThrow(ConflictError);

    // Void without reason rejected
    await expect(
      voidInvoice(admin, "inv-1", "   ", voidLocked.prisma as unknown as PrismaClient),
    ).rejects.toThrow(BadRequestError);
  });

  it("blocks edits to Paid/Void invoices and locks period/amount on Issued while clearing dismissal on dueDate change", async () => {
    const paidCase = makeTxPrisma({});
    paidCase.prisma.invoice.findUnique.mockResolvedValue({
      id: "inv-1",
      status: "PAID",
      subscription: { ownerId: manager.id, collaborators: [] },
    });
    await expect(
      updateInvoice(admin, "inv-1", { dueDate: "2026-12-10" }, paidCase.prisma as unknown as PrismaClient),
    ).rejects.toThrow(ConflictError);

    const voidCase = makeTxPrisma({});
    voidCase.prisma.invoice.findUnique.mockResolvedValue({
      id: "inv-1",
      status: "VOID",
      subscription: { ownerId: manager.id, collaborators: [] },
    });
    await expect(
      updateInvoice(admin, "inv-1", { dueDate: "2026-12-10" }, voidCase.prisma as unknown as PrismaClient),
    ).rejects.toThrow(ConflictError);

    const issuedCase = makeTxPrisma({ lockedInvoice: { id: "inv-1", status: "ISSUED" } });
    issuedCase.prisma.invoice.findUnique.mockResolvedValue({
      id: "inv-1",
      subscriptionId: "sub-1",
      status: "ISSUED",
      periodStart: new Date("2026-11-01T00:00:00Z"),
      periodEnd: new Date("2026-11-30T00:00:00Z"),
      amount: new Prisma.Decimal("100.00"),
      dueDate: new Date("2026-11-15T00:00:00Z"),
      subscription: { ownerId: manager.id, collaborators: [] },
    });
    await expect(
      updateInvoice(
        manager,
        "inv-1",
        { amount: "200.00" },
        issuedCase.prisma as unknown as PrismaClient,
      ),
    ).rejects.toThrow(ConflictError);

    await updateInvoice(
      manager,
      "inv-1",
      { dueDate: "2026-12-15" },
      issuedCase.prisma as unknown as PrismaClient,
    );
    expect(issuedCase.tx.invoice.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          alertDismissedAt: null,
          alertDismissedById: null,
        }),
      }),
    );
  });

  it("enforces credit notes only on PAID invoices and caps total at invoice amount", async () => {
    const issuedCase = makeTxPrisma({
      lockedInvoice: { id: "inv-1", status: "ISSUED", amount: new Prisma.Decimal("500.00") },
    });
    await expect(
      issueCreditNote(
        admin,
        "inv-1",
        { amount: "100.00", reason: "Adjustment" },
        issuedCase.prisma as unknown as PrismaClient,
      ),
    ).rejects.toThrow(ConflictError);

    const overCap = makeTxPrisma({
      lockedInvoice: { id: "inv-1", status: "PAID", amount: new Prisma.Decimal("500.00") },
      creditNotes: [{ amount: new Prisma.Decimal("350.00") }],
    });
    await expect(
      issueCreditNote(
        admin,
        "inv-1",
        { amount: "150.01", reason: "Too much" },
        overCap.prisma as unknown as PrismaClient,
      ),
    ).rejects.toThrow(ConflictError);

    const validCap = makeTxPrisma({
      lockedInvoice: { id: "inv-1", status: "PAID", amount: new Prisma.Decimal("500.00") },
      creditNotes: [{ amount: new Prisma.Decimal("350.00") }],
    });
    const cn = await issueCreditNote(
      admin,
      "inv-1",
      { amount: "150.00", reason: "Exact remainder" },
      validCap.prisma as unknown as PrismaClient,
    );
    expect(cn.amount).toBe("150.00");
    expect(validCap.tx.invoiceTimelineEvent.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          eventType: "CREDIT_NOTE_ISSUED",
          creditNoteReason: "Exact remainder",
        }),
      }),
    );
  });

  it("allows notes from authorized viewers and blocks outsiders", async () => {
    const { prisma } = makeTxPrisma({});
    prisma.invoice.findUnique.mockResolvedValue({
      id: "inv-1",
      subscription: { ownerId: manager.id, collaborators: [] },
    });
    const added = await addInvoiceNote(
      manager,
      "inv-1",
      "Customer confirmed wire transfer",
      prisma as unknown as PrismaClient,
    );
    expect(added.note).toBe("Customer confirmed wire transfer");

    await expect(
      addInvoiceNote(
        { id: "outsider", role: "ACCOUNT_MANAGER" },
        "inv-1",
        "Sneaky note",
        prisma as unknown as PrismaClient,
      ),
    ).rejects.toThrow(ForbiddenError);
  });

  it("verifies SQL migration enforces Paid/Void/post-Draft immutability and append-only timeline triggers", () => {
    const sqlPath = path.resolve(
      process.cwd(),
      "prisma/migrations/0001_init/migration.sql",
    );
    const sql = fs.readFileSync(sqlPath, "utf8");
    expect(sql).toContain("CREATE TRIGGER \"invoices_immutability_trigger\"");
    expect(sql).toContain("Paid invoices are immutable");
    expect(sql).toContain("subscription_id cannot be changed after invoice leaves DRAFT");
    expect(sql).toContain("CREATE TRIGGER \"invoice_timeline_events_append_only_trigger\"");
    expect(sql).toContain("BEFORE UPDATE OR DELETE ON \"invoice_timeline_events\"");
  });
});
