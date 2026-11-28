"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { FormEvent, useState } from "react";
import type { Role } from "@prisma/client";
import { InvoiceStatusBadge } from "@/components/StatusBadges";
import { formatDisplayCurrency } from "@/lib/decimal";
import type { InvoiceListQuery, InvoiceListResult } from "@/services/invoiceQueries";

export interface OwnerFilterOption {
  id: string;
  name: string;
}

export function InvoicesListClient({
  result,
  query,
  owners,
  userRole,
}: {
  result: InvoiceListResult;
  query: InvoiceListQuery;
  owners: OwnerFilterOption[];
  userRole: Role;
}) {
  const router = useRouter();
  const [q, setQ] = useState(query.q ?? "");
  const [status, setStatus] = useState(query.status ?? "");
  const [overdue, setOverdue] = useState(query.overdue ?? "");
  const [ownerId, setOwnerId] = useState(query.ownerId ?? "");
  const [sortBy, setSortBy] = useState(query.sortBy ?? "dueDate");
  const [sortDir, setSortDir] = useState(query.sortDir ?? "asc");

  function pushParams(overrides: Partial<Record<string, string>>) {
    const sp = new URLSearchParams();
    const next = {
      q,
      status,
      overdue,
      ownerId,
      sortBy,
      sortDir,
      page: "1",
      ...overrides,
    };
    for (const [k, v] of Object.entries(next)) {
      if (v && v !== "") {
        sp.set(k, v);
      }
    }
    router.push(`/invoices?${sp.toString()}`);
  }

  function handleSearchSubmit(e: FormEvent) {
    e.preventDefault();
    pushParams({ q, page: "1" });
  }

  function handleReset() {
    setQ("");
    setStatus("");
    setOverdue("");
    setOwnerId("");
    setSortBy("dueDate");
    setSortDir("asc");
    router.push("/invoices");
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-slate-900">Invoices</h1>
          <p className="text-sm text-slate-600">
            Showing {result.items.length} of {result.totalCount} matching invoice
            {result.totalCount === 1 ? "" : "s"}.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          {userRole === "BILLING_ADMIN" && (
            <a
              href="/api/invoices/export"
              download="receivables.csv"
              className="rounded-md border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Export Receivables CSV
            </a>
          )}
          <Link
            href="/invoices/new"
            className="rounded-md bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800"
          >
            New Invoice
          </Link>
        </div>
      </div>

      <form
        onSubmit={handleSearchSubmit}
        className="grid gap-3 rounded-lg border border-slate-200 bg-white p-4 shadow-sm sm:grid-cols-2 lg:grid-cols-6"
      >
        <input
          placeholder="Search customer or email..."
          value={q}
          onChange={(e) => setQ(e.target.value)}
          className="rounded-md border border-slate-300 px-3 py-2 text-sm lg:col-span-2"
        />

        <select
          aria-label="Filter by status"
          value={status}
          onChange={(e) => {
            setStatus(e.target.value);
            pushParams({ status: e.target.value, page: "1" });
          }}
          className="rounded-md border border-slate-300 px-3 py-2 text-sm"
        >
          <option value="">All Statuses</option>
          <option value="DRAFT">Draft</option>
          <option value="ISSUED">Issued</option>
          <option value="PAID">Paid</option>
          <option value="VOID">Void</option>
        </select>

        <select
          aria-label="Filter by overdue"
          value={overdue}
          onChange={(e) => {
            setOverdue(e.target.value);
            pushParams({ overdue: e.target.value, page: "1" });
          }}
          className="rounded-md border border-slate-300 px-3 py-2 text-sm"
        >
          <option value="">Overdue: Any</option>
          <option value="true">Overdue only</option>
          <option value="false">Not overdue</option>
        </select>

        <select
          aria-label="Filter by owner"
          value={ownerId}
          onChange={(e) => {
            setOwnerId(e.target.value);
            pushParams({ ownerId: e.target.value, page: "1" });
          }}
          className="rounded-md border border-slate-300 px-3 py-2 text-sm"
        >
          <option value="">All Owners</option>
          {owners.map((o) => (
            <option key={o.id} value={o.id}>
              {o.name}
            </option>
          ))}
        </select>

        <div className="flex gap-2">
          <select
            aria-label="Sort by"
            value={`${sortBy}:${sortDir}`}
            onChange={(e) => {
              const [sb, sd] = e.target.value.split(":") as [
                "dueDate" | "amount" | "status",
                "asc" | "desc",
              ];
              setSortBy(sb);
              setSortDir(sd);
              pushParams({ sortBy: sb, sortDir: sd, page: "1" });
            }}
            className="flex-1 rounded-md border border-slate-300 px-2 py-2 text-sm"
          >
            <option value="dueDate:asc">Due Date ↑</option>
            <option value="dueDate:desc">Due Date ↓</option>
            <option value="amount:desc">Amount ↓</option>
            <option value="amount:asc">Amount ↑</option>
            <option value="status:asc">Status ↑</option>
            <option value="status:desc">Status ↓</option>
          </select>
        </div>

        <div className="flex gap-2 lg:col-span-6">
          <button
            type="submit"
            className="rounded-md bg-slate-900 px-4 py-1.5 text-sm font-medium text-white hover:bg-slate-800"
          >
            Apply Search
          </button>
          <button
            type="button"
            onClick={handleReset}
            className="rounded-md border border-slate-300 bg-white px-4 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            Reset
          </button>
        </div>
      </form>

      {result.items.length === 0 ? (
        <div className="rounded-lg border border-dashed border-slate-300 bg-white p-10 text-center text-sm text-slate-500">
          No invoices match the current search and filters.
        </div>
      ) : (
        <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white shadow-sm">
          <table className="min-w-full divide-y divide-slate-200 text-sm">
            <thead className="bg-slate-50 text-left text-xs font-semibold uppercase tracking-wide text-slate-600">
              <tr>
                <th className="px-4 py-3">Invoice #</th>
                <th className="px-4 py-3">Customer</th>
                <th className="px-4 py-3">Plan</th>
                <th className="px-4 py-3">Period</th>
                <th className="px-4 py-3">Amount</th>
                <th className="px-4 py-3">Due Date</th>
                <th className="px-4 py-3">Owner</th>
                <th className="px-4 py-3">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {result.items.map((inv) => (
                <tr key={inv.id} className="hover:bg-slate-50">
                  <td className="whitespace-nowrap px-4 py-3 font-medium text-slate-900">
                    <Link href={`/invoices/${inv.id}`} className="hover:underline">
                      {inv.invoiceNumber}
                    </Link>
                  </td>
                  <td className="px-4 py-3">
                    <Link
                      href={`/subscriptions/${inv.subscriptionId}`}
                      className="font-medium text-slate-900 hover:underline"
                    >
                      {inv.customerName}
                    </Link>
                    <div className="text-xs text-slate-500">{inv.billingEmail}</div>
                  </td>
                  <td className="px-4 py-3 text-slate-700">
                    {inv.planName} ({inv.billingCycle})
                  </td>
                  <td className="px-4 py-3 text-slate-700">
                    {inv.periodStart} → {inv.periodEnd}
                  </td>
                  <td className="px-4 py-3 font-medium text-slate-900">
                    {formatDisplayCurrency(inv.amount)}
                  </td>
                  <td className="whitespace-nowrap px-4 py-3 text-slate-700">{inv.dueDate}</td>
                  <td className="px-4 py-3 text-slate-700">{inv.ownerName}</td>
                  <td className="px-4 py-3">
                    <InvoiceStatusBadge status={inv.status} overdue={inv.isOverdue} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-slate-600">
        <span>
          Page {result.page} of {result.totalPages} ({result.totalCount} total)
        </span>
        <div className="flex gap-2">
          <button
            type="button"
            disabled={result.page <= 1}
            onClick={() => pushParams({ page: String(result.page - 1) })}
            className="rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40"
          >
            Previous
          </button>
          <button
            type="button"
            disabled={result.page >= result.totalPages}
            onClick={() => pushParams({ page: String(result.page + 1) })}
            className="rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40"
          >
            Next
          </button>
        </div>
      </div>
    </div>
  );
}
