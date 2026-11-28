import { notFound, redirect } from "next/navigation";
import { z } from "zod";
import { AppShell } from "@/components/AppShell";
import { SubscriptionDetailClient } from "@/components/SubscriptionDetailClient";
import { getSessionUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { ForbiddenError, NotFoundError } from "@/lib/errors";
import { getOverdueAlertCount } from "@/services/alerts";
import { getSubscriptionDetail } from "@/services/subscriptions";

export const dynamic = "force-dynamic";

export default async function SubscriptionDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const user = await getSessionUser();
  if (!user) {
    redirect("/login");
  }

  const { id } = await params;
  if (!z.string().uuid().safeParse(id).success) {
    notFound();
  }

  let subscription;
  try {
    subscription = await getSubscriptionDetail(user, id);
  } catch (error) {
    if (error instanceof NotFoundError) {
      notFound();
    }
    if (error instanceof ForbiddenError) {
      return (
        <AppShell user={user}>
          <div className="rounded-lg border border-rose-200 bg-rose-50 p-6 text-sm text-rose-700">
            You do not have permission to view this subscription.
          </div>
        </AppShell>
      );
    }
    throw error;
  }

  const [accountManagers, alertCount] = await Promise.all([
    user.role === "BILLING_ADMIN"
      ? db.user.findMany({
          select: { id: true, name: true, email: true, role: true },
          orderBy: [{ role: "desc" }, { name: "asc" }],
        })
      : Promise.resolve([]),
    getOverdueAlertCount(user),
  ]);

  return (
    <AppShell user={user} alertCount={alertCount}>
      <SubscriptionDetailClient
        subscription={subscription}
        currentUser={user}
        accountManagers={accountManagers}
      />
    </AppShell>
  );
}
