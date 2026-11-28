import { Prisma, type PrismaClient } from "@prisma/client";
import { db } from "@/lib/db";
import { formatMoney } from "@/lib/decimal";
import { ConflictError, NotFoundError } from "@/lib/errors";
import { formatDateOnly, getTodayIstDateString } from "@/lib/timezone";
import { assertAllowed, canDismissAlert, isBillingAdmin, type AuthActor } from "./permissions";

export interface OverdueAlertItem {
  invoiceId: string;
  invoiceNumber: string;
  subscriptionId: string;
  customerName: string;
  billingEmail: string;
  planName: string;
  ownerName: string;
  amount: string;
  dueDate: string;
  daysOverdue: number;
}

interface RawAlertRow {
  invoice_id: string;
  invoice_number: string;
  subscription_id: string;
  customer_name: string;
  billing_email: string;
  plan_name: string;
  owner_name: string;
  amount: Prisma.Decimal;
  due_date: Date;
  days_overdue: number;
}

function scopeClause(actor: AuthActor): Prisma.Sql {
  if (isBillingAdmin(actor)) {
    return Prisma.sql`TRUE`;
  }
  return Prisma.sql`(
    s.owner_id = ${actor.id}::uuid
    OR EXISTS (
      SELECT 1 FROM subscription_collaborators sc
      WHERE sc.subscription_id = s.id AND sc.user_id = ${actor.id}::uuid
    )
  )`;
}

export async function getOverdueAlertCount(
  actor: AuthActor,
  prisma: PrismaClient = db,
  todayIst: string = getTodayIstDateString(),
): Promise<number> {
  const rows = await prisma.$queryRaw<Array<{ cnt: bigint }>>(Prisma.sql`
    SELECT COUNT(*) AS cnt
    FROM invoices i
    INNER JOIN subscriptions s ON s.id = i.subscription_id
    WHERE i.status = 'ISSUED'::"InvoiceStatus"
      AND i.due_date < ${todayIst}::date
      AND i.alert_dismissed_at IS NULL
      AND ${scopeClause(actor)}
  `);
  return Number(rows[0]?.cnt ?? 0);
}

export async function listOverdueAlerts(
  actor: AuthActor,
  prisma: PrismaClient = db,
  todayIst: string = getTodayIstDateString(),
): Promise<OverdueAlertItem[]> {
  const rows = await prisma.$queryRaw<RawAlertRow[]>(Prisma.sql`
    SELECT
      i.id AS invoice_id,
      i.invoice_number,
      i.subscription_id,
      COALESCE(i.snapshot_customer_name, s.customer_name) AS customer_name,
      COALESCE(i.snapshot_billing_email, s.billing_email) AS billing_email,
      COALESCE(i.snapshot_plan_name, s.plan_name) AS plan_name,
      u.name AS owner_name,
      i.amount,
      i.due_date,
      (${todayIst}::date - i.due_date)::int AS days_overdue
    FROM invoices i
    INNER JOIN subscriptions s ON s.id = i.subscription_id
    INNER JOIN users u ON u.id = s.owner_id
    WHERE i.status = 'ISSUED'::"InvoiceStatus"
      AND i.due_date < ${todayIst}::date
      AND i.alert_dismissed_at IS NULL
      AND ${scopeClause(actor)}
    ORDER BY i.due_date ASC, i.id ASC
  `);

  return rows.map((row) => ({
    invoiceId: row.invoice_id,
    invoiceNumber: row.invoice_number,
    subscriptionId: row.subscription_id,
    customerName: row.customer_name,
    billingEmail: row.billing_email,
    planName: row.plan_name,
    ownerName: row.owner_name,
    amount: formatMoney(row.amount),
    dueDate: formatDateOnly(row.due_date),
    daysOverdue: Number(row.days_overdue),
  }));
}

export async function dismissOverdueAlert(
  actor: AuthActor,
  invoiceId: string,
  prisma: PrismaClient = db,
  todayIst: string = getTodayIstDateString(),
) {
  assertAllowed(canDismissAlert(actor), "Only billing admins can dismiss overdue alerts");

  const invoice = await prisma.invoice.findUnique({
    where: { id: invoiceId },
    select: { id: true, status: true, dueDate: true, alertDismissedAt: true },
  });
  if (!invoice) {
    throw new NotFoundError("Invoice not found");
  }

  const dueIso = formatDateOnly(invoice.dueDate);
  if (invoice.status !== "ISSUED" || !(dueIso < todayIst)) {
    throw new ConflictError("Only active overdue Issued invoices can have alerts dismissed");
  }
  if (invoice.alertDismissedAt) {
    return { invoiceId, dismissedAt: invoice.alertDismissedAt.toISOString() };
  }

  const updated = await prisma.invoice.update({
    where: { id: invoiceId },
    data: {
      alertDismissedAt: new Date(),
      alertDismissedById: actor.id,
    },
    select: { id: true, alertDismissedAt: true },
  });

  return {
    invoiceId: updated.id,
    dismissedAt: updated.alertDismissedAt?.toISOString() ?? null,
  };
}
