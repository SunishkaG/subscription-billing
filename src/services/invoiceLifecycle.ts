import { Prisma, type BillingCycle, type InvoiceStatus, type PrismaClient, type TimelineEventType } from "@prisma/client";
import { db } from "@/lib/db";
import { formatMoney, parsePositiveMoney, toDecimal } from "@/lib/decimal";
import { BadRequestError, ConflictError, NotFoundError } from "@/lib/errors";
import { formatDateOnly, getTodayIstDateString, parseDateOnly } from "@/lib/timezone";
import {
  assertAllowed,
  canAddInvoiceNote,
  canCreateInvoice,
  canEditDraftInvoice,
  canEditInvoiceDueDate,
  canIssueCreditNote,
  canIssueInvoice,
  canMarkInvoicePaid,
  canViewSubscription,
  canVoidInvoice,
  type AuthActor,
} from "./permissions";

export interface InvoiceDetailDto {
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
  issuedAt: string | null;
  paidAt: string | null;
  voidedAt: string | null;
  voidReason: string | null;
  alertDismissedAt: string | null;
  creditNotesTotal: string;
  creditNotes: Array<{
    id: string;
    amount: string;
    reason: string;
    issuedByName: string;
    createdAt: string;
  }>;
  timeline: Array<{
    id: string;
    eventType: TimelineEventType;
    oldStatus: InvoiceStatus | null;
    newStatus: InvoiceStatus | null;
    actorName: string;
    note: string | null;
    creditNoteAmount: string | null;
    creditNoteReason: string | null;
    createdAt: string;
  }>;
}

export function computeIsOverdue(status: InvoiceStatus, dueDateIso: string, todayIst = getTodayIstDateString()): boolean {
  return status === "ISSUED" && dueDateIso < todayIst;
}

export function isPgConstraintError(error: unknown, code: string): boolean {
  if (typeof error !== "object" || error === null) return false;
  const err = error as { code?: string; meta?: { code?: string } };
  return err.code === code || err.meta?.code === code;
}

export async function generateNextInvoiceNumber(tx: Prisma.TransactionClient): Promise<string> {
  const rows = await tx.$queryRaw<Array<{ nextval: bigint }>>`SELECT nextval('invoice_number_seq')`;
  const seq = rows[0]?.nextval ?? BigInt(1);
  return `INV-${String(seq).padStart(6, "0")}`;
}

async function lockSubscriptionRow(tx: Prisma.TransactionClient, subscriptionId: string) {
  await tx.$queryRaw`SELECT id FROM "subscriptions" WHERE id = ${subscriptionId}::uuid FOR UPDATE`;
}

async function lockInvoiceRow(tx: Prisma.TransactionClient, invoiceId: string) {
  const rows = await tx.$queryRaw<Array<{ id: string; status: InvoiceStatus }>>`
    SELECT id, status FROM "invoices" WHERE id = ${invoiceId}::uuid FOR UPDATE
  `;
  return rows[0] ?? null;
}

