import Link from "next/link";

export default function HomePage() {
  return (
    <main className="mx-auto max-w-3xl px-6 py-16">
      <div className="rounded-lg border border-slate-200 bg-white p-8 shadow-sm">
        <h1 className="text-2xl font-semibold text-slate-900">Subscription Billing</h1>
        <p className="mt-2 text-sm text-slate-600">
          Phase 1 skeleton deployment is live. Database schema, migrations, and health check are
          active.
        </p>
        <div className="mt-6 flex items-center gap-4 text-sm">
          <Link
            href="/api/health"
            className="rounded-md bg-slate-900 px-4 py-2 font-medium text-white hover:bg-slate-800"
          >
            Check /api/health
          </Link>
        </div>
      </div>
    </main>
  );
}
