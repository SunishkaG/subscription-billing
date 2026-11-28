# Decisions

Log the decisions that actually shaped this codebase — the ones where a real alternative existed and
you picked one. At least five entries. For each: what you chose, what you rejected, and why. At least
one entry must be a decision you later reversed — say what changed your mind.

## Decision 1: Unified Next.js App Router Deployment on Vercel + Supabase PostgreSQL

- **Chose:** Single Next.js (App Router, strict TypeScript) deployment on Vercel handling both UI and REST-style API Route Handlers, backed by Prisma + Supabase PostgreSQL (pooled URL at runtime, direct URL for migrations).
- **Rejected:** Splitting backend API (Express/Fastify on Render) from frontend (Vercel) as suggested as one option in `README.md`.
- **Why:** Eliminates cross-origin cookie/CORS friction for httpOnly session auth, removes a second cold-starting server, and lets server components, API routes, and Vitest share the exact same TypeScript service layer (`permissions`, `invoiceLifecycle`, `billingPeriods`, `alerts`).

## Decision 2: Database-Level Overlap Guard for Non-Void Invoices

- **Chose:** Enforcing non-overlapping billing periods per subscription at both the database level (`btree_gist` exclusion constraint on `(subscription_id, daterange(period_start, period_end, '[]')) WHERE (status <> 'VOID')` alongside a partial unique index on `(subscription_id, period_start, period_end) WHERE (status <> 'VOID')`) and inside service transactions (`SELECT ... FOR UPDATE` on the parent subscription).
- **Rejected:** Checking period overlap only in application code (`SELECT` before `INSERT`).
- **Why:** An application-only check has a classic TOCTOU race if two bulk-generation runs or two manual invoice creations execute simultaneously. A `UNIQUE` index on `(subscription_id, period_start, period_end)` alone prevents exact duplicate periods, while the `btree_gist` exclusion constraint also blocks partial overlaps (e.g., manual invoice covering half of a monthly period) while still allowing re-generation after a `VOID`. Trade-off: requires the `btree_gist` extension in PostgreSQL and maps exclusion violation errors (`23P01`) in the service layer.

## Decision 3: Denormalizing Credit Note Fields into Timeline Events & Snapshotting Subscription Fields at Issue

- **Chose:** Copying `credit_note_amount` and `credit_note_reason` directly onto `invoice_timeline_events`, and snapshotting `customer_name`, `billing_email`, `plan_name`, and `billing_cycle` onto `invoices` when transitioning `DRAFT -> ISSUED`.
- **Rejected:** Keeping `invoice_timeline_events` strictly normalized (only `credit_note_id` FK) and reading customer/plan directly from `subscriptions` for all invoices.
- **Why:** Timeline rows are rendered as a self-contained, append-only audit log (protected by DB triggers), and issued/paid invoices represent historical financial records that must not mutate when a subscription's customer name, email, or plan is edited later. Trade-off: slight column duplication and using `COALESCE(snapshot_*, subscription.*)` when searching or aggregating across both `DRAFT` and `ISSUED`/`PAID` invoices.

## Decision 4: Calendar Dates as PostgreSQL `DATE` with Single-Source `Asia/Kolkata` Helpers

- **Chose:** Storing `start_date`, `period_start`, `period_end`, and `due_date` as PostgreSQL `DATE` (`@db.Date`), while storing event instants (`issued_at`, `paid_at`, `voided_at`, `created_at`) as `TIMESTAMPTZ` and converting instants to `Asia/Kolkata` in one helper module (`src/lib/timezone.ts`) and in SQL `AT TIME ZONE 'Asia/Kolkata'`.
- **Rejected:** Storing billing dates as midnight `TIMESTAMPTZ` values in UTC or local server time.
- **Why:** Midnight timestamps shift across calendar days depending on server or client timezone, causing off-by-one errors in overdue checks and anchored month-end periods. Using `DATE` keeps calendar dates exact and unambiguous.

## Decision 5: Database Triggers + RLS Alongside Service-Layer Rules

- **Chose:** Backing application service rules with PostgreSQL `BEFORE UPDATE OR DELETE` triggers (protecting `PAID` invoices from any change, locking `subscription_id`, `period_start`, `period_end`, and `amount` once an invoice leaves `DRAFT`, and making `invoice_timeline_events` and `credit_notes` append-only) plus `ENABLE ROW LEVEL SECURITY` with zero public policies on every table.
- **Rejected:** Enforcing immutability only in Prisma/TypeScript code and leaving Supabase's Data API tables readable by `anon`.
- **Why:** Any bug, raw SQL query, or direct Supabase REST API call cannot silently corrupt financial history or leak customer billing data.

## Decision 6: API Route Handlers with `SameSite=Lax` Cookies + CSRF Origin Verification

- **Chose:** Explicit REST-style `/api/*` Route Handlers for mutations with `httpOnly`, `SameSite=Lax`, `Secure` (in production) session cookies AND server-side `Origin`/`Referer` verification against the request `Host` on all state-changing requests (`POST`, `PATCH`, `PUT`, `DELETE`).
- **Rejected:** Storing auth tokens in `localStorage` or relying solely on `SameSite=Lax` without `Origin` checks.
- **Why:** `httpOnly` cookies prevent XSS token theft, `SameSite=Lax` blocks cross-site subresource POSTs, and explicit `Origin`/`Referer` validation blocks CSRF even from same-site subdomains or older browsers while keeping direct `curl` testing of `403` permission checks straightforward.

## Decision 7: Seed Script Execution Strategy (Batching & Connection Pool)

- **Chose (initially):** Sequential per-subscription/per-invoice Prisma calls in `prisma/seed.ts`, and briefly switching to `DIRECT_URL` (`:5432`) inside a single 30s interactive `$transaction`.
- **Rejected:** Leaving `prisma/seed.ts` as ~400 sequential roundtrips or running a long interactive transaction over Supabase's session-mode `:5432` port.
- **Later reversed:** Sequential inserts hit a transient `P1001` connection drop midway through seeding, `DIRECT_URL` (`:5432`) hit session-mode connection pool timeouts, and a 30s interactive transaction expired over remote latency. Reversed both choices to run five ordered `createMany({ skipDuplicates: true })` batches directly over pooled `DATABASE_URL` (`:6543`) with `connect_timeout=30&pool_timeout=30`, completing idempotently in seconds.
- *(Note: Decisions 1–6 above were not reversed during implementation.)*