export async function getInvoiceDetail(
  actor: AuthActor,
  invoiceId: string,
  prisma: PrismaClient = db,
): Promise<InvoiceDetailDto> {
  const invoice = await prisma.invoice.findUnique({
    where: { id: invoiceId },
    include: {
      subscription: {
        include: {
          owner: { select: { id: true, name: true } },
          collaborators: { select: { userId: true } },
        },
      },
      creditNotes: {
        include: { issuedBy: { select: { name: true } } },
        orderBy: { createdAt: "asc" },
      },
      timelineEvents: {
        include: { actor: { select: { name: true } } },
        orderBy: [{ createdAt: "asc" }, { id: "asc" }],
      },
    },
  });

  if (!invoice) {
    throw new NotFoundError("Invoice not found");
  }

  const scope = {
    ownerId: invoice.subscription.ownerId,
    collaboratorIds: invoice.subscription.collaborators.map((c) => c.userId),
  };
  assertAllowed(canViewSubscription(actor, scope), "You cannot view this invoice");

  const dueDateIso = formatDateOnly(invoice.dueDate);
  const creditNotesTotal = invoice.creditNotes.reduce(
    (sum, cn) => sum.add(toDecimal(cn.amount)),
    new Prisma.Decimal(0),
  );

  return {
    id: invoice.id,
    invoiceNumber: invoice.invoiceNumber,
    subscriptionId: invoice.subscriptionId,
    customerName: invoice.snapshotCustomerName ?? invoice.subscription.customerName,
    billingEmail: invoice.snapshotBillingEmail ?? invoice.subscription.billingEmail,
    planName: invoice.snapshotPlanName ?? invoice.subscription.planName,
    billingCycle: invoice.snapshotBillingCycle ?? invoice.subscription.billingCycle,
    ownerId: invoice.subscription.ownerId,
    ownerName: invoice.subscription.owner.name,
    periodStart: formatDateOnly(invoice.periodStart),
    periodEnd: formatDateOnly(invoice.periodEnd),
    amount: formatMoney(invoice.amount),
    dueDate: dueDateIso,
    status: invoice.status,
    isOverdue: computeIsOverdue(invoice.status, dueDateIso),
    issuedAt: invoice.issuedAt ? invoice.issuedAt.toISOString() : null,
    paidAt: invoice.paidAt ? invoice.paidAt.toISOString() : null,
    voidedAt: invoice.voidedAt ? invoice.voidedAt.toISOString() : null,
    voidReason: invoice.voidReason,
    alertDismissedAt: invoice.alertDismissedAt ? invoice.alertDismissedAt.toISOString() : null,
    creditNotesTotal: formatMoney(creditNotesTotal),
    creditNotes: invoice.creditNotes.map((cn) => ({
      id: cn.id,
      amount: formatMoney(cn.amount),
      reason: cn.reason,
      issuedByName: cn.issuedBy.name,
      createdAt: cn.createdAt.toISOString(),
    })),
    timeline: invoice.timelineEvents.map((ev) => ({
      id: ev.id,
      eventType: ev.eventType,
      oldStatus: ev.oldStatus,
      newStatus: ev.newStatus,
      actorName: ev.actor.name,
      note: ev.note,
      creditNoteAmount: ev.creditNoteAmount ? formatMoney(ev.creditNoteAmount) : null,
      creditNoteReason: ev.creditNoteReason,
      createdAt: ev.createdAt.toISOString(),
    })),
  };
}

export async function createManualInvoice(
  actor: AuthActor,
  input: {
    subscriptionId: string;
    periodStart: string;
    periodEnd: string;
    amount: string;
    dueDate: string;
  },
  prisma: PrismaClient = db,
) {
  const periodStartDate = parseDateOnly(input.periodStart);
  const periodEndDate = parseDateOnly(input.periodEnd);
  if (periodEndDate < periodStartDate) {
    throw new BadRequestError("periodEnd must be on or after periodStart");
  }
  const amountDec = parsePositiveMoney(input.amount);
  const dueDateVal = parseDateOnly(input.dueDate);

  const sub = await prisma.subscription.findUnique({
    where: { id: input.subscriptionId },
    include: { collaborators: { select: { userId: true } } },
  });
  if (!sub) {
    throw new NotFoundError("Subscription not found");
  }

  const scope = {
    ownerId: sub.ownerId,
    collaboratorIds: sub.collaborators.map((c) => c.userId),
  };
  assertAllowed(canCreateInvoice(actor, scope), "You cannot create invoices for this subscription");

  if (sub.archivedAt) {
    throw new ConflictError("Cannot create an invoice for an archived subscription");
  }

  try {
    const created = await prisma.$transaction(async (tx) => {
      await lockSubscriptionRow(tx, sub.id);

      const overlapping = await tx.invoice.findFirst({
        where: {
          subscriptionId: sub.id,
          status: { not: "VOID" },
          periodStart: { lte: periodEndDate },
          periodEnd: { gte: periodStartDate },
        },
        select: { id: true, invoiceNumber: true },
      });
      if (overlapping) {
        throw new ConflictError(
          `An active invoice (${overlapping.invoiceNumber}) already overlaps this billing period`,
        );
      }

      const invoiceNumber = await generateNextInvoiceNumber(tx);
      const invoice = await tx.invoice.create({
        data: {
          invoiceNumber,
          subscriptionId: sub.id,
          periodStart: periodStartDate,
          periodEnd: periodEndDate,
          amount: amountDec,
          dueDate: dueDateVal,
          status: "DRAFT",
          createdById: actor.id,
        },
      });

      await tx.invoiceTimelineEvent.create({
        data: {
          invoiceId: invoice.id,
          eventType: "CREATED",
          newStatus: "DRAFT",
          actorId: actor.id,
          note: `Invoice ${invoiceNumber} created for ${input.periodStart} to ${input.periodEnd}`,
        },
      });

      return invoice;
    });

    return {
      id: created.id,
      invoiceNumber: created.invoiceNumber,
      status: created.status,
      amount: formatMoney(created.amount),
      periodStart: formatDateOnly(created.periodStart),
      periodEnd: formatDateOnly(created.periodEnd),
      dueDate: formatDateOnly(created.dueDate),
    };
  } catch (error) {
    if (isPgConstraintError(error, "23P01") || isPgConstraintError(error, "23505")) {
      throw new ConflictError("An active non-void invoice already overlaps this billing period");
    }
    throw error;
  }
}

