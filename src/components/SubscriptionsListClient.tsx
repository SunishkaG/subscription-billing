"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import type { Role } from "@prisma/client";
import { formatDisplayCurrency } from "@/lib/decimal";
import type { SubscriptionListItem } from "@/services/subscriptions";

export function SubscriptionsListClient({
  initialSubscriptions,
  initialStatus,
  userRole,
}: {
  initialSubscriptions: SubscriptionListItem[];
  initialStatus: "active" | "archived" | "all";
  userRole: Role;
}) {
  const router = useRouter();
  const [status, setStatus] = useState(initialStatus);

  function changeTab(next: "active" | "archived" | "all") {
    setStatus(next);
    router.push(`/subscriptions?status=${next}`);
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-slate-900">
            {userRole === "BILLING_ADMIN" ? "Subscriptions" : "My Subscriptions"}
          </h1>
          <p className="text-sm text-slate-600">
            {userRole === "BILLING_ADMIN"
              ? "All customer subscriptions across account managers."
              : "Subscriptions you own or collaborate on."}
          </p>
        </div>

        <Link
          href="/subscriptions/new"
          className="rounded-md bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800"
        >
          New Subscription
        </Link>
      </div>

      <div className="flex gap-2">
        {(["active", "archived", "all"] as const).map((tab) => (
          <button
            key={tab}
            type="button"
            onClick={() => changeTab(tab)}
            className={`rounded-md px-3 py-1.5 text-sm font-medium capitalize ${
              status === tab
                ? "bg-slate-900 text-white"
                : "border border-slate-300 bg-white text-slate-700 hover:bg-slate-50"
            }`}
          >
            {tab}
          </button>
        ))}
      </div>

      {initialSubscriptions.length === 0 ? (
        <div className="rounded-lg border border-dashed border-slate-300 bg-white p-10 text-center text-sm text-slate-500">
          No {status === "all" ? "" : `${status} `}subscriptions found.
        </div>
      ) : (
        <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white shadow-sm">
          <table className="min-w-full divide-y divide-slate-200 text-sm">
            <thead className="bg-slate-50 text-left text-xs font-semibold uppercase tracking-wide text-slate-600">
              <tr>
                <th className="px-4 py-3">Customer</th>
                <th className="px-4 py-3">Plan</th>
                <th className="px-4 py-3">Cycle</th>
                <th className="px-4 py-3">Price</th>
                <th className="px-4 py-3">Start Date</th>
                <th className="px-4 py-3">Owner</th>
                <th className="px-4 py-3">Collabs</th>
                <th className="px-4 py-3">Invoices</th>
                <th className="px-4 py-3">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {initialSubscriptions.map((sub) => (
                <tr key={sub.id} className="hover:bg-slate-50">
                  <td className="px-4 py-3">
                    <Link
                      href={`/subscriptions/${sub.id}`}
                      className="font-medium text-slate-900 hover:underline"
                    >
                      {sub.customerName}
                    </Link>
                    <div className="text-xs text-slate-500">{sub.billingEmail}</div>
                  </td>
                  <td className="px-4 py-3 text-slate-700">{sub.planName}</td>
                  <td className="px-4 py-3 text-slate-700">{sub.billingCycle}</td>
                  <td className="px-4 py-3 font-medium text-slate-900">
                    {formatDisplayCurrency(sub.price)}
                  </td>
                  <td className="px-4 py-3 text-slate-700">{sub.startDate}</td>
                  <td className="px-4 py-3 text-slate-700">{sub.ownerName}</td>
                  <td className="px-4 py-3 text-slate-700">{sub.collaboratorCount}</td>
                  <td className="px-4 py-3 text-slate-700">{sub.invoiceCount}</td>
                  <td className="px-4 py-3">
                    {sub.archivedAt ? (
                      <span className="inline-flex rounded-full bg-amber-100 px-2 py-0.5 text-xs font-medium text-amber-800">
                        Archived
                      </span>
                    ) : (
                      <span className="inline-flex rounded-full bg-emerald-100 px-2 py-0.5 text-xs font-medium text-emerald-700">
                        Active
                      </span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
