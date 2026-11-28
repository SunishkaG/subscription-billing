import { redirect } from "next/navigation";
import { AppShell } from "@/components/AppShell";
import { NewSubscriptionForm } from "@/components/NewSubscriptionForm";
import { getSessionUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { getOverdueAlertCount } from "@/services/alerts";

export const dynamic = "force-dynamic";

export default async function NewSubscriptionPage() {
  const user = await getSessionUser();
  if (!user) {
    redirect("/login");
  }

  const [users, alertCount] = await Promise.all([
    user.role === "BILLING_ADMIN"
      ? db.user.findMany({
          select: { id: true, name: true, email: true, role: true },
          orderBy: [{ role: "desc" }, { name: "asc" }],
        })
      : Promise.resolve([user]),
    getOverdueAlertCount(user),
  ]);

  return (
    <AppShell user={user} alertCount={alertCount}>
      <NewSubscriptionForm currentUser={user} users={users} />
    </AppShell>
  );
}
