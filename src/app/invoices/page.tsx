import { redirect } from "next/navigation";
import { AppShell } from "@/components/AppShell";
import { InvoicesListClient } from "@/components/InvoicesListClient";
import { getSessionUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { getOverdueAlertCount } from "@/services/alerts";
import { parseInvoiceListParams, queryInvoices } from "@/services/invoiceQueries";

export const dynamic = "force-dynamic";

export default async function InvoicesPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const user = await getSessionUser();
  if (!user) {
    redirect("/login");
  }

  const rawParams = await searchParams;
  const flat: Record<string, string | undefined> = {};
  for (const [k, v] of Object.entries(rawParams)) {
    flat[k] = Array.isArray(v) ? v[0] : v;
  }

  const query = parseInvoiceListParams(flat);
  const [result, owners, alertCount] = await Promise.all([
    queryInvoices(user, query),
    db.user.findMany({
      select: { id: true, name: true },
      orderBy: { name: "asc" },
    }),
    getOverdueAlertCount(user),
  ]);

  return (
    <AppShell user={user} alertCount={alertCount}>
      <InvoicesListClient
        result={result}
        query={query}
        owners={owners}
        userRole={user.role}
      />
    </AppShell>
  );
}
