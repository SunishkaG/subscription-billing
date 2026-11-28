import { Prisma, type InvoiceStatus, type PrismaClient } from "@prisma/client";
import { db } from "@/lib/db";
import { formatMoney, toDecimal } from "@/lib/decimal";
import {
  formatDateOnly,
  getLast8WeekMondaysIst,
  getMonthBoundsIst,
  getTodayIstDateString,
} from "@/lib/timezone";
import { isBillingAdmin, type AuthActor } from "./permissions";

export interface DashboardData {
  todayIst: string;
  monthStartIst: string;
  headlines: {
    issuedThisMonthCount: number;
    revenueCollectedThisMonth: string;
    creditNotesThisMonth: string;
    receivablesTotal: string;
    overdueCount: number;
  };
  byStatus: Array<{
    status: InvoiceStatus;
    count: number;
    total: string;
  }>;
  byPlan: Array<{
    planName: string;
    count: number;
    total: string;
  }>;
  weeklyRevenue: Array<{
    weekStart: string;
    label: string;
    revenue: string;
    revenueNumber: number;
  }>;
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

export async function getDashboardData(
  actor: AuthActor,
  prisma: PrismaClient = db,
  todayIst: string = getTodayIstDateString(),
): Promise<DashboardData> {
  const { monthStart, nextMonthStart } = getMonthBoundsIst(todayIst);
  const weekMondays = getLast8WeekMondaysIst(todayIst);
  const firstWeekMonday = weekMondays[0] ?? todayIst;
  const scope = scopeClause(actor);

  const [headlineRows, creditRows, statusRows, planRows, weeklyRows] = await Promise.all([
    prisma.$queryRaw<
      Array<{
        issued_this_month_count: bigint;
        revenue_this_month: Prisma.Decimal;
        receivables_total: Prisma.Decimal;
        overdue_count: bigint;
      }>
    >(Prisma.sql`
      SELECT
        COUNT(*) FILTER (
          WHERE i.status IN ('ISSUED'::"InvoiceStatus", 'PAID'::"InvoiceStatus")
            AND i.issued_at IS NOT NULL
            AND (i.issued_at AT TIME ZONE 'Asia/Kolkata')::date >= ${monthStart}::date
            AND (i.issued_at AT TIME ZONE 'Asia/Kolkata')::date < ${nextMonthStart}::date
        ) AS issued_this_month_count,
        COALESCE(SUM(i.amount) FILTER (
          WHERE i.status = 'PAID'::"InvoiceStatus"
            AND i.paid_at IS NOT NULL
            AND (i.paid_at AT TIME ZONE 'Asia/Kolkata')::date >= ${monthStart}::date
            AND (i.paid_at AT TIME ZONE 'Asia/Kolkata')::date < ${nextMonthStart}::date
        ), 0) AS revenue_this_month,
        COALESCE(SUM(i.amount) FILTER (
          WHERE i.status = 'ISSUED'::"InvoiceStatus"
        ), 0) AS receivables_total,
        COUNT(*) FILTER (
          WHERE i.status = 'ISSUED'::"InvoiceStatus"
            AND i.due_date < ${todayIst}::date
        ) AS overdue_count
      FROM invoices i
      INNER JOIN subscriptions s ON s.id = i.subscription_id
      WHERE ${scope}
    `),

    prisma.$queryRaw<Array<{ credit_notes_this_month: Prisma.Decimal }>>(Prisma.sql`
      SELECT
        COALESCE(SUM(cn.amount), 0) AS credit_notes_this_month
      FROM credit_notes cn
      INNER JOIN invoices i ON i.id = cn.invoice_id
      INNER JOIN subscriptions s ON s.id = i.subscription_id
      WHERE (cn.created_at AT TIME ZONE 'Asia/Kolkata')::date >= ${monthStart}::date
        AND (cn.created_at AT TIME ZONE 'Asia/Kolkata')::date < ${nextMonthStart}::date
        AND ${scope}
    `),

    prisma.$queryRaw<Array<{ status: InvoiceStatus; cnt: bigint; total: Prisma.Decimal }>>(Prisma.sql`
      SELECT
        i.status,
        COUNT(*) AS cnt,
        COALESCE(SUM(i.amount), 0) AS total
      FROM invoices i
      INNER JOIN subscriptions s ON s.id = i.subscription_id
      WHERE ${scope}
      GROUP BY i.status
    `),

    prisma.$queryRaw<Array<{ plan_name: string; cnt: bigint; total: Prisma.Decimal }>>(Prisma.sql`
      SELECT
        COALESCE(i.snapshot_plan_name, s.plan_name) AS plan_name,
        COUNT(*) AS cnt,
        COALESCE(SUM(i.amount), 0) AS total
      FROM invoices i
      INNER JOIN subscriptions s ON s.id = i.subscription_id
      WHERE i.status <> 'VOID'::"InvoiceStatus"
        AND ${scope}
      GROUP BY 1
      ORDER BY total DESC, plan_name ASC
    `),

    prisma.$queryRaw<Array<{ week_start: Date; revenue: Prisma.Decimal }>>(Prisma.sql`
      SELECT
        DATE_TRUNC('week', i.paid_at AT TIME ZONE 'Asia/Kolkata')::date AS week_start,
        COALESCE(SUM(i.amount), 0) AS revenue
      FROM invoices i
      INNER JOIN subscriptions s ON s.id = i.subscription_id
      WHERE i.status = 'PAID'::"InvoiceStatus"
        AND i.paid_at IS NOT NULL
        AND (i.paid_at AT TIME ZONE 'Asia/Kolkata')::date >= ${firstWeekMonday}::date
        AND ${scope}
      GROUP BY 1
      ORDER BY 1 ASC
    `),
  ]);

  const h = headlineRows[0];
  const statusMap = new Map(statusRows.map((r) => [r.status, r]));
  const allStatuses: InvoiceStatus[] = ["DRAFT", "ISSUED", "PAID", "VOID"];

  const weeklyMap = new Map(
    weeklyRows.map((r) => [formatDateOnly(r.week_start), toDecimal(r.revenue)]),
  );

  return {
    todayIst,
    monthStartIst: monthStart,
    headlines: {
      issuedThisMonthCount: Number(h?.issued_this_month_count ?? 0),
      revenueCollectedThisMonth: formatMoney(h?.revenue_this_month ?? "0"),
      creditNotesThisMonth: formatMoney(creditRows[0]?.credit_notes_this_month ?? "0"),
      receivablesTotal: formatMoney(h?.receivables_total ?? "0"),
      overdueCount: Number(h?.overdue_count ?? 0),
    },
    byStatus: allStatuses.map((status) => {
      const row = statusMap.get(status);
      return {
        status,
        count: Number(row?.cnt ?? 0),
        total: formatMoney(row?.total ?? "0"),
      };
    }),
    byPlan: planRows.map((r) => ({
      planName: r.plan_name,
      count: Number(r.cnt),
      total: formatMoney(r.total),
    })),
    weeklyRevenue: weekMondays.map((weekStart) => {
      const rev = weeklyMap.get(weekStart) ?? new Prisma.Decimal(0);
      return {
        weekStart,
        label: weekStart.slice(5),
        revenue: formatMoney(rev),
        revenueNumber: Number(rev.toFixed(2)),
      };
    }),
  };
}
