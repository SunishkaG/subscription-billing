import type { BillingCycle, PrismaClient } from "@prisma/client";
import { db } from "@/lib/db";
import { formatMoney, parsePositiveMoney } from "@/lib/decimal";
import { BadRequestError, ConflictError, NotFoundError } from "@/lib/errors";
import { formatDateOnly, parseDateOnly } from "@/lib/timezone";
import {
  assertAllowed,
  canArchiveSubscription,
  canChangeSubscriptionOwner,
  canCreateSubscription,
  canEditSubscription,
  canManageCollaborators,
  canRestoreSubscription,
  canViewSubscription,
  isBillingAdmin,
  type AuthActor,
} from "./permissions";

export interface SubscriptionListItem {
  id: string;
  customerName: string;
  billingEmail: string;
  planName: string;
  billingCycle: BillingCycle;
  price: string;
  startDate: string;
  ownerId: string;
  ownerName: string;
  ownerEmail: string;
  archivedAt: string | null;
  collaboratorCount: number;
  invoiceCount: number;
}

export interface SubscriptionDetail extends SubscriptionListItem {
  collaborators: Array<{
    id: string;
    name: string;
    email: string;
  }>;
  invoices: Array<{
    id: string;
    invoiceNumber: string;
    periodStart: string;
    periodEnd: string;
    amount: string;
    dueDate: string;
    status: "DRAFT" | "ISSUED" | "PAID" | "VOID";
  }>;
}

export async function listSubscriptions(
  actor: AuthActor,
  filter: { status?: "active" | "archived" | "all" } = {},
  prisma: PrismaClient = db,
): Promise<SubscriptionListItem[]> {
  const statusFilter = filter.status ?? "active";
  const whereArchive =
    statusFilter === "active"
      ? { archivedAt: null }
      : statusFilter === "archived"
        ? { archivedAt: { not: null } }
        : {};

  const whereScope = isBillingAdmin(actor)
    ? {}
    : {
        OR: [
          { ownerId: actor.id },
          { collaborators: { some: { userId: actor.id } } },
        ],
      };

  const rows = await prisma.subscription.findMany({
    where: {
      ...whereArchive,
      ...whereScope,
    },
    include: {
      owner: { select: { id: true, name: true, email: true } },
      _count: { select: { collaborators: true, invoices: true } },
    },
    orderBy: [{ customerName: "asc" }, { id: "asc" }],
  });

  return rows.map((row) => ({
    id: row.id,
    customerName: row.customerName,
    billingEmail: row.billingEmail,
    planName: row.planName,
    billingCycle: row.billingCycle,
    price: formatMoney(row.price),
    startDate: formatDateOnly(row.startDate),
    ownerId: row.ownerId,
    ownerName: row.owner.name,
    ownerEmail: row.owner.email,
    archivedAt: row.archivedAt ? row.archivedAt.toISOString() : null,
    collaboratorCount: row._count.collaborators,
    invoiceCount: row._count.invoices,
  }));
}

export async function getSubscriptionDetail(
  actor: AuthActor,
  subscriptionId: string,
  prisma: PrismaClient = db,
): Promise<SubscriptionDetail> {
  const sub = await prisma.subscription.findUnique({
    where: { id: subscriptionId },
    include: {
      owner: { select: { id: true, name: true, email: true } },
      collaborators: {
        include: {
          user: { select: { id: true, name: true, email: true } },
        },
        orderBy: { createdAt: "asc" },
      },
      invoices: {
        select: {
          id: true,
          invoiceNumber: true,
          periodStart: true,
          periodEnd: true,
          amount: true,
          dueDate: true,
          status: true,
        },
        orderBy: [{ periodStart: "desc" }, { id: "desc" }],
      },
    },
  });

  if (!sub) {
    throw new NotFoundError("Subscription not found");
  }

  const scope = {
    ownerId: sub.ownerId,
    collaboratorIds: sub.collaborators.map((c) => c.userId),
  };
  assertAllowed(canViewSubscription(actor, scope), "You cannot view this subscription");

  return {
    id: sub.id,
    customerName: sub.customerName,
    billingEmail: sub.billingEmail,
    planName: sub.planName,
    billingCycle: sub.billingCycle,
    price: formatMoney(sub.price),
    startDate: formatDateOnly(sub.startDate),
    ownerId: sub.ownerId,
    ownerName: sub.owner.name,
    ownerEmail: sub.owner.email,
    archivedAt: sub.archivedAt ? sub.archivedAt.toISOString() : null,
    collaboratorCount: sub.collaborators.length,
    invoiceCount: sub.invoices.length,
    collaborators: sub.collaborators.map((c) => ({
      id: c.user.id,
      name: c.user.name,
      email: c.user.email,
    })),
    invoices: sub.invoices.map((inv) => ({
      id: inv.id,
      invoiceNumber: inv.invoiceNumber,
      periodStart: formatDateOnly(inv.periodStart),
      periodEnd: formatDateOnly(inv.periodEnd),
      amount: formatMoney(inv.amount),
      dueDate: formatDateOnly(inv.dueDate),
      status: inv.status,
    })),
  };
}

