import { redirect } from "next/navigation";
import { AppShell } from "@/components/AppShell";
import { AlertsClient } from "@/components/AlertsClient";
import { getSessionUser } from "@/lib/auth";
import { listOverdueAlerts } from "@/services/alerts";

export const dynamic = "force-dynamic";

export default async function AlertsPage() {
  const user = await getSessionUser();
  if (!user) {
    redirect("/login");
  }

  const alerts = await listOverdueAlerts(user);

  return (
    <AppShell user={user} alertCount={alerts.length}>
      <AlertsClient alerts={alerts} userRole={user.role} />
    </AppShell>
  );
}
