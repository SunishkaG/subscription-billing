import { describe, expect, it, vi } from "vitest";
import type { PrismaClient } from "@prisma/client";
import { ForbiddenError } from "@/lib/errors";
import {
  addSubscriptionCollaborator,
  archiveSubscription,
  createSubscription,
  getSubscriptionDetail,
  removeSubscriptionCollaborator,
  restoreSubscription,
  updateSubscription,
} from "./subscriptions";

const admin = { id: "00000000-0000-0000-0000-000000000001", role: "BILLING_ADMIN" as const };
const manager1 = { id: "00000000-0000-0000-0000-000000000002", role: "ACCOUNT_MANAGER" as const };
const manager2 = { id: "00000000-0000-0000-0000-000000000003", role: "ACCOUNT_MANAGER" as const };
const outsider = { id: "00000000-0000-0000-0000-000000000004", role: "ACCOUNT_MANAGER" as const };

describe("subscriptions service enforcement", () => {
  it("prevents account manager from assigning a different owner at creation", async () => {
    const fakePrisma = {} as PrismaClient;
    await expect(
      createSubscription(
        manager1,
        {
          customerName: "Acme",
          billingEmail: "billing@acme.test",
          planName: "Pro",
          billingCycle: "MONTHLY",
          price: "99.00",
          startDate: "2026-01-15",
          ownerId: manager2.id,
        },
        fakePrisma,
      ),
    ).rejects.toThrow(ForbiddenError);
  });

  it("blocks outsider manager from viewing or editing subscription", async () => {
    const fakePrisma = {
      subscription: {
        findUnique: vi.fn().mockResolvedValue({
          id: "sub-1",
          ownerId: manager1.id,
          collaborators: [{ userId: manager2.id, user: { id: manager2.id, name: "M2", email: "m2@test" } }],
          owner: { id: manager1.id, name: "M1", email: "m1@test" },
          invoices: [],
        }),
      },
    } as unknown as PrismaClient;

    await expect(getSubscriptionDetail(outsider, "sub-1", fakePrisma)).rejects.toThrow(ForbiddenError);
    await expect(
      updateSubscription(outsider, "sub-1", { customerName: "Hacked" }, fakePrisma),
    ).rejects.toThrow(ForbiddenError);
  });

  it("blocks manager from changing owner, archiving, restoring, or managing collaborators", async () => {
    const fakePrisma = {
      subscription: {
        findUnique: vi.fn().mockResolvedValue({
          id: "sub-1",
          ownerId: manager1.id,
          collaborators: [],
        }),
      },
    } as unknown as PrismaClient;

    await expect(
      updateSubscription(manager1, "sub-1", { ownerId: manager2.id }, fakePrisma),
    ).rejects.toThrow(ForbiddenError);
    await expect(archiveSubscription(manager1, "sub-1", fakePrisma)).rejects.toThrow(ForbiddenError);
    await expect(restoreSubscription(manager1, "sub-1", fakePrisma)).rejects.toThrow(ForbiddenError);
    await expect(
      addSubscriptionCollaborator(manager1, "sub-1", manager2.id, fakePrisma),
    ).rejects.toThrow(ForbiddenError);
    await expect(
      removeSubscriptionCollaborator(manager1, "sub-1", manager2.id, fakePrisma),
    ).rejects.toThrow(ForbiddenError);
  });

  it("allows admin to archive active subscription", async () => {
    const updateMock = vi.fn().mockResolvedValue({ id: "sub-1", archivedAt: new Date("2026-11-28T10:00:00Z") });
    const fakePrisma = {
      subscription: {
        findUnique: vi.fn().mockResolvedValue({ id: "sub-1", archivedAt: null }),
        update: updateMock,
      },
    } as unknown as PrismaClient;

    const result = await archiveSubscription(admin, "sub-1", fakePrisma);
    expect(result.archivedAt).toBe("2026-11-28T10:00:00.000Z");
    expect(updateMock).toHaveBeenCalledTimes(1);
  });
});
