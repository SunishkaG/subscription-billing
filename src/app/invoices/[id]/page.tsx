import { notFound, redirect } from "next/navigation";
import { z } from "zod";
import { AppShell } from "@/components/AppShell";
import { InvoiceDetailClient } from "@/components/InvoiceDetailClient";
import { getSessionUser } from "@/lib/auth";
import { ForbiddenError, NotFoundError } from "@/lib/errors";
import { getOverdueAlertCount } from "@/services/alerts";
import { getInvoiceDetail } from "@/services/invoiceLifecycle";

export const dynamic = "force-dynamic";

export default async function InvoiceDetailPage({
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

  let invoice;
  try {
    invoice = await getInvoiceDetail(user, id);
  } catch (error) {
    if (error instanceof NotFoundError) {
      notFound();
    }
    if (error instanceof ForbiddenError) {
      return (
        <AppShell user={user}>
          <div className="rounded-lg border border-rose-200 bg-rose-50 p-6 text-sm text-rose-700">
            You do not have permission to view this invoice.
          </div>
        </AppShell>
      );
    }
    throw error;
  }

  const alertCount = await getOverdueAlertCount(user);

  return (
    <AppShell user={user} alertCount={alertCount}>
      <InvoiceDetailClient invoice={invoice} userRole={user.role} />
    </AppShell>
  );
}
