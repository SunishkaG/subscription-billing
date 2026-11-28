import type { PrismaClient } from "@prisma/client";
import { serializeCsv } from "@/lib/csv";
import { db } from "@/lib/db";
import { formatMoney, toDecimal } from "@/lib/decimal";
import { formatDateOnly, getTodayIstDateString, parseDateOnly } from "@/lib/timezone";
import { getCurrentBillingPeriod } from "./billingPeriods";
import {
  computeIsOverdue,
  generateNextInvoiceNumber,
  isPgConstraintError,
} from "./invoiceLifecycle";
import {
  assertAllowed,
  canBulkGenerateInvoices,
  canExportReceivablesCsv,
  type AuthActor,
} from "./permissions";

export type BulkItemOutcome = "generated" | "skipped" | "failed";

export interface BulkGenerationItemReport {
  subscriptionId: string;
  customerName: string;
  planName: string;
  outcome: BulkItemOutcome;
  reason: string;
  invoiceId?: string;
  invoiceNumber?: string;
  periodStart?: string;
  periodEnd?: string;
  dueDate?: string;
  amount?: string;
}

export interface BulkGenerationReport {
  runDateIst: string;
  summary: {
    total: number;
    generated: number;
    skipped: number;
    failed: number;
  };
  results: BulkGenerationItemReport[];
}

export async function bulkGenerateCurrentInvoices(
  actor: AuthActor,
  prisma: PrismaClient = db,
  todayIst: string = getTodayIstDateString(),
): Promise<BulkGenerationReport> {
  assertAllowed(
    canBulkGenerateInvoices(actor),
    "Only billing admins can run bulk invoice generation",
  );

  const activeSubscriptions = await prisma.subscription.findMany({
    where: { archivedAt: null },
    orderBy: [{ customerName: "asc" }, { id: "asc" }],
  });

  const results: BulkGenerationItemReport[] = [];

  for (const sub of activeSubscriptions) {
    const startIso = formatDateOnly(sub.startDate);
    const period = getCurrentBillingPeriod(startIso, sub.billingCycle, todayIst);
    if (!period.ok) {
      results.push({
        subscriptionId: sub.id,
        customerName: sub.customerName,
        planName: sub.planName,
        outcome: "failed",
        reason: period.reason,
      });
      continue;
    }

    const periodStartDate = parseDateOnly(period.periodStart);
    const periodEndDate = parseDateOnly(period.periodEnd);
    const dueDateVal = parseDateOnly(period.dueDate);

    try {
      const itemResult = await prisma.$transaction(async (tx) => {
        await tx.$queryRaw`SELECT id FROM "subscriptions" WHERE id = ${sub.id}::uuid FOR UPDATE`;

        const existing = await tx.invoice.findFirst({
          where: {
            subscriptionId: sub.id,
            status: { not: "VOID" },
            periodStart: { lte: periodEndDate },
            periodEnd: { gte: periodStartDate },
          },
          select: { id: true, invoiceNumber: true },
        });

        if (existing) {
          return {
            subscriptionId: sub.id,
            customerName: sub.customerName,
            planName: sub.planName,
            outcome: "skipped" as const,
            reason: `Existing invoice ${existing.invoiceNumber} covers this period`,
            invoiceId: existing.id,
            invoiceNumber: existing.invoiceNumber,
            periodStart: period.periodStart,
            periodEnd: period.periodEnd,
          };
        }

        const invoiceNumber = await generateNextInvoiceNumber(tx);
        const created = await tx.invoice.create({
          data: {
            invoiceNumber,
            subscriptionId: sub.id,
            periodStart: periodStartDate,
            periodEnd: periodEndDate,
            amount: toDecimal(sub.price),
            dueDate: dueDateVal,
            status: "DRAFT",
            createdById: actor.id,
          },
        });

        await tx.invoiceTimelineEvent.create({
          data: {
            invoiceId: created.id,
            eventType: "CREATED",
            newStatus: "DRAFT",
            actorId: actor.id,
            note: `Bulk generated for period ${period.periodStart} to ${period.periodEnd}`,
          },
        });

        return {
          subscriptionId: sub.id,
          customerName: sub.customerName,
          planName: sub.planName,
          outcome: "generated" as const,
          reason: "Draft invoice generated",
          invoiceId: created.id,
          invoiceNumber: created.invoiceNumber,
          periodStart: period.periodStart,
          periodEnd: period.periodEnd,
          dueDate: period.dueDate,
          amount: formatMoney(created.amount),
        };
      });

      results.push(itemResult);
    } catch (error) {
      if (isPgConstraintError(error, "23P01") || isPgConstraintError(error, "23505")) {
        results.push({
          subscriptionId: sub.id,
          customerName: sub.customerName,
          planName: sub.planName,
          outcome: "skipped",
          reason: "Concurrent run already created an invoice for this period",
          periodStart: period.periodStart,
          periodEnd: period.periodEnd,
        });
      } else {
        results.push({
          subscriptionId: sub.id,
          customerName: sub.customerName,
          planName: sub.planName,
          outcome: "failed",
          reason: error instanceof Error ? error.message : "Unexpected generation error",
        });
      }
    }
  }

  const generated = results.filter((r) => r.outcome === "generated").length;
  const skipped = results.filter((r) => r.outcome === "skipped").length;
  const failed = results.filter((r) => r.outcome === "failed").length;

  return {
    runDateIst: todayIst,
    summary: {
      total: results.length,
      generated,
      skipped,
      failed,
    },
    results,
  };
}

export async function exportReceivablesCsv(
  actor: AuthActor,
  prisma: PrismaClient = db,
  todayIst: string = getTodayIstDateString(),
): Promise<{ filename: string; csv: string }> {
  assertAllowed(
    canExportReceivablesCsv(actor),
    "Only billing admins can export receivables CSV",
  );

  const issuedInvoices = await prisma.invoice.findMany({
    where: { status: "ISSUED" },
    include: {
      subscription: {
        select: {
          customerName: true,
          billingEmail: true,
          planName: true,
          billingCycle: true,
        },
      },
    },
    orderBy: [{ dueDate: "asc" }, { id: "asc" }],
  });

  const headers = [
    "Invoice Number",
    "Customer Name",
    "Billing Email",
    "Plan Name",
    "Billing Cycle",
    "Period Start",
    "Period End",
    "Amount",
    "Due Date",
    "Status",
    "Overdue",
  ];

  const rows = issuedInvoices.map((inv) => {
    const dueDateIso = formatDateOnly(inv.dueDate);
    const overdue = computeIsOverdue(inv.status, dueDateIso, todayIst);
    return [
      inv.invoiceNumber,
      inv.snapshotCustomerName ?? inv.subscription.customerName,
      inv.snapshotBillingEmail ?? inv.subscription.billingEmail,
      inv.snapshotPlanName ?? inv.subscription.planName,
      inv.snapshotBillingCycle ?? inv.subscription.billingCycle,
      formatDateOnly(inv.periodStart),
      formatDateOnly(inv.periodEnd),
      formatMoney(inv.amount),
      dueDateIso,
      inv.status,
      overdue ? "YES" : "NO",
    ];
  });

  return {
    filename: `receivables-${todayIst}.csv`,
    csv: serializeCsv(headers, rows),
  };
}
