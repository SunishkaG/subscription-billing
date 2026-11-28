"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import type { Role } from "@prisma/client";
import { formatDisplayCurrency } from "@/lib/decimal";
import type { OverdueAlertItem } from "@/services/alerts";

export function AlertsClient({
  alerts,
  userRole,
}: {
  alerts: OverdueAlertItem[];
  userRole: Role;
}) {
  const router = useRouter();
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const isAdmin = userRole === "BILLING_ADMIN";

  async function handleDismiss(invoiceId: string) {
    setBusyId(invoiceId);
    setError(null);
    try {
      const res = await fetch(`/api/alerts/${invoiceId}/dismiss`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({}),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setError(data.error ?? "Failed to dismiss alert");
        return;
      }
      router.refresh();
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-xl font-semibold text-slate-900">Overdue Invoice Alerts</h1>
        <p className="text-sm text-slate-600">
          Issued invoices past their due date (IST) that have not been paid or dismissed.
        </p>
      </div>

      {error && (
        <div role="alert" className="rounded-md border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700">
          {error}
        </div>
      )}

      {alerts.length === 0 ? (
        <div className="rounded-lg border border-dashed border-slate-300 bg-white p-10 text-center text-sm text-slate-500">
          No active overdue invoice alerts.
        </div>
      ) : (
        <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white shadow-sm">
          <table className="min-w-full divide-y divide-slate-200 text-sm">
            <thead className="bg-slate-50 text-left text-xs font-semibold uppercase tracking-wide text-slate-600">
              <tr>
                <th className="px-4 py-3">Invoice #</th>
                <th className="px-4 py-3">Customer</th>
                <th className="px-4 py-3">Plan</th>
                <th className="px-4 py-3">Owner</th>
                <th className="px-4 py-3">Due Date</th>
                <th className="px-4 py-3">Days Overdue</th>
                <th className="px-4 py-3">Amount</th>
                {isAdmin && <th className="px-4 py-3 text-right">Action</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {alerts.map((alert) => (
                <tr key={alert.invoiceId} className="hover:bg-slate-50">
                  <td className="px-4 py-3 font-medium text-slate-900">
                    <Link href={`/invoices/${alert.invoiceId}`} className="hover:underline">
                      {alert.invoiceNumber}
                    </Link>
                  </td>
                  <td className="px-4 py-3">
                    <Link
                      href={`/subscriptions/${alert.subscriptionId}`}
                      className="font-medium text-slate-900 hover:underline"
                    >
                      {alert.customerName}
                    </Link>
                    <div className="text-xs text-slate-500">{alert.billingEmail}</div>
                  </td>
                  <td className="px-4 py-3 text-slate-700">{alert.planName}</td>
                  <td className="px-4 py-3 text-slate-700">{alert.ownerName}</td>
                  <td className="whitespace-nowrap px-4 py-3 font-medium text-rose-700">{alert.dueDate}</td>
                  <td className="whitespace-nowrap px-4 py-3">
                    <span className="inline-flex whitespace-nowrap rounded-full bg-rose-100 px-2 py-0.5 text-xs font-semibold text-rose-700">
                      {alert.daysOverdue}d overdue
                    </span>
                  </td>
                  <td className="px-4 py-3 font-medium text-slate-900">
                    {formatDisplayCurrency(alert.amount)}
                  </td>
                  {isAdmin && (
                    <td className="px-4 py-3 text-right">
                      <button
                        type="button"
                        disabled={busyId === alert.invoiceId}
                        onClick={() => handleDismiss(alert.invoiceId)}
                        className="rounded-md border border-slate-300 bg-white px-3 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                      >
                        {busyId === alert.invoiceId ? "Dismissing..." : "Dismiss"}
                      </button>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
