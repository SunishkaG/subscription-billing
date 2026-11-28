import { Prisma, type PrismaClient } from "@prisma/client";
import { describe, expect, it, vi } from "vitest";
import { ConflictError, ForbiddenError } from "@/lib/errors";
import { dismissOverdueAlert, listOverdueAlerts } from "./alerts";
import { updateInvoice } from "./invoiceLifecycle";

const admin = { id: "00000000-0000-0000-0000-000000000001", role: "BILLING_ADMIN" as const };
const manager = { id: "00000000-0000-0000-0000-000000000002", role: "ACCOUNT_MANAGER" as const };

describe("overdue alerts dismiss and due-date reset", () => {
  it("forbids account manager from dismissing alerts (403)", async () => {
    const fakePrisma = {} as PrismaClient;
    await expect(
      dismissOverdueAlert(manager, "inv-1", fakePrisma, "2026-11-28"),
    ).rejects.toThrow(ForbiddenError);
  });

  it("rejects dismissing a non-overdue or non-issued invoice", async () => {
    const fakePrisma = {
      invoice: {
        findUnique: vi.fn().mockResolvedValue({
          id: "inv-1",
          status: "ISSUED",
          dueDate: new Date("2026-12-05T00:00:00Z"),
          alertDismissedAt: null,
        }),
      },
    } as unknown as PrismaClient;

    await expect(
      dismissOverdueAlert(admin, "inv-1", fakePrisma, "2026-11-28"),
    ).rejects.toThrow(ConflictError);
  });

  it("dismisses an overdue alert, clears dismissal when dueDate changes, and returns once new dueDate passes", async () => {
    const state = {
      id: "inv-1",
      invoiceNumber: "INV-001001",
      subscriptionId: "sub-1",
      status: "ISSUED" as const,
      periodStart: new Date("2026-11-01T00:00:00Z"),
      periodEnd: new Date("2026-11-30T00:00:00Z"),
      amount: new Prisma.Decimal("150.00"),
      dueDate: new Date("2026-11-20T00:00:00Z"),
      alertDismissedAt: null as Date | null,
      alertDismissedById: null as string | null,
      subscription: { ownerId: manager.id, collaborators: [] },
    };

    const tx = {
      $queryRaw: vi.fn().mockResolvedValue([{ id: state.id, status: state.status }]),
      invoice: {
        update: vi.fn().mockImplementation((args: { data: Record<string, unknown> }) => {
          if (args.data.dueDate instanceof Date) state.dueDate = args.data.dueDate;
          if ("alertDismissedAt" in args.data) {
            state.alertDismissedAt = args.data.alertDismissedAt as Date | null;
          }
          if ("alertDismissedById" in args.data) {
            state.alertDismissedById = args.data.alertDismissedById as string | null;
          }
          return Promise.resolve(state);
        }),
      },
      invoiceTimelineEvent: {
        create: vi.fn().mockResolvedValue({ id: "ev-1" }),
      },
    };

    const fakePrisma = {
      invoice: {
        findUnique: vi.fn().mockImplementation(() => Promise.resolve({ ...state })),
        update: tx.invoice.update,
      },
      $transaction: vi.fn().mockImplementation((fn: (c: typeof tx) => Promise<unknown>) => fn(tx)),
      $queryRaw: vi.fn().mockImplementation((sqlObj: { values?: unknown[] }) => {
        // Simulate WHERE status = ISSUED AND due_date < todayIst AND alert_dismissed_at IS NULL
        const todayIso = String(sqlObj.values?.[0] ?? "");
        const dueIso = state.dueDate.toISOString().slice(0, 10);
        const matches =
          state.status === "ISSUED" && dueIso < todayIso && state.alertDismissedAt === null;
        if (!matches) return Promise.resolve([]);
        return Promise.resolve([
          {
            invoice_id: state.id,
            invoice_number: state.invoiceNumber,
            subscription_id: state.subscriptionId,
            customer_name: "Acme",
            billing_email: "ap@acme.test",
            plan_name: "Pro",
            owner_name: "Mgr",
            amount: state.amount,
            due_date: state.dueDate,
            days_overdue: 5,
          },
        ]);
      }),
    } as unknown as PrismaClient;

    // 1. Initially overdue on 2026-11-28
    expect(await listOverdueAlerts(admin, fakePrisma, "2026-11-28")).toHaveLength(1);

    // 2. Admin dismisses -> alert disappears
    await dismissOverdueAlert(admin, "inv-1", fakePrisma, "2026-11-28");
    expect(state.alertDismissedAt).not.toBeNull();
    expect(await listOverdueAlerts(admin, fakePrisma, "2026-11-28")).toHaveLength(0);

    // 3. Due date pushed to 2026-12-05 -> dismissal is cleared, not overdue yet on 2026-11-28
    await updateInvoice(manager, "inv-1", { dueDate: "2026-12-05" }, fakePrisma);
    expect(state.alertDismissedAt).toBeNull();
    expect(await listOverdueAlerts(admin, fakePrisma, "2026-11-28")).toHaveLength(0);

    // 4. Once 2026-12-06 arrives and invoice is still ISSUED -> alert returns
    expect(await listOverdueAlerts(admin, fakePrisma, "2026-12-06")).toHaveLength(1);
  });
});
