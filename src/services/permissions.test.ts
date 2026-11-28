import { describe, expect, it } from "vitest";
import {
  assertAllowed,
  canAddInvoiceNote,
  canArchiveSubscription,
  canBulkGenerateInvoices,
  canChangeSubscriptionOwner,
  canCreateInvoice,
  canCreateSubscription,
  canDismissAlert,
  canEditDraftInvoice,
  canEditInvoiceDueDate,
  canEditSubscription,
  canExportReceivablesCsv,
  canIssueCreditNote,
  canIssueInvoice,
  canManageCollaborators,
  canMarkInvoicePaid,
  canRestoreSubscription,
  canViewSubscription,
  canVoidInvoice,
  type AuthActor,
  type SubscriptionScope,
} from "./permissions";
import { ForbiddenError } from "@/lib/errors";

const admin: AuthActor = { id: "admin-1", role: "BILLING_ADMIN" };
const owner: AuthActor = { id: "mgr-1", role: "ACCOUNT_MANAGER" };
const collaborator: AuthActor = { id: "mgr-2", role: "ACCOUNT_MANAGER" };
const outsider: AuthActor = { id: "mgr-3", role: "ACCOUNT_MANAGER" };

const subscription: SubscriptionScope = {
  ownerId: owner.id,
  collaboratorIds: [collaborator.id],
};

describe("permission matrix", () => {
  it("grants billing admin all subscription and invoice actions", () => {
    expect(canViewSubscription(admin, subscription)).toBe(true);
    expect(canCreateSubscription(admin)).toBe(true);
    expect(canEditSubscription(admin, subscription)).toBe(true);
    expect(canChangeSubscriptionOwner(admin)).toBe(true);
    expect(canArchiveSubscription(admin)).toBe(true);
    expect(canRestoreSubscription(admin)).toBe(true);
    expect(canManageCollaborators(admin)).toBe(true);
    expect(canCreateInvoice(admin, subscription)).toBe(true);
    expect(canEditDraftInvoice(admin, subscription)).toBe(true);
    expect(canEditInvoiceDueDate(admin, subscription)).toBe(true);
    expect(canIssueInvoice(admin)).toBe(true);
    expect(canMarkInvoicePaid(admin)).toBe(true);
    expect(canVoidInvoice(admin)).toBe(true);
    expect(canIssueCreditNote(admin)).toBe(true);
    expect(canBulkGenerateInvoices(admin)).toBe(true);
    expect(canExportReceivablesCsv(admin)).toBe(true);
    expect(canDismissAlert(admin)).toBe(true);
    expect(canAddInvoiceNote(admin, subscription)).toBe(true);
  });

  it("allows owning and collaborating account managers scoped subscription & draft edits, but denies admin actions", () => {
    for (const actor of [owner, collaborator]) {
      expect(canViewSubscription(actor, subscription)).toBe(true);
      expect(canCreateSubscription(actor)).toBe(true);
      expect(canEditSubscription(actor, subscription)).toBe(true);
      expect(canCreateInvoice(actor, subscription)).toBe(true);
      expect(canEditDraftInvoice(actor, subscription)).toBe(true);
      expect(canEditInvoiceDueDate(actor, subscription)).toBe(true);
      expect(canAddInvoiceNote(actor, subscription)).toBe(true);

      // Admin-only actions must be false
      expect(canChangeSubscriptionOwner(actor)).toBe(false);
      expect(canArchiveSubscription(actor)).toBe(false);
      expect(canRestoreSubscription(actor)).toBe(false);
      expect(canManageCollaborators(actor)).toBe(false);
      expect(canIssueInvoice(actor)).toBe(false);
      expect(canMarkInvoicePaid(actor)).toBe(false);
      expect(canVoidInvoice(actor)).toBe(false);
      expect(canIssueCreditNote(actor)).toBe(false);
      expect(canBulkGenerateInvoices(actor)).toBe(false);
      expect(canExportReceivablesCsv(actor)).toBe(false);
      expect(canDismissAlert(actor)).toBe(false);
    }
  });

  it("denies unrelated account manager all access to another subscription", () => {
    expect(canViewSubscription(outsider, subscription)).toBe(false);
    expect(canEditSubscription(outsider, subscription)).toBe(false);
    expect(canCreateInvoice(outsider, subscription)).toBe(false);
    expect(canEditDraftInvoice(outsider, subscription)).toBe(false);
    expect(canEditInvoiceDueDate(outsider, subscription)).toBe(false);
    expect(canAddInvoiceNote(outsider, subscription)).toBe(false);
  });

  it("throws ForbiddenError (403) via assertAllowed when denied", () => {
    expect(() => assertAllowed(false, "Admin only")).toThrow(ForbiddenError);
    expect(() => assertAllowed(true)).not.toThrow();
  });
});