export async function createSubscription(
  actor: AuthActor,
  input: {
    customerName: string;
    billingEmail: string;
    planName: string;
    billingCycle: BillingCycle;
    price: string;
    startDate: string;
    ownerId?: string;
  },
  prisma: PrismaClient = db,
) {
  assertAllowed(canCreateSubscription(actor));

  let resolvedOwnerId = actor.id;
  if (input.ownerId && input.ownerId !== actor.id) {
    assertAllowed(
      canChangeSubscriptionOwner(actor),
      "Only billing admins can assign a different subscription owner",
    );
    resolvedOwnerId = input.ownerId;
  } else if (isBillingAdmin(actor) && input.ownerId) {
    resolvedOwnerId = input.ownerId;
  }

  const ownerExists = await prisma.user.findUnique({
    where: { id: resolvedOwnerId },
    select: { id: true },
  });
  if (!ownerExists) {
    throw new BadRequestError("Selected owner does not exist");
  }

  const created = await prisma.subscription.create({
    data: {
      customerName: input.customerName.trim(),
      billingEmail: input.billingEmail.trim().toLowerCase(),
      planName: input.planName.trim(),
      billingCycle: input.billingCycle,
      price: parsePositiveMoney(input.price),
      startDate: parseDateOnly(input.startDate),
      ownerId: resolvedOwnerId,
    },
  });

  return {
    id: created.id,
    customerName: created.customerName,
    billingEmail: created.billingEmail,
    planName: created.planName,
    billingCycle: created.billingCycle,
    price: formatMoney(created.price),
    startDate: formatDateOnly(created.startDate),
    ownerId: created.ownerId,
    archivedAt: null,
  };
}

export async function updateSubscription(
  actor: AuthActor,
  subscriptionId: string,
  input: {
    customerName?: string;
    billingEmail?: string;
    planName?: string;
    billingCycle?: BillingCycle;
    price?: string;
    startDate?: string;
    ownerId?: string;
  },
  prisma: PrismaClient = db,
) {
  const existing = await prisma.subscription.findUnique({
    where: { id: subscriptionId },
    include: { collaborators: { select: { userId: true } } },
  });
  if (!existing) {
    throw new NotFoundError("Subscription not found");
  }

  const scope = {
    ownerId: existing.ownerId,
    collaboratorIds: existing.collaborators.map((c) => c.userId),
  };
  assertAllowed(canEditSubscription(actor, scope), "You cannot edit this subscription");

  if (input.ownerId && input.ownerId !== existing.ownerId) {
    assertAllowed(
      canChangeSubscriptionOwner(actor),
      "Only billing admins can change subscription owner",
    );
    const ownerExists = await prisma.user.findUnique({
      where: { id: input.ownerId },
      select: { id: true },
    });
    if (!ownerExists) {
      throw new BadRequestError("Selected owner does not exist");
    }
  }

  const updated = await prisma.$transaction(async (tx) => {
    const nextOwnerId = input.ownerId ?? existing.ownerId;
    if (nextOwnerId !== existing.ownerId) {
      await tx.subscriptionCollaborator.deleteMany({
        where: { subscriptionId, userId: nextOwnerId },
      });
    }

    return tx.subscription.update({
      where: { id: subscriptionId },
      data: {
        customerName: input.customerName?.trim(),
        billingEmail: input.billingEmail?.trim().toLowerCase(),
        planName: input.planName?.trim(),
        billingCycle: input.billingCycle,
        price: input.price !== undefined ? parsePositiveMoney(input.price) : undefined,
        startDate: input.startDate !== undefined ? parseDateOnly(input.startDate) : undefined,
        ownerId: input.ownerId,
      },
    });
  });

  return {
    id: updated.id,
    customerName: updated.customerName,
    billingEmail: updated.billingEmail,
    planName: updated.planName,
    billingCycle: updated.billingCycle,
    price: formatMoney(updated.price),
    startDate: formatDateOnly(updated.startDate),
    ownerId: updated.ownerId,
    archivedAt: updated.archivedAt ? updated.archivedAt.toISOString() : null,
  };
}

