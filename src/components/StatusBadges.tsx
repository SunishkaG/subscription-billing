import type { InvoiceStatus } from "@prisma/client";

const INVOICE_BADGE_MAP: Record<InvoiceStatus, string> = {
  DRAFT: "bg-slate-100 text-slate-700",
  ISSUED: "bg-blue-100 text-blue-700",
  PAID: "bg-emerald-100 text-emerald-700",
  VOID: "bg-zinc-200 text-zinc-600",
};

export function InvoiceStatusBadge({
  status,
  overdue = false,
}: {
  status: InvoiceStatus;
  overdue?: boolean;
}) {
  return (
    <span className="inline-flex items-center gap-1.5">
      <span
        className={`inline-flex rounded-full px-2 py-0.5 text-xs font-medium ${INVOICE_BADGE_MAP[status]}`}
      >
        {status}
      </span>
      {overdue && (
        <span className="inline-flex rounded-full bg-rose-100 px-2 py-0.5 text-xs font-semibold text-rose-700">
          OVERDUE
        </span>
      )}
    </span>
  );
}
