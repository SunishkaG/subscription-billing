# Architecture

*(Updated incrementally as phases are built. Currently reflects Phase 1 skeleton.)*

## Moving Pieces & Where Each Runs

- **Browser UI (React / Next.js App Router client & server components):** Renders pages and forms; submits mutations as JSON `fetch` requests to same-origin `/api/*` endpoints.
- **Server Layer (Next.js Route Handlers + `src/services/*` running on Vercel serverless functions):** Thin route handlers parse/validate inputs with Zod, enforce authentication (`requireAuth` backed by SHA-256 hashed tokens in PostgreSQL `sessions` and `httpOnly`, `SameSite=Lax` cookies) + CSRF (`assertSameOrigin` validating `Sec-Fetch-Site`, `Origin`/`Referer` host match, and `application/json` content type on state-changing requests), and delegate business rules to `src/services/` (`permissions`, `invoiceLifecycle`, `billingPeriods`, `alerts`, etc.).
- **Database (PostgreSQL on Supabase):** Stores relational state via Prisma Client over the pooled connection string (`DATABASE_URL` with `?pgbouncer=true`). Schema migrations run over `DIRECT_URL`. Database triggers, check constraints, exclusion constraints, and RLS protect data integrity and block Supabase's public Data API.

## Representative User Action End-to-End ("Mark Invoice Paid")

*(To be traced with exact file paths and functions in Phase 4 once implemented.)*

## What Was Decided Not to Build (and Why)

- All stretch ideas in `README.md` (proration, usage-based billing, multi-currency, tax calculation, email reminders, self-service customer portal) were omitted to focus on correctness across the 10 core goals.
- Direct Supabase client SDK / Data API calls from the browser were omitted; all reads and writes pass through server-side Next.js handlers so permission rules and lifecycle checks have one authoritative enforcement path.
