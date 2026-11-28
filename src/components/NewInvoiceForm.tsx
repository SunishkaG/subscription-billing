"use client";

import { useRouter } from "next/navigation";
import { FormEvent, useState } from "react";
import { getTodayIstDateString } from "@/lib/timezone";

export interface SubscriptionOption {
  id: string;
  customerName: string;
  planName: string;
  price: string;
  billingCycle: "MONTHLY" | "ANNUAL";
}

function addDaysIso(isoDate: string, days: number): string {
  const [y, m, d] = isoDate.split("-").map(Number);
  const dt = new Date(Date.UTC(y ?? 2026, (m ?? 1) - 1, (d ?? 1) + days));
  return dt.toISOString().slice(0, 10);
}

export function NewInvoiceForm({
  subscriptions,
  initialSubscriptionId,
}: {
  subscriptions: SubscriptionOption[];
  initialSubscriptionId?: string;
}) {
  const router = useRouter();
  const initialSub =
    subscriptions.find((s) => s.id === initialSubscriptionId) ?? subscriptions[0];

  const today = getTodayIstDateString();
  const [subscriptionId, setSubscriptionId] = useState(initialSub?.id ?? "");
  const [periodStart, setPeriodStart] = useState(today);
  const [periodEnd, setPeriodEnd] = useState(addDaysIso(today, 29));
  const [amount, setAmount] = useState(initialSub?.price ?? "");
  const [dueDate, setDueDate] = useState(addDaysIso(today, 14));
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  function handleSubscriptionChange(nextId: string) {
    setSubscriptionId(nextId);
    const found = subscriptions.find((s) => s.id === nextId);
    if (found) {
      setAmount(found.price);
    }
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setSaving(true);
    try {
      const res = await fetch("/api/invoices", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          subscriptionId,
          periodStart,
          periodEnd,
          amount,
          dueDate,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        error?: string;
        invoice?: { id: string };
      };
      if (!res.ok || !data.invoice) {
        setError(data.error ?? "Failed to create invoice");
        return;
      }
      router.push(`/invoices/${data.invoice.id}`);
      router.refresh();
    } catch {
      setError("Network error while creating invoice");
    } finally {
      setSaving(false);
    }
  }

  if (subscriptions.length === 0) {
    return (
      <div className="rounded-lg border border-dashed border-slate-300 bg-white p-8 text-sm text-slate-600">
        No active subscriptions are available to invoice.
      </div>
    );
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="max-w-2xl space-y-4 rounded-lg border border-slate-200 bg-white p-6 shadow-sm"
    >
      <h1 className="text-xl font-semibold text-slate-900">Create Draft Invoice</h1>

      {error && (
        <div role="alert" className="rounded-md border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700">
          {error}
        </div>
      )}

      <div>
        <label htmlFor="subscriptionId" className="block text-sm font-medium text-slate-700">
          Active Subscription
        </label>
        <select
          id="subscriptionId"
          value={subscriptionId}
          onChange={(e) => handleSubscriptionChange(e.target.value)}
          className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
        >
          {subscriptions.map((s) => (
            <option key={s.id} value={s.id}>
              {s.customerName} — {s.planName} ({s.billingCycle})
            </option>
          ))}
        </select>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="periodStart" className="block text-sm font-medium text-slate-700">
            Period Start
          </label>
          <input
            id="periodStart"
            type="date"
            required
            value={periodStart}
            onChange={(e) => setPeriodStart(e.target.value)}
            className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
          />
        </div>
        <div>
          <label htmlFor="periodEnd" className="block text-sm font-medium text-slate-700">
            Period End
          </label>
          <input
            id="periodEnd"
            type="date"
            required
            value={periodEnd}
            onChange={(e) => setPeriodEnd(e.target.value)}
            className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
          />
        </div>
        <div>
          <label htmlFor="amount" className="block text-sm font-medium text-slate-700">
            Amount
          </label>
          <input
            id="amount"
            required
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
          />
        </div>
        <div>
          <label htmlFor="dueDate" className="block text-sm font-medium text-slate-700">
            Due Date
          </label>
          <input
            id="dueDate"
            type="date"
            required
            value={dueDate}
            onChange={(e) => setDueDate(e.target.value)}
            className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
          />
        </div>
      </div>

      <div className="flex gap-3 pt-2">
        <button
          type="submit"
          disabled={saving}
          className="rounded-md bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800 disabled:opacity-50"
        >
          {saving ? "Creating..." : "Create Draft Invoice"}
        </button>
        <button
          type="button"
          onClick={() => router.back()}
          className="rounded-md border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
        >
          Cancel
        </button>
      </div>
    </form>
  );
}
