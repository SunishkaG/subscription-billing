# AI prompts

The prompts you actually used, in the order you used them, grouped by what you were trying to achieve. For each significant one: what you asked, what you got back, and what you had to correct.

Include at least one prompt that produced something wrong, and what you did about it.

## 1. Initial planning and requirements alignment

### Prompt

Asked to read the repository files (`README.md`, `SUBMISSION.md`, `.gitignore`, `docs/*`), enter planning mode without writing code, and produce a full implementation plan (schema, route list, folder structure, phase list, and Section 4 proposed defaults for confirmation).

### What you got

A complete implementation plan covering PostgreSQL/Prisma schema with `NUMERIC(12, 2)`, `@db.Date` calendar dates, SQL triggers/constraints/RLS, REST-style API routes, UI pages, service-layer layout, and all 16 proposed defaults plus Phase 1 Git/Vercel setup questions.

### What you corrected

Confirmed all 16 defaults and added four refinements before Phase 1 coding:
- Restrict credit notes to `PAID` invoices only and lock the invoice row (`SELECT ... FOR UPDATE`) to prevent concurrent credit notes exceeding the invoice amount.
- Also block changing `subscription_id` in the DB trigger once an invoice leaves `DRAFT`.
- Add explicit CSRF protection on state-changing API routes and document how it works.
- Document the overlap constraint and timeline credit-note denormalization trade-offs in `docs/decisions.md`.

## 2. Phase 1 scaffold, database schema, and initial deploy

### Prompt

Approved defaults and refinements, configured git identity and `origin`, provided `.env` locally, and instructed to execute Phase 1 (scaffold, schema, migrations, health endpoint, commit, and stop for live Vercel deploy verification).

### What you got

Next.js 15 App Router + TypeScript strict scaffold, Prisma 6 schema, SQL migration with constraints/triggers/RLS, `/api/health`, Vitest setup, and `docs/setup.md`.

### What you corrected

No code corrections were needed; during verification, `*.tsbuildinfo` and `next-env.d.ts` were added to `.gitignore` so generated TypeScript/Next artifacts are not tracked, and `git status -u` was checked before committing to verify no secrets files are included.

## 3. Live Phase 1 verification and Phases 2–9 execution

### Prompt

Confirmed skeleton deployment on Vercel, supplied the project link, and instructed to run Phases 2–9 continuously without stopping for approval unless blocked, running typecheck, lint, tests, build, doc updates, commit, push, and live deployment verification after each phase (with strict safety limits against touching live DB data or `.env`).

### What you got

Verified `/api/health` on `https://subscription-billing-sunishka.vercel.app` after turning off Vercel Deployment Protection. Completed Phase 2: `bcryptjs` password hashing, DB-backed `sessions` with SHA-256 token hashes, `httpOnly` `SameSite=Lax` cookie (`sb_session`), CSRF protection (`assertSameOrigin` checking `Sec-Fetch-Site`, `Origin`/`Referer` host match, and `application/json`), `permissions` service + unit tests, `/api/auth/*`, `/api/users`, `AppShell`, and `/login`.

### What you corrected

Initial probe of the `.vercel.app` URL hit Vercel SSO login (`sso-api`) because Deployment Protection was enabled on the Vercel project; guided disabling Vercel Authentication so the live URL is publicly reachable.

## 4. Phase 3 subscriptions, archive/restore, and collaborators

### Prompt

Continued autonomously into Phase 3 per instructions.

### What you got

Exact decimal money helper (`src/lib/decimal.ts`), `subscriptions` service (`listSubscriptions`, `getSubscriptionDetail`, `createSubscription`, `updateSubscription`, `archiveSubscription`, `restoreSubscription`, collaborator add/remove), API routes under `/api/subscriptions/*`, unit tests for money and subscription permission enforcement, and UI routes `/subscriptions`, `/subscriptions/new`, `/subscriptions/[id]`.

### What you corrected

Removed an unused `Role` import in `SubscriptionDetailClient.tsx` and added UUID validation in `/subscriptions/[id]` before querying Prisma.

## 5. Phase 4 invoice lifecycle, credit notes, and timeline

### Prompt

Continued autonomously into Phase 4 per instructions.

### What you got

`invoiceLifecycle` service (`src/services/invoiceLifecycle.ts`) with row-locked (`FOR UPDATE`) transitions (`DRAFT -> ISSUED -> PAID` and `DRAFT/ISSUED -> VOID`), subscription field snapshots on Issue, locked `PAID` credit-note issuance capped at invoice amount, append-only timeline events in the same transaction, `dueDate` edit clearing alert dismissals, API routes under `/api/invoices/*`, lifecycle/immutability Vitest suite, `/invoices/new`, `/invoices/[id]`, and end-to-end "Mark Invoice Paid" trace in `docs/architecture.md`.