export async function updateInvoice(
  actor: AuthActor,
  invoiceId: string,
  input: {
    periodStart?: string;
    periodEnd?: string;
    amount?: string;
    dueDate?: string;
  },
  prisma: PrismaClient = db,
) {
  const existing = await prisma.invoice.findUnique({
    where: { id: invoiceId },
    include: {
      subscription: { include: { collaborators: { select: { userId: true } } } },
    },
  });
  if (!existing) {
    throw new NotFoundError("Invoice not found");
  }

  const scope = {
    ownerId: existing.subscription.ownerId,
    collaboratorIds: existing.subscription.collaborators.map((c) => c.userId),
  };

  if (existing.status === "PAID") {
    throw new ConflictError("Paid invoices are immutable and cannot be modified");
  }
  if (existing.status === "VOID") {
    throw new ConflictError("Void invoices cannot be modified");
  }

  if (existing.status === "DRAFT") {
    assertAllowed(canEditDraftInvoice(actor, scope), "You cannot edit this draft invoice");
  } else {
    assertAllowed(canEditInvoiceDueDate(actor, scope), "You cannot edit this invoice due date");
    const periodChanged =
      (input.periodStart !== undefined && input.periodStart !== formatDateOnly(existing.periodStart)) ||
      (input.periodEnd !== undefined && input.periodEnd !== formatDateOnly(existing.periodEnd));
    const amountChanged =
      input.amount !== undefined &&
      !parsePositiveMoney(input.amount).equals(toDecimal(existing.amount));

    if (periodChanged || amountChanged) {
      throw new ConflictError("Billing period and amount are locked once an invoice is issued");
    }
  }

  const nextPeriodStart = input.periodStart ? parseDateOnly(input.periodStart) : existing.periodStart;
  const nextPeriodEnd = input.periodEnd ? parseDateOnly(input.periodEnd) : existing.periodEnd;
  if (nextPeriodEnd < nextPeriodStart) {
    throw new BadRequestError("periodEnd must be on or after periodStart");
  }
  const nextAmount = input.amount ? parsePositiveMoney(input.amount) : existing.amount;
  const nextDueDate = input.dueDate ? parseDateOnly(input.dueDate) : existing.dueDate;

  const oldDueIso = formatDateOnly(existing.dueDate);
  const newDueIso = formatDateOnly(nextDueDate);
  const dueDateChanged = oldDueIso !== newDueIso;

  try {
    const updated = await prisma.$transaction(async (tx) => {
      const locked = await lockInvoiceRow(tx, invoiceId);
      if (!locked) {
        throw new NotFoundError("Invoice not found");
      }
      if (locked.status !== existing.status) {
        throw new ConflictError("Invoice status changed concurrently; please refresh and retry");
      }

      if (existing.status === "DRAFT") {
        await lockSubscriptionRow(tx, existing.subscriptionId);
        const overlapping = await tx.invoice.findFirst({
          where: {
            id: { not: invoiceId },
            subscriptionId: existing.subscriptionId,
            status: { not: "VOID" },
            periodStart: { lte: nextPeriodEnd },
            periodEnd: { gte: nextPeriodStart },
          },
          select: { invoiceNumber: true },
        });
        if (overlapping) {
          throw new ConflictError(
            `Updated period overlaps active invoice ${overlapping.invoiceNumber}`,
          );
        }
      }

      const saved = await tx.invoice.update({
        where: { id: invoiceId },
        data: {
          ...(existing.status === "DRAFT"
            ? {
                periodStart: nextPeriodStart,
                periodEnd: nextPeriodEnd,
                amount: nextAmount,
              }
            : {}),
          dueDate: nextDueDate,
          ...(dueDateChanged
            ? {
                alertDismissedAt: null,
                alertDismissedById: null,
              }
            : {}),
        },
      });

      if (dueDateChanged) {
        await tx.invoiceTimelineEvent.create({
          data: {
            invoiceId,
            eventType: "DUE_DATE_CHANGED",
            actorId: actor.id,
            note: `Due date changed from ${oldDueIso} to ${newDueIso}`,
          },
        });
      }

      return saved;
    });

    return {
      id: updated.id,
      periodStart: formatDateOnly(updated.periodStart),
      periodEnd: formatDateOnly(updated.periodEnd),
      amount: formatMoney(updated.amount),
      dueDate: formatDateOnly(updated.dueDate),
      status: updated.status,
    };
  } catch (error) {
    if (isPgConstraintError(error, "23P01") || isPgConstraintError(error, "23505")) {
      throw new ConflictError("Updated billing period overlaps an existing non-void invoice");
    }
    throw error;
  }
}

