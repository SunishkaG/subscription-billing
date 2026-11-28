# Submission

Fill this in and commit it. This is the first file we open.

## Links

- **GitHub repository:** https://github.com/SunishkaG/subscription-billing
- **Live application:** https://subscription-billing-sunishka.vercel.app

## Notes for the reviewer

- Hosted on Vercel (Hobby free tier) + Supabase PostgreSQL (free tier). Supabase free-tier databases pause after extended inactivity and Vercel serverless functions may take a few seconds on a cold start; `/api/health` confirms live database connectivity.
- All business dates (`today`, month bounds, Monday-start weeks) are evaluated in `Asia/Kolkata`.
- The database is seeded with 60 subscriptions (54 active, 6 archived; 1 future-start; 10 active subscriptions intentionally left without a current-period invoice so **Bulk Billing → Generate Current Period Invoices** has visible work to perform).

## Demo credentials

| Role | Email | Password |
|------|-------|----------|
| `BILLING_ADMIN` (Priya Sharma) | `admin@billingdemo.local` | `AdminDemo123!` |
| `ACCOUNT_MANAGER` (Aarav Mehta) | `aarav@billingdemo.local` | `ManagerDemo123!` |
| `ACCOUNT_MANAGER` (Neha Kapoor) | `neha@billingdemo.local` | `ManagerDemo123!` |
| `ACCOUNT_MANAGER` (Rohan Verma) | `rohan@billingdemo.local` | `ManagerDemo123!` |

## Stack

| Layer | What you used | Why |
|-------|---------------|-----|
| Frontend | Next.js 15 App Router, React 19, TypeScript (strict), Tailwind CSS, Recharts | Single deployment with Server Components for initial auth/data loading and responsive client views |
| Backend | Next.js Route Handlers (`src/app/api/*`), Zod, `bcryptjs`, service modules (`src/services/*`) | Keeps HTTP validation/CSRF thin and business/permission rules testable in pure TypeScript services |
| Database | PostgreSQL on Supabase, Prisma ORM with SQL migrations | Relational integrity (`NUMERIC(12, 2)`, `@db.Date`, `ON DELETE RESTRICT`), `btree_gist` overlap exclusion, immutability triggers, and RLS |
| Hosting | Vercel (app) + Supabase (PostgreSQL) | Free-tier serverless deployment with pooled runtime connections (`:6543`) and direct migrations (`:5432`) |

## Goal checklist

| # | Goal | Status | Notes |
|---|------|--------|-------|
| 1 | Accounts & roles (`BILLING_ADMIN`, `ACCOUNT_MANAGER`) with server enforcement | Done | Verified via `permissions.test.ts` and direct live `403` API checks as `ACCOUNT_MANAGER` |
| 2 | Subscriptions CRUD, archive & restore | Done | Verified via `subscriptions.test.ts` and live seeded counts (54 active, 6 archived) |
| 3 | Invoices belonging to subscriptions, exact decimal amounts, Draft/due-date edits | Done | `NUMERIC(12, 2)` + `Prisma.Decimal` everywhere; subscription detail lists all its invoices |
| 4 | Invoice lifecycle (`Draft -> Issued -> Paid/Void`), locks, Paid immutability, credit notes | Done | Enforced by `invoiceLifecycle.ts` row locks + PostgreSQL `invoices_immutability_trigger` + Vitest suite |
| 5 | Collaborators (many-to-many, admin-only manage, "My Subscriptions") | Done | Verified via `subscriptions.test.ts` and live scoped manager list (28 vs 60 total) |
| 6 | Invoice search, filters, stable sort, DB pagination, URL state | Done | Verified via `invoiceQueries.test.ts` and live `/api/invoices?q=...` query |
| 7 | Bulk invoice generation & receivables CSV export (formula-safe) | Done | Verified via `billingPeriods.test.ts`, `bulkBilling.test.ts`, `csv.test.ts`, live `403` for manager & `200` CSV for admin |
| 8 | Dashboard headline metrics, status/plan breakdowns, 8-week revenue chart | Done | Aggregated in PostgreSQL in `Asia/Kolkata`; verified via `dashboard.test.ts` & live `/api/dashboard` |
| 9 | Append-only invoice timeline (creation, transitions, credit notes, notes) | Done | Protected by PostgreSQL `BEFORE UPDATE OR DELETE` trigger; verified on live seeded invoice & unit tests |
| 10 | Overdue invoice alerts, nav badge, admin dismiss & due-date reset | Done | Verified via `alerts.test.ts` and live `/api/alerts` (count 7) + `403` dismiss check for manager |

## How much time did you actually spend?

About 4 hours 15 minutes of elapsed time on 28 November 2026 (19:53 to 00:05 IST): planning with Claude, creating and configuring Supabase and Vercel, and the Antigravity build. Build commits run from 21:22 to 00:05.

## What would you do next, with another 12 hours?

1. Add an integration test suite running against a disposable PostgreSQL container (or CI Postgres) to execute real SQL triggers, `btree_gist` exclusion violations, and concurrent row-lock races end to end.
2. Add rate limiting on `POST /api/auth/login` and a scheduled cleanup job for expired rows in `sessions`.
3. Add search/pagination to `/subscriptions` for larger customer counts and an automated Playwright E2E suite.

## What are you least happy with in this codebase, and why?

1. Because local `.env` points to the live Supabase database, all 43 Vitest tests mock Prisma rather than exercising the PostgreSQL triggers and `btree_gist` exclusion constraint against a live test database.
2. The role-scoping SQL predicate (`s.owner_id = ... OR EXISTS (SELECT 1 FROM subscription_collaborators ...)`) is repeated across `invoiceQueries.ts`, `dashboard.ts`, and `alerts.ts` rather than unified in one SQL helper module.
3. `bulkGenerateCurrentInvoices` processes active subscriptions sequentially in one HTTP request—clean and atomic for a few hundred customers, but at 100x scale it would hit serverless function timeouts without chunking or a job queue.