### What you corrected

No fixes required beyond keeping `InvoiceDetailClient` aligned with server-enforced state locks.

## 6. Phase 5 database-backed invoice search, filtering, sorting, and pagination

### Prompt

Continued autonomously into Phase 5 per instructions.

### What you got

`invoiceQueries` service (`src/services/invoiceQueries.ts`) using parameterized PostgreSQL SQL (`COALESCE` over snapshots, `ILIKE` search, `status`/`overdue`/`ownerId` filters, strict sort whitelist with `i.id ASC` tie-breaker, `COUNT(*) OVER()` pagination, and role scoping), `GET /api/invoices`, URL-synced `/invoices` UI, and Vitest query/tie-breaker tests.

### What you corrected

Added `download="receivables.csv"` to the CSV export `<a>` tag in `InvoicesListClient.tsx` to satisfy `@next/next/no-html-link-for-pages`.

## 7. Phase 6 bulk invoice generation and receivables CSV export

### Prompt

Continued autonomously into Phase 6 per instructions.

### What you got

`billingPeriods` service (`src/services/billingPeriods.ts`) implementing anchored `Asia/Kolkata` periods with month-end/leap-year clamping and no drift, `bulkBilling` service (`src/services/bulkBilling.ts`) with per-subscription transaction isolation and `FOR UPDATE` duplicate guards, formula-safe CSV helper (`src/lib/csv.ts`), `/api/invoices/bulk-generate`, `/api/invoices/export`, `/bulk-billing` UI, and Vitest suites for billing periods, idempotent bulk runs, and CSV formula injection.

### What you corrected

No issues encountered.

## 8. Phase 7 dashboard aggregations and overdue alerts

### Prompt

Continued autonomously into Phase 7 per instructions.

### What you got

`dashboard` service (`src/services/dashboard.ts`) computing headline metrics, status/plan breakdowns, and 8-week Monday-start IST revenue buckets in PostgreSQL, `alerts` service (`src/services/alerts.ts`) with active overdue count, admin-only dismiss, and due-date dismissal reset, `recharts` weekly bar chart in `DashboardClient`, `/alerts` page, live nav badge count across all pages, `/api/dashboard`, `/api/alerts`, and Vitest suites for dashboard padding/scoping and alert dismiss + due-date reappearance.

### What you corrected

Fixed `$queryRaw` mock signature in `alerts.test.ts` to read `sqlObj.values[0]` from `Prisma.sql` objects rather than tagged-template rest args.

## 9. Phase 8 repeatable seed script and UI loading/error polish

### Prompt

Continued autonomously into Phase 8 per instructions.

### What you got

Idempotent relative-date `prisma/seed.ts` (1 billing admin, 3 account managers, 60 subscriptions across 4 plans including 6 archived, 18 with collaborators, 1 future-start, and 10 without current-period invoices for bulk generation demo, plus invoices across all statuses, 8-week revenue distribution, credit notes, overdue alerts, and matching timeline events), `src/app/loading.tsx`, and `src/app/error.tsx`.

### What you corrected

First seed run hit a transient `P1001` connection drop midway through sequential per-invoice inserts, and trying `DIRECT_URL` (`:5432`) hit session-mode pool exhaustion; an initial interactive transaction also hit its 30s timeout over remote PgBouncer. Refactored `prisma/seed.ts` to run five ordered `createMany({ skipDuplicates: true })` batches using `DATABASE_URL` (`:6543`) with `connect_timeout=30&pool_timeout=30`, and updated `package.json` `db:seed` to `tsx --env-file=.env prisma/seed.ts`.

## 10. Phase 9 live verification and final documentation

### Prompt

Continued autonomously into Phase 9 per instructions.

### What you got

End-to-end HTTP verification script run against `https://subscription-billing-sunishka.vercel.app` (both `BILLING_ADMIN` and `ACCOUNT_MANAGER` logins, dashboard aggregations, scoped subscriptions, invoice search/timeline, CSV export, overdue alerts, and 12 direct `403` authorization/CSRF checks), browser UI verification via subagent, and completed `docs/*.md` and `SUBMISSION.md`.

### What you corrected

Live browser verification caught narrow-viewport text wrapping on `Days Overdue` badges in `AlertsClient.tsx` and invoice numbers/due dates in `InvoicesListClient.tsx`; added `whitespace-nowrap` to keep table badges and dates single-line inside horizontal scroll containers.
