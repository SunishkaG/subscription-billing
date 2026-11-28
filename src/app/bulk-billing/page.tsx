import { redirect } from "next/navigation";
import { AppShell } from "@/components/AppShell";
import { BulkBillingClient } from "@/components/BulkBillingClient";
import { getSessionUser } from "@/lib/auth";
import { getOverdueAlertCount } from "@/services/alerts";

export const dynamic = "force-dynamic";

export default async function BulkBillingPage() {
  const user = await getSessionUser();
  if (!user) {
    redirect("/login");
  }

  const alertCount = await getOverdueAlertCount(user);

  if (user.role !== "BILLING_ADMIN") {
    return (
      <AppShell user={user} alertCount={alertCount}>
        <div className="rounded-lg border border-rose-200 bg-rose-50 p-6 text-sm text-rose-700">
          Only Billing Admins can access bulk invoice generation and receivables export.
        </div>
      </AppShell>
    );
  }

  return (
    <AppShell user={user} alertCount={alertCount}>
      <BulkBillingClient />
    </AppShell>
  );
}
