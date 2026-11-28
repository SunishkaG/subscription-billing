"use client";

import Link from "next/link";
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { InvoiceStatusBadge } from "@/components/StatusBadges";
import { formatDisplayCurrency } from "@/lib/decimal";
import type { DashboardData } from "@/services/dashboard";

export function DashboardClient({ data }: { data: DashboardData }) {
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-xl font-semibold text-slate-900">Billing Dashboard</h1>
          <p className="text-xs text-slate-500">
            Business date: {data.todayIst} (Asia/Kolkata) • Month starting {data.monthStartIst}
          </p>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-lg border border-slate-200 bg-white p-5 shadow-sm">
          <div className="text-xs font-medium uppercase tracking-wide text-slate-500">
            Issued This Month
          </div>
          <div className="mt-2 text-2xl font-semibold text-slate-900">
            {data.headlines.issuedThisMonthCount}
          </div>
          <div className="mt-1 text-xs text-slate-500">Non-void invoices issued in IST month</div>
        </div>

        <div className="rounded-lg border border-slate-200 bg-white p-5 shadow-sm">
          <div className="text-xs font-medium uppercase tracking-wide text-slate-500">
            Revenue Collected (Month)
          </div>
          <div className="mt-2 text-2xl font-semibold text-emerald-700">
            {formatDisplayCurrency(data.headlines.revenueCollectedThisMonth)}
          </div>
          <div className="mt-1 text-xs text-slate-500">
            Credit notes this month: {formatDisplayCurrency(data.headlines.creditNotesThisMonth)}
          </div>
        </div>

        <div className="rounded-lg border border-slate-200 bg-white p-5 shadow-sm">
          <div className="text-xs font-medium uppercase tracking-wide text-slate-500">
            Open Receivables
          </div>
          <div className="mt-2 text-2xl font-semibold text-slate-900">
            {formatDisplayCurrency(data.headlines.receivablesTotal)}
          </div>
          <div className="mt-1 text-xs text-slate-500">Total across Issued invoices</div>
        </div>

        <Link
          href="/invoices?overdue=true"
          className="rounded-lg border border-rose-200 bg-rose-50/50 p-5 shadow-sm transition hover:bg-rose-50"
        >
          <div className="text-xs font-medium uppercase tracking-wide text-rose-700">
            Invoices Overdue
          </div>
          <div className="mt-2 text-2xl font-semibold text-rose-700">
            {data.headlines.overdueCount}
          </div>
          <div className="mt-1 text-xs text-rose-600">View overdue invoices →</div>
        </Link>
      </div>

      <section className="rounded-lg border border-slate-200 bg-white p-6 shadow-sm">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Revenue Collected — Last 8 Weeks
            </h2>
            <p className="text-xs text-slate-500">
              Gross payments grouped by Monday-start week in Asia/Kolkata
            </p>
          </div>
        </div>

        <div className="h-64 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={data.weeklyRevenue} margin={{ top: 8, right: 12, left: 8, bottom: 4 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
              <XAxis dataKey="label" tick={{ fontSize: 12, fill: "#475569" }} />
              <YAxis tick={{ fontSize: 12, fill: "#475569" }} />
              <Tooltip
                formatter={(value) => [formatDisplayCurrency(String(value ?? "0")), "Revenue"]}
                labelFormatter={(label) => `Week of ${label}`}
              />
              <Bar dataKey="revenueNumber" fill="#0f172a" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </section>

      <div className="grid gap-6 lg:grid-cols-2">
        <section className="rounded-lg border border-slate-200 bg-white p-6 shadow-sm">
          <h2 className="mb-3 text-base font-semibold text-slate-900">Breakdown by Status</h2>
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200 text-sm">
              <thead className="bg-slate-50 text-left text-xs font-semibold uppercase tracking-wide text-slate-600">
                <tr>
                  <th className="px-3 py-2">Status</th>
                  <th className="px-3 py-2 text-right">Count</th>
                  <th className="px-3 py-2 text-right">Amount</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {data.byStatus.map((row) => (
                  <tr key={row.status}>
                    <td className="px-3 py-2">
                      <Link href={`/invoices?status=${row.status}`}>
                        <InvoiceStatusBadge status={row.status} />
                      </Link>
                    </td>
                    <td className="px-3 py-2 text-right text-slate-700">{row.count}</td>
                    <td className="px-3 py-2 text-right font-medium text-slate-900">
                      {formatDisplayCurrency(row.total)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <section className="rounded-lg border border-slate-200 bg-white p-6 shadow-sm">
          <h2 className="mb-3 text-base font-semibold text-slate-900">
            Breakdown by Plan (Non-Void)
          </h2>
          {data.byPlan.length === 0 ? (
            <p className="text-sm text-slate-500">No non-void invoices yet.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-slate-200 text-sm">
                <thead className="bg-slate-50 text-left text-xs font-semibold uppercase tracking-wide text-slate-600">
                  <tr>
                    <th className="px-3 py-2">Plan</th>
                    <th className="px-3 py-2 text-right">Invoices</th>
                    <th className="px-3 py-2 text-right">Total</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {data.byPlan.map((row) => (
                    <tr key={row.planName}>
                      <td className="px-3 py-2 font-medium text-slate-900">{row.planName}</td>
                      <td className="px-3 py-2 text-right text-slate-700">{row.count}</td>
                      <td className="px-3 py-2 text-right font-medium text-slate-900">
                        {formatDisplayCurrency(row.total)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
