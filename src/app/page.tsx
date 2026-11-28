import { redirect } from "next/navigation";
import { AppShell } from "@/components/AppShell";
import { DashboardClient } from "@/components/DashboardClient";
import { getSessionUser } from "@/lib/auth";
import { getOverdueAlertCount } from "@/services/alerts";
import { getDashboardData } from "@/services/dashboard";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const user = await getSessionUser();
  if (!user) {
    redirect("/login");
  }

  const [dashboard, alertCount] = await Promise.all([
    getDashboardData(user),
    getOverdueAlertCount(user),
  ]);

  return (
    <AppShell user={user} alertCount={alertCount}>
      <DashboardClient data={dashboard} />
    </AppShell>
  );
}