export async function issueInvoice(
  actor: AuthActor,
  invoiceId: string,
  prisma: PrismaClient = db,
) {
  assertAllowed(canIssueInvoice(actor), "Only billing admins can issue invoices");

  return prisma.$transaction(async (tx) => {
    const locked = await lockInvoiceRow(tx, invoiceId);
    if (!locked) {
      throw new NotFoundError("Invoice not found");
    }
    if (locked.status !== "DRAFT") {
      throw new ConflictError(
        `Cannot issue an invoice with status ${locked.status}; only Draft invoices can be issued`,
      );
    }

    const invoice = await tx.invoice.findUnique({
      where: { id: invoiceId },
      include: { subscription: true },
    });
    if (!invoice) {
      throw new NotFoundError("Invoice not found");
    }

    const updated = await tx.invoice.update({
      where: { id: invoiceId },
      data: {
        status: "ISSUED",
        issuedAt: new Date(),
        snapshotCustomerName: invoice.subscription.customerName,
        snapshotBillingEmail: invoice.subscription.billingEmail,
        snapshotPlanName: invoice.subscription.planName,
        snapshotBillingCycle: invoice.subscription.billingCycle,
      },
    });

    await tx.invoiceTimelineEvent.create({
      data: {
        invoiceId,
        eventType: "STATUS_CHANGED",
        oldStatus: "DRAFT",
        newStatus: "ISSUED",
        actorId: actor.id,
      },
    });

    return { id: updated.id, status: updated.status };
  });
}

export async function markInvoicePaid(
  actor: AuthActor,
  invoiceId: string,
  prisma: PrismaClient = db,
) {
  assertAllowed(canMarkInvoicePaid(actor), "Only billing admins can mark invoices as paid");

  return prisma.$transaction(async (tx) => {
    const locked = await lockInvoiceRow(tx, invoiceId);
    if (!locked) {
      throw new NotFoundError("Invoice not found");
    }
    if (locked.status === "DRAFT") {
      throw new ConflictError("Draft invoices must be issued before they can be marked Paid");
    }
    if (locked.status === "PAID") {
      throw new ConflictError("Invoice is already Paid and immutable");
    }
    if (locked.status === "VOID") {
      throw new ConflictError("Void invoices cannot be marked Paid");
    }

    const updated = await tx.invoice.update({
      where: { id: invoiceId },
      data: {
        status: "PAID",
        paidAt: new Date(),
      },
    });

    await tx.invoiceTimelineEvent.create({
      data: {
        invoiceId,
        eventType: "STATUS_CHANGED",
        oldStatus: "ISSUED",
        newStatus: "PAID",
        actorId: actor.id,
      },
    });

    return { id: updated.id, status: updated.status };
  });
}

