"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { FormEvent, useState } from "react";
import { InvoiceStatusBadge } from "@/components/StatusBadges";
import { formatDisplayCurrency } from "@/lib/decimal";
import type { SubscriptionDetail } from "@/services/subscriptions";
import type { UserOption } from "./NewSubscriptionForm";

export function SubscriptionDetailClient({
  subscription,
  currentUser,
  accountManagers,
}: {
  subscription: SubscriptionDetail;
  currentUser: UserOption;
  accountManagers: UserOption[];
}) {
  const router = useRouter();
  const isAdmin = currentUser.role === "BILLING_ADMIN";

  const [customerName, setCustomerName] = useState(subscription.customerName);
  const [billingEmail, setBillingEmail] = useState(subscription.billingEmail);
  const [planName, setPlanName] = useState(subscription.planName);
  const [billingCycle, setBillingCycle] = useState(subscription.billingCycle);
  const [price, setPrice] = useState(subscription.price);
  const [startDate, setStartDate] = useState(subscription.startDate);
  const [ownerId, setOwnerId] = useState(subscription.ownerId);

  const [selectedCollabId, setSelectedCollabId] = useState("");
  const [feedback, setFeedback] = useState<{ type: "ok" | "err"; msg: string } | null>(null);
  const [busy, setBusy] = useState(false);

  const eligibleCollaborators = accountManagers.filter(
    (u) =>
      u.role === "ACCOUNT_MANAGER" &&
      u.id !== subscription.ownerId &&
      !subscription.collaborators.some((c) => c.id === u.id),
  );

  async function handleSave(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setFeedback(null);
    try {
      const res = await fetch(`/api/subscriptions/${subscription.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          customerName,
          billingEmail,
          planName,
          billingCycle,
          price,
          startDate,
          ...(isAdmin ? { ownerId } : {}),
        }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setFeedback({ type: "err", msg: data.error ?? "Failed to update subscription" });
        return;
      }
      setFeedback({ type: "ok", msg: "Subscription updated." });
      router.refresh();
    } finally {
      setBusy(false);
    }
  }

  async function handleArchiveToggle() {
    setBusy(true);
    setFeedback(null);
    const endpoint = subscription.archivedAt
      ? `/api/subscriptions/${subscription.id}/restore`
      : `/api/subscriptions/${subscription.id}/archive`;
    try {
      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({}),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setFeedback({ type: "err", msg: data.error ?? "Action failed" });
        return;
      }
      router.refresh();
    } finally {
      setBusy(false);
    }
  }

  async function handleAddCollaborator() {
    if (!selectedCollabId) return;
    setBusy(true);
    setFeedback(null);
    try {
      const res = await fetch(`/api/subscriptions/${subscription.id}/collaborators`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userId: selectedCollabId }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setFeedback({ type: "err", msg: data.error ?? "Failed to add collaborator" });
        return;
      }
      setSelectedCollabId("");
      router.refresh();
    } finally {
      setBusy(false);
    }
  }

  async function handleRemoveCollaborator(userId: string) {
    setBusy(true);
    setFeedback(null);
    try {
      const res = await fetch(`/api/subscriptions/${subscription.id}/collaborators/${userId}`, {
        method: "DELETE",
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setFeedback({ type: "err", msg: data.error ?? "Failed to remove collaborator" });
        return;
      }
      router.refresh();
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <Link href="/subscriptions" className="text-xs text-slate-500 hover:underline">
            ← Back to Subscriptions
          </Link>
          <div className="mt-1 flex items-center gap-3">
            <h1 className="text-2xl font-semibold text-slate-900">{subscription.customerName}</h1>
            {subscription.archivedAt ? (
              <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-medium text-amber-800">
                Archived
              </span>
            ) : (
              <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-medium text-emerald-700">
                Active
              </span>
            )}
          </div>
        </div>

        {isAdmin && (
          <button
            type="button"
            disabled={busy}
            onClick={handleArchiveToggle}
            className="rounded-md border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
          >
            {subscription.archivedAt ? "Restore Subscription" : "Archive Subscription"}
          </button>
        )}
      </div>

      {feedback && (
        <div
          role="alert"
          className={`rounded-md border px-3 py-2 text-sm ${
            feedback.type === "ok"
              ? "border-emerald-200 bg-emerald-50 text-emerald-800"
              : "border-rose-200 bg-rose-50 text-rose-700"
          }`}
        >
          {feedback.msg}
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-3">
        <form
          onSubmit={handleSave}
          className="space-y-4 rounded-lg border border-slate-200 bg-white p-6 shadow-sm lg:col-span-2"
        >
          <h2 className="text-base font-semibold text-slate-900">Subscription Details</h2>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-medium text-slate-600">Customer Name</label>
              <input
                required
                value={customerName}
                onChange={(e) => setCustomerName(e.target.value)}
                className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600">Billing Email</label>
              <input
                type="email"
                required
                value={billingEmail}
                onChange={(e) => setBillingEmail(e.target.value)}
                className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600">Plan Name</label>
              <input
                required
                value={planName}
                onChange={(e) => setPlanName(e.target.value)}
                className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600">Billing Cycle</label>
              <select
                value={billingCycle}
                onChange={(e) => setBillingCycle(e.target.value as "MONTHLY" | "ANNUAL")}
                className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
              >
                <option value="MONTHLY">Monthly</option>
                <option value="ANNUAL">Annual</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600">Price</label>
              <input
                required
                value={price}
                onChange={(e) => setPrice(e.target.value)}
                className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600">Start Date</label>
              <input
                type="date"
                required
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
          </div>

          {isAdmin ? (
            <div>
              <label className="block text-xs font-medium text-slate-600">Owner</label>
              <select
                value={ownerId}
                onChange={(e) => setOwnerId(e.target.value)}
                className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
              >
                {accountManagers.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.name} ({u.email}) — {u.role}
                  </option>
                ))}
              </select>
            </div>
          ) : (
            <div className="text-xs text-slate-600">
              Owner: <span className="font-medium text-slate-900">{subscription.ownerName}</span>
            </div>
          )}

          <button
            type="submit"
            disabled={busy}
            className="rounded-md bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800 disabled:opacity-50"
          >
            Save Changes
          </button>
        </form>

        <div className="space-y-4 rounded-lg border border-slate-200 bg-white p-6 shadow-sm">
          <h2 className="text-base font-semibold text-slate-900">Collaborators</h2>
          {subscription.collaborators.length === 0 ? (
            <p className="text-sm text-slate-500">No collaborators assigned.</p>
          ) : (
            <ul className="divide-y divide-slate-100 text-sm">
              {subscription.collaborators.map((c) => (
                <li key={c.id} className="flex items-center justify-between py-2">
                  <div>
                    <div className="font-medium text-slate-900">{c.name}</div>
                    <div className="text-xs text-slate-500">{c.email}</div>
                  </div>
                  {isAdmin && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => handleRemoveCollaborator(c.id)}
                      className="text-xs font-medium text-rose-600 hover:underline"
                    >
                      Remove
                    </button>
                  )}
                </li>
              ))}
            </ul>
          )}

          {isAdmin && (
            <div className="space-y-2 border-t border-slate-100 pt-3">
              <label className="block text-xs font-medium text-slate-600">Add Collaborator</label>
              <div className="flex gap-2">
                <select
                  value={selectedCollabId}
                  onChange={(e) => setSelectedCollabId(e.target.value)}
                  className="flex-1 rounded-md border border-slate-300 px-2 py-1.5 text-sm"
                >
                  <option value="">Select manager...</option>
                  {eligibleCollaborators.map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.name}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  disabled={busy || !selectedCollabId}
                  onClick={handleAddCollaborator}
                  className="rounded-md bg-slate-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-slate-800 disabled:opacity-50"
                >
                  Add
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      <section className="space-y-3 rounded-lg border border-slate-200 bg-white p-6 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-base font-semibold text-slate-900">
            Invoices ({subscription.invoices.length})
          </h2>
          {!subscription.archivedAt && (
            <Link
              href={`/invoices/new?subscriptionId=${subscription.id}`}
              className="rounded-md bg-slate-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-slate-800"
            >
              Create Invoice
            </Link>
          )}
        </div>

        {subscription.invoices.length === 0 ? (
          <p className="text-sm text-slate-500">No invoices yet for this subscription.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200 text-sm">
              <thead className="bg-slate-50 text-left text-xs font-semibold uppercase tracking-wide text-slate-600">
                <tr>
                  <th className="px-3 py-2">Invoice #</th>
                  <th className="px-3 py-2">Period</th>
                  <th className="px-3 py-2">Amount</th>
                  <th className="px-3 py-2">Due Date</th>
                  <th className="px-3 py-2">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {subscription.invoices.map((inv) => (
                  <tr key={inv.id} className="hover:bg-slate-50">
                    <td className="px-3 py-2">
                      <Link
                        href={`/invoices/${inv.id}`}
                        className="font-medium text-slate-900 hover:underline"
                      >
                        {inv.invoiceNumber}
                      </Link>
                    </td>
                    <td className="px-3 py-2 text-slate-700">
                      {inv.periodStart} → {inv.periodEnd}
                    </td>
                    <td className="px-3 py-2 font-medium text-slate-900">
                      {formatDisplayCurrency(inv.amount)}
                    </td>
                    <td className="px-3 py-2 text-slate-700">{inv.dueDate}</td>
                    <td className="px-3 py-2">
                      <InvoiceStatusBadge status={inv.status} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
