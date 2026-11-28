import { Prisma, type BillingCycle, type InvoiceStatus, type PrismaClient } from "@prisma/client";
import { z } from "zod";
import { db } from "@/lib/db";
import { formatMoney } from "@/lib/decimal";
import { formatDateOnly, getTodayIstDateString } from "@/lib/timezone";
import { computeIsOverdue } from "./invoiceLifecycle";
import { isBillingAdmin, type AuthActor } from "./permissions";

export type InvoiceSortBy = "dueDate" | "amount" | "status";
export type SortDir = "asc" | "desc";

export interface InvoiceListQuery {
  q?: string;
  status?: InvoiceStatus;
  overdue?: "true" | "false";
  ownerId?: string;
  sortBy?: InvoiceSortBy;
  sortDir?: SortDir;
  page?: number;
  pageSize?: number;
}

export interface InvoiceListItem {
  id: string;
  invoiceNumber: string;
  subscriptionId: string;
  customerName: string;
  billingEmail: string;
  planName: string;
  billingCycle: BillingCycle;
  ownerId: string;
  ownerName: string;
  periodStart: string;
  periodEnd: string;
  amount: string;
  dueDate: string;
  status: InvoiceStatus;
  isOverdue: boolean;
}

export interface InvoiceListResult {
  items: InvoiceListItem[];
  totalCount: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

const invoiceQuerySchema = z.object({
  q: z.string().trim().max(200).optional(),
  status: z.enum(["DRAFT", "ISSUED", "PAID", "VOID"]).optional(),
  overdue: z.enum(["true", "false"]).optional(),
  ownerId: z.string().uuid().optional(),
  sortBy: z.enum(["dueDate", "amount", "status"]).default("dueDate"),
  sortDir: z.enum(["asc", "desc"]).default("asc"),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
});

export function parseInvoiceListParams(raw: Record<string, string | undefined>): InvoiceListQuery {
  const cleaned: Record<string, string | undefined> = {};
  for (const [k, v] of Object.entries(raw)) {
    cleaned[k] = v && v.trim() !== "" ? v.trim() : undefined;
  }
  const parsed = invoiceQuerySchema.safeParse(cleaned);
  if (!parsed.success) {
    return {
      sortBy: "dueDate",
      sortDir: "asc",
      page: 1,
      pageSize: 20,
    };
  }
  return parsed.data;
}

const SORT_ORDER_SQL: Record<`${InvoiceSortBy}:${SortDir}`, Prisma.Sql> = {
  "dueDate:asc": Prisma.sql`i.due_date ASC, i.id ASC`,
  "dueDate:desc": Prisma.sql`i.due_date DESC, i.id ASC`,
  "amount:asc": Prisma.sql`i.amount ASC, i.id ASC`,
  "amount:desc": Prisma.sql`i.amount DESC, i.id ASC`,
  "status:asc": Prisma.sql`i.status ASC, i.due_date ASC, i.id ASC`,
  "status:desc": Prisma.sql`i.status DESC, i.due_date ASC, i.id ASC`,
};

export function getInvoiceSortSql(sortBy: InvoiceSortBy, sortDir: SortDir): Prisma.Sql {
  return SORT_ORDER_SQL[`${sortBy}:${sortDir}`];
}

interface RawInvoiceRow {
  id: string;
  invoice_number: string;
  subscription_id: string;
  customer_name: string;
  billing_email: string;
  plan_name: string;
  billing_cycle: BillingCycle;
  owner_id: string;
  owner_name: string;
  period_start: Date;
  period_end: Date;
  amount: Prisma.Decimal;
  due_date: Date;
  status: InvoiceStatus;
  total_count: bigint;
}

export async function queryInvoices(
  actor: AuthActor,
  params: InvoiceListQuery,
  prisma: PrismaClient = db,
): Promise<InvoiceListResult> {
  const page = params.page ?? 1;
  const pageSize = params.pageSize ?? 20;
  const offset = (page - 1) * pageSize;
  const sortBy = params.sortBy ?? "dueDate";
  const sortDir = params.sortDir ?? "asc";
  const todayIst = getTodayIstDateString();

  const conditions: Prisma.Sql[] = [Prisma.sql`1 = 1`];

  if (!isBillingAdmin(actor)) {
    conditions.push(
      Prisma.sql`(
        s.owner_id = ${actor.id}::uuid
        OR EXISTS (
          SELECT 1 FROM subscription_collaborators sc
          WHERE sc.subscription_id = s.id AND sc.user_id = ${actor.id}::uuid
        )
      )`,
    );
  }

  if (params.q) {
    const pattern = `%${params.q}%`;
    conditions.push(
      Prisma.sql`(
        COALESCE(i.snapshot_customer_name, s.customer_name) ILIKE ${pattern}
        OR COALESCE(i.snapshot_billing_email, s.billing_email) ILIKE ${pattern}
      )`,
    );
  }

  if (params.status) {
    conditions.push(Prisma.sql`i.status = ${params.status}::"InvoiceStatus"`);
  }

  if (params.overdue === "true") {
    conditions.push(
      Prisma.sql`(i.status = 'ISSUED'::"InvoiceStatus" AND i.due_date < ${todayIst}::date)`,
    );
  } else if (params.overdue === "false") {
    conditions.push(
      Prisma.sql`NOT (i.status = 'ISSUED'::"InvoiceStatus" AND i.due_date < ${todayIst}::date)`,
    );
  }

  if (params.ownerId) {
    conditions.push(Prisma.sql`s.owner_id = ${params.ownerId}::uuid`);
  }

  const whereClause = Prisma.join(conditions, " AND ");
  const orderClause = getInvoiceSortSql(sortBy, sortDir);

  const rows = await prisma.$queryRaw<RawInvoiceRow[]>(Prisma.sql`
    SELECT
      i.id,
      i.invoice_number,
      i.subscription_id,
      COALESCE(i.snapshot_customer_name, s.customer_name) AS customer_name,
      COALESCE(i.snapshot_billing_email, s.billing_email) AS billing_email,
      COALESCE(i.snapshot_plan_name, s.plan_name) AS plan_name,
      COALESCE(i.snapshot_billing_cycle, s.billing_cycle) AS billing_cycle,
      s.owner_id,
      u.name AS owner_name,
      i.period_start,
      i.period_end,
      i.amount,
      i.due_date,
      i.status,
      COUNT(*) OVER() AS total_count
    FROM invoices i
    INNER JOIN subscriptions s ON s.id = i.subscription_id
    INNER JOIN users u ON u.id = s.owner_id
    WHERE ${whereClause}
    ORDER BY ${orderClause}
    LIMIT ${pageSize}
    OFFSET ${offset}
  `);

  let totalCount = rows[0] ? Number(rows[0].total_count) : 0;
  if (rows.length === 0 && page > 1) {
    const countRows = await prisma.$queryRaw<Array<{ cnt: bigint }>>(Prisma.sql`
      SELECT COUNT(*) AS cnt
      FROM invoices i
      INNER JOIN subscriptions s ON s.id = i.subscription_id
      WHERE ${whereClause}
    `);
    totalCount = Number(countRows[0]?.cnt ?? 0);
  }

  const totalPages = Math.max(1, Math.ceil(totalCount / pageSize));

  return {
    items: rows.map((row) => {
      const dueDate = formatDateOnly(row.due_date);
      return {
        id: row.id,
        invoiceNumber: row.invoice_number,
        subscriptionId: row.subscription_id,
        customerName: row.customer_name,
        billingEmail: row.billing_email,
        planName: row.plan_name,
        billingCycle: row.billing_cycle,
        ownerId: row.owner_id,
        ownerName: row.owner_name,
        periodStart: formatDateOnly(row.period_start),
        periodEnd: formatDateOnly(row.period_end),
        amount: formatMoney(row.amount),
        dueDate,
        status: row.status,
        isOverdue: computeIsOverdue(row.status, dueDate, todayIst),
      };
    }),
    totalCount,
    page,
    pageSize,
    totalPages,
  };
}