export async function voidInvoice(
  actor: AuthActor,
  invoiceId: string,
  reason: string,
  prisma: PrismaClient = db,
) {
  assertAllowed(canVoidInvoice(actor), "Only billing admins can void invoices");
  const trimmedReason = reason.trim();
  if (!trimmedReason) {
    throw new BadRequestError("A void reason is required");
  }

  return prisma.$transaction(async (tx) => {
    const locked = await lockInvoiceRow(tx, invoiceId);
    if (!locked) {
      throw new NotFoundError("Invoice not found");
    }
    if (locked.status === "PAID") {
      throw new ConflictError(
        "Paid invoices are immutable and cannot be voided — issue a credit note instead",
      );
    }
    if (locked.status === "VOID") {
      throw new ConflictError("Invoice is already Void");
    }

    const oldStatus = locked.status;
    const updated = await tx.invoice.update({
      where: { id: invoiceId },
      data: {
        status: "VOID",
        voidedAt: new Date(),
        voidReason: trimmedReason,
      },
    });

    await tx.invoiceTimelineEvent.create({
      data: {
        invoiceId,
        eventType: "STATUS_CHANGED",
        oldStatus,
        newStatus: "VOID",
        actorId: actor.id,
        note: trimmedReason,
      },
    });

    return { id: updated.id, status: updated.status };
  });
}

export async function issueCreditNote(
  actor: AuthActor,
  invoiceId: string,
  input: { amount: string; reason: string },
  prisma: PrismaClient = db,
) {
  assertAllowed(canIssueCreditNote(actor), "Only billing admins can issue credit notes");
  const amountDec = parsePositiveMoney(input.amount);
  const trimmedReason = input.reason.trim();
  if (!trimmedReason) {
    throw new BadRequestError("Credit note reason is required");
  }

  return prisma.$transaction(async (tx) => {
    const rows = await tx.$queryRaw<Array<{ id: string; status: InvoiceStatus; amount: Prisma.Decimal }>>`
      SELECT id, status, amount FROM "invoices" WHERE id = ${invoiceId}::uuid FOR UPDATE
    `;
    const invoice = rows[0];
    if (!invoice) {
      throw new NotFoundError("Invoice not found");
    }
    if (invoice.status !== "PAID") {
      throw new ConflictError("Credit notes can only be issued against Paid invoices");
    }

    const existingCredits = await tx.creditNote.findMany({
      where: { invoiceId },
      select: { amount: true },
    });
    const currentTotal = existingCredits.reduce(
      (sum, item) => sum.add(toDecimal(item.amount)),
      new Prisma.Decimal(0),
    );
    const invoiceAmount = toDecimal(invoice.amount);
    const nextTotal = currentTotal.add(amountDec);

    if (nextTotal.gt(invoiceAmount)) {
      throw new ConflictError(
        `Credit note total (${nextTotal.toFixed(2)}) cannot exceed invoice amount (${invoiceAmount.toFixed(2)})`,
      );
    }

    const creditNote = await tx.creditNote.create({
      data: {
        invoiceId,
        amount: amountDec,
        reason: trimmedReason,
        issuedById: actor.id,
      },
    });

    await tx.invoiceTimelineEvent.create({
      data: {
        invoiceId,
        eventType: "CREDIT_NOTE_ISSUED",
        actorId: actor.id,
        creditNoteId: creditNote.id,
        creditNoteAmount: amountDec,
        creditNoteReason: trimmedReason,
      },
    });

    return {
      id: creditNote.id,
      invoiceId,
      amount: formatMoney(creditNote.amount),
      reason: creditNote.reason,
      createdAt: creditNote.createdAt.toISOString(),
    };
  });
}

export async function addInvoiceNote(
  actor: AuthActor,
  invoiceId: string,
  note: string,
  prisma: PrismaClient = db,
) {
  const trimmed = note.trim();
  if (!trimmed) {
    throw new BadRequestError("Note cannot be empty");
  }

  const invoice = await prisma.invoice.findUnique({
    where: { id: invoiceId },
    include: {
      subscription: { include: { collaborators: { select: { userId: true } } } },
    },
  });
  if (!invoice) {
    throw new NotFoundError("Invoice not found");
  }

  const scope = {
    ownerId: invoice.subscription.ownerId,
    collaboratorIds: invoice.subscription.collaborators.map((c) => c.userId),
  };
  assertAllowed(canAddInvoiceNote(actor, scope), "You cannot add notes to this invoice");

  const event = await prisma.invoiceTimelineEvent.create({
    data: {
      invoiceId,
      eventType: "NOTE_ADDED",
      actorId: actor.id,
      note: trimmed,
    },
  });

  return {
    id: event.id,
    note: event.note,
    createdAt: event.createdAt.toISOString(),
  };
}