export async function archiveSubscription(
  actor: AuthActor,
  subscriptionId: string,
  prisma: PrismaClient = db,
) {
  assertAllowed(canArchiveSubscription(actor), "Only billing admins can archive subscriptions");

  const existing = await prisma.subscription.findUnique({
    where: { id: subscriptionId },
    select: { id: true, archivedAt: true },
  });
  if (!existing) {
    throw new NotFoundError("Subscription not found");
  }
  if (existing.archivedAt) {
    throw new ConflictError("Subscription is already archived");
  }

  const updated = await prisma.subscription.update({
    where: { id: subscriptionId },
    data: { archivedAt: new Date() },
  });
  return { id: updated.id, archivedAt: updated.archivedAt?.toISOString() ?? null };
}

export async function restoreSubscription(
  actor: AuthActor,
  subscriptionId: string,
  prisma: PrismaClient = db,
) {
  assertAllowed(canRestoreSubscription(actor), "Only billing admins can restore subscriptions");

  const existing = await prisma.subscription.findUnique({
    where: { id: subscriptionId },
    select: { id: true, archivedAt: true },
  });
  if (!existing) {
    throw new NotFoundError("Subscription not found");
  }
  if (!existing.archivedAt) {
    throw new ConflictError("Subscription is not archived");
  }

  await prisma.subscription.update({
    where: { id: subscriptionId },
    data: { archivedAt: null },
  });
  return { id: subscriptionId, archivedAt: null };
}

export async function addSubscriptionCollaborator(
  actor: AuthActor,
  subscriptionId: string,
  userId: string,
  prisma: PrismaClient = db,
) {
  assertAllowed(
    canManageCollaborators(actor),
    "Only billing admins can add subscription collaborators",
  );

  const sub = await prisma.subscription.findUnique({
    where: { id: subscriptionId },
    select: { id: true, ownerId: true },
  });
  if (!sub) {
    throw new NotFoundError("Subscription not found");
  }
  if (sub.ownerId === userId) {
    throw new BadRequestError("Subscription owner cannot also be added as a collaborator");
  }

  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { id: true, role: true },
  });
  if (!user) {
    throw new NotFoundError("User not found");
  }
  if (user.role !== "ACCOUNT_MANAGER") {
    throw new BadRequestError("Only account managers can be added as collaborators");
  }

  const existing = await prisma.subscriptionCollaborator.findUnique({
    where: { subscriptionId_userId: { subscriptionId, userId } },
  });
  if (existing) {
    throw new ConflictError("User is already a collaborator on this subscription");
  }

  await prisma.subscriptionCollaborator.create({
    data: { subscriptionId, userId },
  });
  return { subscriptionId, userId };
}

export async function removeSubscriptionCollaborator(
  actor: AuthActor,
  subscriptionId: string,
  userId: string,
  prisma: PrismaClient = db,
) {
  assertAllowed(
    canManageCollaborators(actor),
    "Only billing admins can remove subscription collaborators",
  );

  const existing = await prisma.subscriptionCollaborator.findUnique({
    where: { subscriptionId_userId: { subscriptionId, userId } },
  });
  if (!existing) {
    throw new NotFoundError("Collaborator not found on this subscription");
  }

  await prisma.subscriptionCollaborator.delete({
    where: { subscriptionId_userId: { subscriptionId, userId } },
  });
  return { subscriptionId, userId };
}
