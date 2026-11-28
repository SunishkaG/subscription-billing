# Architecture

*(Updated incrementally as phases are built. Currently reflects Phase 1 skeleton.)*

## Moving Pieces & Where Each Runs

- **Browser UI (React / Next.js App Router client & server components):** Renders pages and forms; submits mutations as JSON `fetch` requests to same-origin `/api/*` endpoints.
- **Server Layer (Next.js Route Handlers + `src/services/*` running on Vercel serverless functions):** Thin route handlers parse/validate inputs with Zod, enforce authentication (`requireAuth` backed by SHA-256 hashed tokens in PostgreSQL `sessions` and `httpOnly`, `SameSite=Lax` cookies) + CSRF (`assertSameOrigin` validating `Sec-Fetch-Site`, `Origin`/`Referer` host match, and `application/json` content type on state-changing requests), and delegate business rules to `src/services/` (`permissions`, `invoiceLifecycle`, `billingPeriods`, `alerts`, etc.).
- **Database (PostgreSQL on Supabase):** Stores relational state via Prisma Client over the pooled connection string (`DATABASE_URL` with `?pgbouncer=true`). Schema migrations run over `DIRECT_URL`. Database triggers, check constraints, exclusion constraints, and RLS protect data integrity and block Supabase's public Data API.

## Representative User Action End-to-End ("Mark Invoice Paid")

1. **UI click:** On `/invoices/[id]`, a `BILLING_ADMIN` clicks **Mark Paid** in `InvoiceDetailClient` (`src/components/InvoiceDetailClient.tsx`), sending `POST /api/invoices/[id]/pay` with `Content-Type: application/json` and the `sb_session` httpOnly cookie.
2. **Route Handler (`src/app/api/invoices/[id]/pay/route.ts`):** Validates CSRF (`assertSameOrigin`), resolves the session user from PostgreSQL `sessions` (`requireAuth`), validates `[id]` as a UUID with Zod, and calls `markInvoicePaid(actor, id)`.
3. **Service Layer (`src/services/invoiceLifecycle.ts`):** Checks `canMarkInvoicePaid(actor)` (returns `403` for `ACCOUNT_MANAGER`), opens a Prisma transaction, acquires a row lock (`SELECT id, status FROM invoices WHERE id = $1::uuid FOR UPDATE`) so concurrent requests cannot race, verifies `status === 'ISSUED'` (`409` if `DRAFT`, `PAID`, or `VOID`), updates `status = 'PAID'` and `paid_at = now()`, and inserts an immutable `STATUS_CHANGED` (`ISSUED -> PAID`) event into `invoice_timeline_events` in the same transaction.
4. **PostgreSQL Safeguards (`0001_init/migration.sql`):** `invoices_immutability_trigger` verifies the transition `ISSUED -> PAID` is legal and permanently blocks any subsequent `UPDATE` or `DELETE` on that `PAID` row; `invoice_timeline_events_append_only_trigger` prevents editing or deleting the audit row.
5. **Response & Refresh:** Returns `200 { invoice }`; the client refreshes the Server Component view to show `PAID` status and enable the Credit Notes form.

## What Was Decided Not to Build (and Why)

- All stretch ideas in `README.md` (proration, usage-based billing, multi-currency, tax calculation, email reminders, self-service customer portal) were omitted to focus on correctness across the 10 core goals.
- Direct Supabase client SDK / Data API calls from the browser were omitted; all reads and writes pass through server-side Next.js handlers so permission rules and lifecycle checks have one authoritative enforcement path.
