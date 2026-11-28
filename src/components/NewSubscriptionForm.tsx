"use client";

import { useRouter } from "next/navigation";
import { FormEvent, useState } from "react";
import type { Role } from "@prisma/client";
import { getTodayIstDateString } from "@/lib/timezone";

export interface UserOption {
  id: string;
  name: string;
  email: string;
  role: Role;
}

export function NewSubscriptionForm({
  currentUser,
  users,
}: {
  currentUser: UserOption;
  users: UserOption[];
}) {
  const router = useRouter();
  const [customerName, setCustomerName] = useState("");
  const [billingEmail, setBillingEmail] = useState("");
  const [planName, setPlanName] = useState("");
  const [billingCycle, setBillingCycle] = useState<"MONTHLY" | "ANNUAL">("MONTHLY");
  const [price, setPrice] = useState("");
  const [startDate, setStartDate] = useState(getTodayIstDateString());
  const [ownerId, setOwnerId] = useState(
    users.find((u) => u.role === "ACCOUNT_MANAGER")?.id ?? currentUser.id,
  );
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setSaving(true);
    try {
      const res = await fetch("/api/subscriptions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          customerName,
          billingEmail,
          planName,
          billingCycle,
          price,
          startDate,
          ...(currentUser.role === "BILLING_ADMIN" ? { ownerId } : {}),
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        error?: string;
        subscription?: { id: string };
      };
      if (!res.ok || !data.subscription) {
        setError(data.error ?? "Failed to create subscription");
        return;
      }
      router.push(`/subscriptions/${data.subscription.id}`);
      router.refresh();
    } catch {
      setError("Network error creating subscription");
    } finally {
      setSaving(false);
    }
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="max-w-2xl space-y-4 rounded-lg border border-slate-200 bg-white p-6 shadow-sm"
    >
      <h1 className="text-xl font-semibold text-slate-900">New Subscription</h1>

      {error && (
        <div role="alert" className="rounded-md border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700">
          {error}
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="customerName" className="block text-sm font-medium text-slate-700">
            Customer Name
          </label>
          <input
            id="customerName"
            required
            value={customerName}
            onChange={(e) => setCustomerName(e.target.value)}
            className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
          />
        </div>

        <div>
          <label htmlFor="billingEmail" className="block text-sm font-medium text-slate-700">
            Billing Email
          </label>
          <input
            id="billingEmail"
            type="email"
            required
            value={billingEmail}
            onChange={(e) => setBillingEmail(e.target.value)}
            className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
          />
        </div>

        <div>
          <label htmlFor="planName" className="block text-sm font-medium text-slate-700">
            Plan Name
          </label>
          <input
            id="planName"
            required
            value={planName}
            onChange={(e) => setPlanName(e.target.value)}
            className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
          />
        </div>

        <div>
          <label htmlFor="billingCycle" className="block text-sm font-medium text-slate-700">
            Billing Cycle
          </label>
          <select
            id="billingCycle"
            value={billingCycle}
            onChange={(e) => setBillingCycle(e.target.value as "MONTHLY" | "ANNUAL")}
            className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
          >
            <option value="MONTHLY">Monthly</option>
            <option value="ANNUAL">Annual</option>
          </select>
        </div>

        <div>
          <label htmlFor="price" className="block text-sm font-medium text-slate-700">
            Price (exact decimal)
          </label>
          <input
            id="price"
            required
            placeholder="4999.00"
            value={price}
            onChange={(e) => setPrice(e.target.value)}
            className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
          />
        </div>

        <div>
          <label htmlFor="startDate" className="block text-sm font-medium text-slate-700">
            Start Date
          </label>
          <input
            id="startDate"
            type="date"
            required
            value={startDate}
            onChange={(e) => setStartDate(e.target.value)}
            className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
          />
        </div>
      </div>

      {currentUser.role === "BILLING_ADMIN" && (
        <div>
          <label htmlFor="ownerId" className="block text-sm font-medium text-slate-700">
            Owning Account Manager
          </label>
          <select
            id="ownerId"
            value={ownerId}
            onChange={(e) => setOwnerId(e.target.value)}
            className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
          >
            {users.map((u) => (
              <option key={u.id} value={u.id}>
                {u.name} ({u.email}) — {u.role}
              </option>
            ))}
          </select>
        </div>
      )}

      <div className="flex gap-3 pt-2">
        <button
          type="submit"
          disabled={saving}
          className="rounded-md bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800 disabled:opacity-50"
        >
          {saving ? "Creating..." : "Create Subscription"}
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
