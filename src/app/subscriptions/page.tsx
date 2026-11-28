import { redirect } from "next/navigation";
import { AppShell } from "@/components/AppShell";
import { SubscriptionsListClient } from "@/components/SubscriptionsListClient";
import { getSessionUser } from "@/lib/auth";
import { getOverdueAlertCount } from "@/services/alerts";
import { listSubscriptions } from "@/services/subscriptions";

export const dynamic = "force-dynamic";

export default async function SubscriptionsPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string }>;
}) {
  const user = await getSessionUser();
  if (!user) {
    redirect("/login");
  }

  const params = await searchParams;
  const status =
    params.status === "archived" || params.status === "all" || params.status === "active"
      ? params.status
      : "active";

  const [subscriptions, alertCount] = await Promise.all([
    listSubscriptions(user, { status }),
    getOverdueAlertCount(user),
  ]);

  return (
    <AppShell user={user} alertCount={alertCount}>
      <SubscriptionsListClient
        initialSubscriptions={subscriptions}
        initialStatus={status}
        userRole={user.role}
      />
    </AppShell>
  );
}
