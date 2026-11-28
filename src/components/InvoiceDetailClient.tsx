"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { FormEvent, useState } from "react";
import type { Role } from "@prisma/client";
import { InvoiceStatusBadge } from "@/components/StatusBadges";
import { formatDisplayCurrency } from "@/lib/decimal";
import type { InvoiceDetailDto } from "@/services/invoiceLifecycle";

export function InvoiceDetailClient({
  invoice,
  userRole,
}: {
  invoice: InvoiceDetailDto;
  userRole: Role;
}) {
  const router = useRouter();
  const isAdmin = userRole === "BILLING_ADMIN";
  const isDraft = invoice.status === "DRAFT";
  const isIssued = invoice.status === "ISSUED";
  const isPaid = invoice.status === "PAID";
  const isVoid = invoice.status === "VOID";

  const [periodStart, setPeriodStart] = useState(invoice.periodStart);
  const [periodEnd, setPeriodEnd] = useState(invoice.periodEnd);
  const [amount, setAmount] = useState(invoice.amount);
  const [dueDate, setDueDate] = useState(invoice.dueDate);

  const [voidReason, setVoidReason] = useState("");
  const [creditAmount, setCreditAmount] = useState("");
  const [creditReason, setCreditReason] = useState("");
  const [noteText, setNoteText] = useState("");

  const [feedback, setFeedback] = useState<{ type: "ok" | "err"; msg: string } | null>(null);
  const [busy, setBusy] = useState(false);

  async function postJson(url: string, body: unknown, okMsg: string) {
    setBusy(true);
    setFeedback(null);
    try {
      const res = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setFeedback({ type: "err", msg: data.error ?? "Action failed" });
        return false;
      }
      setFeedback({ type: "ok", msg: okMsg });
      router.refresh();
      return true;
    } finally {
      setBusy(false);
    }
  }

  async function handleSaveEdits(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setFeedback(null);
    try {
      const body = isDraft
        ? { periodStart, periodEnd, amount, dueDate }
        : { dueDate };
      const res = await fetch(`/api/invoices/${invoice.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setFeedback({ type: "err", msg: data.error ?? "Failed to save invoice" });
        return;
      }
      setFeedback({ type: "ok", msg: "Invoice updated." });
      router.refresh();
    } finally {
      setBusy(false);
    }
  }

  async function handleVoid(e: FormEvent) {
    e.preventDefault();
    const ok = await postJson(
      `/api/invoices/${invoice.id}/void`,
      { reason: voidReason },
      "Invoice marked Void.",
    );
    if (ok) setVoidReason("");
  }

  async function handleIssueCreditNote(e: FormEvent) {
    e.preventDefault();
    const ok = await postJson(
      `/api/invoices/${invoice.id}/credit-notes`,
      { amount: creditAmount, reason: creditReason },
      "Credit note issued.",
    );
    if (ok) {
      setCreditAmount("");
      setCreditReason("");
    }
  }

  async function handleAddNote(e: FormEvent) {
    e.preventDefault();
    const ok = await postJson(
      `/api/invoices/${invoice.id}/notes`,
      { note: noteText },
      "Note added to timeline.",
    );
    if (ok) setNoteText("");
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <Link href="/invoices" className="text-xs text-slate-500 hover:underline">
            ← Back to Invoices
          </Link>
          <div className="mt-1 flex flex-wrap items-center gap-3">
            <h1 className="text-2xl font-semibold text-slate-900">{invoice.invoiceNumber}</h1>
            <InvoiceStatusBadge status={invoice.status} overdue={invoice.isOverdue} />
          </div>
          <p className="mt-1 text-sm text-slate-600">
            Subscription:{" "}
            <Link
              href={`/subscriptions/${invoice.subscriptionId}`}
              className="font-medium text-slate-900 hover:underline"
            >
              {invoice.customerName}
            </Link>{" "}
            ({invoice.billingEmail}) • {invoice.planName} ({invoice.billingCycle}) • Owner:{" "}
            {invoice.ownerName}
          </p>
        </div>

        {isAdmin && (isDraft || isIssued) && (
          <div className="flex flex-wrap gap-2">
            {isDraft && (
              <button
                type="button"
                disabled={busy}
                onClick={() => postJson(`/api/invoices/${invoice.id}/issue`, {}, "Invoice issued.")}
                className="rounded-md bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-50"
              >
                Issue Invoice
              </button>
            )}
            {isIssued && (
              <button
                type="button"
                disabled={busy}
                onClick={() => postJson(`/api/invoices/${invoice.id}/pay`, {}, "Invoice marked Paid.")}
                className="rounded-md bg-emerald-600 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-700 disabled:opacity-50"
              >
                Mark Paid
              </button>
            )}
          </div>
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
          onSubmit={handleSaveEdits}
          className="space-y-4 rounded-lg border border-slate-200 bg-white p-6 shadow-sm lg:col-span-2"
        >
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold text-slate-900">Invoice Terms</h2>
            <span className="text-sm font-semibold text-slate-900">
              {formatDisplayCurrency(invoice.amount)}
            </span>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-medium text-slate-600">Period Start</label>
              <input
                type="date"
                disabled={!isDraft || busy}
                value={periodStart}
                onChange={(e) => setPeriodStart(e.target.value)}
                className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm disabled:bg-slate-100"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600">Period End</label>
              <input
                type="date"
                disabled={!isDraft || busy}
                value={periodEnd}
                onChange={(e) => setPeriodEnd(e.target.value)}
                className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm disabled:bg-slate-100"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600">Amount</label>
              <input
                disabled={!isDraft || busy}
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm disabled:bg-slate-100"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600">Due Date</label>
              <input
                type="date"
                disabled={isPaid || isVoid || busy}
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
                className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm disabled:bg-slate-100"
              />
            </div>
          </div>

          {isVoid && invoice.voidReason && (
            <div className="rounded-md border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-700">
              <span className="font-medium">Void reason:</span> {invoice.voidReason}
            </div>
          )}

          {isPaid && (
            <p className="text-xs text-slate-500">
              Paid invoices are immutable. Issue a credit note below for corrections.
            </p>
          )}

          {(isDraft || isIssued) && (
            <button
              type="submit"
              disabled={busy}
              className="rounded-md bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800 disabled:opacity-50"
            >
              {isDraft ? "Save Draft" : "Update Due Date"}
            </button>
          )}
        </form>

        <div className="space-y-4">
          {isAdmin && (isDraft || isIssued) && (
            <form
              onSubmit={handleVoid}
              className="space-y-3 rounded-lg border border-rose-200 bg-white p-5 shadow-sm"
            >
              <h2 className="text-sm font-semibold text-rose-800">Void Invoice</h2>
              <input
                required
                placeholder="Reason for voiding..."
                value={voidReason}
                onChange={(e) => setVoidReason(e.target.value)}
                className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
              />
              <button
                type="submit"
                disabled={busy}
                className="w-full rounded-md bg-rose-600 px-3 py-2 text-sm font-medium text-white hover:bg-rose-700 disabled:opacity-50"
              >
                Void Invoice
              </button>
            </form>
          )}

          <div className="space-y-3 rounded-lg border border-slate-200 bg-white p-5 shadow-sm">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-slate-900">Credit Notes</h2>
              <span className="text-xs text-slate-600">
                Total: {formatDisplayCurrency(invoice.creditNotesTotal)}
              </span>
            </div>

            {invoice.creditNotes.length === 0 ? (
              <p className="text-xs text-slate-500">No credit notes issued.</p>
            ) : (
              <ul className="divide-y divide-slate-100 text-xs">
                {invoice.creditNotes.map((cn) => (
                  <li key={cn.id} className="py-2">
                    <div className="flex justify-between font-medium text-slate-900">
                      <span>{formatDisplayCurrency(cn.amount)}</span>
                      <span className="text-slate-500">{cn.issuedByName}</span>
                    </div>
                    <div className="mt-0.5 text-slate-600">{cn.reason}</div>
                  </li>
                ))}
              </ul>
            )}

            {isAdmin && isPaid && (
              <form onSubmit={handleIssueCreditNote} className="space-y-2 border-t border-slate-100 pt-3">
                <div className="text-xs font-medium text-slate-700">Issue Credit Note</div>
                <input
                  required
                  placeholder="Amount (e.g. 50.00)"
                  value={creditAmount}
                  onChange={(e) => setCreditAmount(e.target.value)}
                  className="w-full rounded-md border border-slate-300 px-2.5 py-1.5 text-sm"
                />
                <input
                  required
                  placeholder="Reason..."
                  value={creditReason}
                  onChange={(e) => setCreditReason(e.target.value)}
                  className="w-full rounded-md border border-slate-300 px-2.5 py-1.5 text-sm"
                />
                <button
                  type="submit"
                  disabled={busy}
                  className="w-full rounded-md bg-slate-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-slate-800 disabled:opacity-50"
                >
                  Issue Credit Note
                </button>
              </form>
            )}
          </div>
        </div>
      </div>

      <section className="space-y-4 rounded-lg border border-slate-200 bg-white p-6 shadow-sm">
        <h2 className="text-base font-semibold text-slate-900">
          Immutable Timeline ({invoice.timeline.length})
        </h2>

        <form onSubmit={handleAddNote} className="flex flex-col gap-2 sm:flex-row">
          <input
            required
            placeholder="Add an internal note to the invoice timeline..."
            value={noteText}
            onChange={(e) => setNoteText(e.target.value)}
            className="flex-1 rounded-md border border-slate-300 px-3 py-2 text-sm"
          />
          <button
            type="submit"
            disabled={busy}
            className="rounded-md bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800 disabled:opacity-50"
          >
            Add Note
          </button>
        </form>

        <ol className="space-y-3 border-l-2 border-slate-200 pl-4 text-sm">
          {invoice.timeline.map((ev) => (
            <li key={ev.id} className="relative">
              <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                <span className="font-semibold text-slate-800">{ev.eventType}</span>
                <span>by {ev.actorName}</span>
                <span>• {new Date(ev.createdAt).toLocaleString()}</span>
              </div>
              {ev.oldStatus && ev.newStatus && (
                <div className="mt-0.5 text-slate-800">
                  Status: <span className="font-medium">{ev.oldStatus}</span> →{" "}
                  <span className="font-medium">{ev.newStatus}</span>
                </div>
              )}
              {ev.creditNoteAmount && (
                <div className="mt-0.5 text-slate-800">
                  Credit note{" "}
                  <span className="font-medium">{formatDisplayCurrency(ev.creditNoteAmount)}</span>
                  {ev.creditNoteReason ? ` — ${ev.creditNoteReason}` : ""}
                </div>
              )}
              {ev.note && <div className="mt-0.5 text-slate-700">{ev.note}</div>}
            </li>
          ))}
        </ol>
      </section>
    </div>
  );
}
