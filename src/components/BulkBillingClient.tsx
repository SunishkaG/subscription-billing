"use client";

import Link from "next/link";
import { useState } from "react";
import { formatDisplayCurrency } from "@/lib/decimal";
import type { BulkGenerationReport } from "@/services/bulkBilling";

export function BulkBillingClient() {
  const [report, setReport] = useState<BulkGenerationReport | null>(null);
  const [running, setRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleRun() {
    setRunning(true);
    setError(null);
    try {
      const res = await fetch("/api/invoices/bulk-generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({}),
      });
      const data = (await res.json().catch(() => ({}))) as BulkGenerationReport & {
        error?: string;
      };
      if (!res.ok) {
        setError(data.error ?? "Bulk generation failed");
        return;
      }
      setReport(data);
    } catch {
      setError("Network error running bulk generation");
    } finally {
      setRunning(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-slate-900">Bulk Billing & Export</h1>
          <p className="text-sm text-slate-600">
            Generate Draft invoices for every active subscription&apos;s current billing period (IST),
            or export Issued receivables to CSV.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <a
            href="/api/invoices/export"
            download="receivables.csv"
            className="rounded-md border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            Export Receivables CSV
          </a>
          <button
            type="button"
            disabled={running}
            onClick={handleRun}
            className="rounded-md bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800 disabled:opacity-50"
          >
            {running ? "Generating..." : "Generate Current Period Invoices"}
          </button>
        </div>
      </div>

      {error && (
        <div role="alert" className="rounded-md border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700">
          {error}
        </div>
      )}

      {report && (
        <div className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-4">
            <div className="rounded-lg border border-slate-200 bg-white p-4">
              <div className="text-xs text-slate-500">Active Subscriptions</div>
              <div className="mt-1 text-2xl font-semibold text-slate-900">{report.summary.total}</div>
            </div>
            <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-4">
              <div className="text-xs text-emerald-700">Generated</div>
              <div className="mt-1 text-2xl font-semibold text-emerald-900">
                {report.summary.generated}
              </div>
            </div>
            <div className="rounded-lg border border-slate-200 bg-white p-4">
              <div className="text-xs text-slate-500">Skipped</div>
              <div className="mt-1 text-2xl font-semibold text-slate-900">
                {report.summary.skipped}
              </div>
            </div>
            <div className="rounded-lg border border-rose-200 bg-rose-50 p-4">
              <div className="text-xs text-rose-700">Failed</div>
              <div className="mt-1 text-2xl font-semibold text-rose-900">{report.summary.failed}</div>
            </div>
          </div>

          <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white shadow-sm">
            <table className="min-w-full divide-y divide-slate-200 text-sm">
              <thead className="bg-slate-50 text-left text-xs font-semibold uppercase tracking-wide text-slate-600">
                <tr>
                  <th className="px-4 py-3">Customer</th>
                  <th className="px-4 py-3">Plan</th>
                  <th className="px-4 py-3">Outcome</th>
                  <th className="px-4 py-3">Invoice</th>
                  <th className="px-4 py-3">Period / Amount</th>
                  <th className="px-4 py-3">Details</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {report.results.map((item) => (
                  <tr key={item.subscriptionId} className="hover:bg-slate-50">
                    <td className="px-4 py-3 font-medium text-slate-900">
                      <Link href={`/subscriptions/${item.subscriptionId}`} className="hover:underline">
                        {item.customerName}
                      </Link>
                    </td>
                    <td className="px-4 py-3 text-slate-700">{item.planName}</td>
                    <td className="px-4 py-3">
                      <span
                        className={`inline-flex rounded-full px-2 py-0.5 text-xs font-semibold uppercase ${
                          item.outcome === "generated"
                            ? "bg-emerald-100 text-emerald-800"
                            : item.outcome === "skipped"
                              ? "bg-slate-100 text-slate-700"
                              : "bg-rose-100 text-rose-700"
                        }`}
                      >
                        {item.outcome}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      {item.invoiceId && item.invoiceNumber ? (
                        <Link
                          href={`/invoices/${item.invoiceId}`}
                          className="font-medium text-slate-900 hover:underline"
                        >
                          {item.invoiceNumber}
                        </Link>
                      ) : (
                        <span className="text-slate-400">—</span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-slate-700">
                      {item.periodStart && item.periodEnd ? (
                        <div>
                          {item.periodStart} → {item.periodEnd}
                          {item.amount ? ` (${formatDisplayCurrency(item.amount)})` : ""}
                        </div>
                      ) : (
                        <span className="text-slate-400">—</span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-slate-600">{item.reason}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
