import type { Role } from "@prisma/client";
import { ForbiddenError } from "@/lib/errors";

export interface AuthActor {
  id: string;
  role: Role;
}

export interface SubscriptionScope {
  ownerId: string;
  collaboratorIds: string[];
}

export function isBillingAdmin(actor: AuthActor): boolean {
  return actor.role === "BILLING_ADMIN";
}

export function isOwnerOrCollaborator(actor: AuthActor, sub: SubscriptionScope): boolean {
  return sub.ownerId === actor.id || sub.collaboratorIds.includes(actor.id);
}

export function canViewSubscription(actor: AuthActor, sub: SubscriptionScope): boolean {
  return isBillingAdmin(actor) || isOwnerOrCollaborator(actor, sub);
}

export function canCreateSubscription(actor: AuthActor): boolean {
  return actor.role === "BILLING_ADMIN" || actor.role === "ACCOUNT_MANAGER";
}

export function canEditSubscription(actor: AuthActor, sub: SubscriptionScope): boolean {
  return isBillingAdmin(actor) || isOwnerOrCollaborator(actor, sub);
}

export function canChangeSubscriptionOwner(actor: AuthActor): boolean {
  return isBillingAdmin(actor);
}

export function canArchiveSubscription(actor: AuthActor): boolean {
  return isBillingAdmin(actor);
}

export function canRestoreSubscription(actor: AuthActor): boolean {
  return isBillingAdmin(actor);
}

export function canManageCollaborators(actor: AuthActor): boolean {
  return isBillingAdmin(actor);
}

export function canCreateInvoice(actor: AuthActor, sub: SubscriptionScope): boolean {
  return isBillingAdmin(actor) || isOwnerOrCollaborator(actor, sub);
}

export function canEditDraftInvoice(actor: AuthActor, sub: SubscriptionScope): boolean {
  return isBillingAdmin(actor) || isOwnerOrCollaborator(actor, sub);
}

export function canEditInvoiceDueDate(actor: AuthActor, sub: SubscriptionScope): boolean {
  return isBillingAdmin(actor) || isOwnerOrCollaborator(actor, sub);
}

export function canIssueInvoice(actor: AuthActor): boolean {
  return isBillingAdmin(actor);
}

export function canMarkInvoicePaid(actor: AuthActor): boolean {
  return isBillingAdmin(actor);
}

export function canVoidInvoice(actor: AuthActor): boolean {
  return isBillingAdmin(actor);
}

export function canIssueCreditNote(actor: AuthActor): boolean {
  return isBillingAdmin(actor);
}

export function canBulkGenerateInvoices(actor: AuthActor): boolean {
  return isBillingAdmin(actor);
}

export function canExportReceivablesCsv(actor: AuthActor): boolean {
  return isBillingAdmin(actor);
}

export function canDismissAlert(actor: AuthActor): boolean {
  return isBillingAdmin(actor);
}

export function canAddInvoiceNote(actor: AuthActor, sub: SubscriptionScope): boolean {
  return canViewSubscription(actor, sub);
}

export function assertAllowed(allowed: boolean, message?: string): void {
  if (!allowed) {
    throw new ForbiddenError(message);
  }
}
