import { redirect } from "next/navigation";
import { AppShell } from "@/components/AppShell";
import { SubscriptionsListClient } from "@/components/SubscriptionsListClient";
import { getSessionUser } from "@/lib/auth";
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

  const subscriptions = await listSubscriptions(user, { status });

  return (
    <AppShell user={user}>
      <SubscriptionsListClient
        initialSubscriptions={subscriptions}
        initialStatus={status}
        userRole={user.role}
      />
    </AppShell>
  );
}
