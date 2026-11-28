import { redirect } from "next/navigation";
import { AppShell } from "@/components/AppShell";
import { NewInvoiceForm } from "@/components/NewInvoiceForm";
import { getSessionUser } from "@/lib/auth";
import { listSubscriptions } from "@/services/subscriptions";

export const dynamic = "force-dynamic";

export default async function NewInvoicePage({
  searchParams,
}: {
  searchParams: Promise<{ subscriptionId?: string }>;
}) {
  const user = await getSessionUser();
  if (!user) {
    redirect("/login");
  }

  const params = await searchParams;
  const activeSubs = await listSubscriptions(user, { status: "active" });

  return (
    <AppShell user={user}>
      <NewInvoiceForm
        subscriptions={activeSubs.map((s) => ({
          id: s.id,
          customerName: s.customerName,
          planName: s.planName,
          price: s.price,
          billingCycle: s.billingCycle,
        }))}
        initialSubscriptionId={params.subscriptionId}
      />
    </AppShell>
  );
}
