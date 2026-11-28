# Plan

## Sessions

Real session and commit timestamps (Asia/Kolkata):

| Segment | Time (IST) | Commit(s) | Scope |
|---|---|---|---|
| Planning & Phase 1 | 2026-11-28 20:56 – 21:23 | `3564e81` | Implementation plan, Next.js + Prisma + Vitest scaffold, Supabase migration (`0001_init`), `/api/health` |
| Deployment Protection setup | 2026-11-28 21:24 – 22:46 | — | User linked Vercel and disabled Vercel SSO Deployment Protection for public access |
| Phase 2 | 2026-11-28 22:47 – 22:51 | `e95ca55` | `bcryptjs` + DB sessions + CSRF `assertSameOrigin` + `permissions` service & tests + `/login` |
| Phase 3 | 2026-11-28 22:52 – 22:57 | `ddacfe1` | Subscriptions CRUD, archive/restore, collaborators, exact decimal helper, UI & tests |
| Phase 4 | 2026-11-28 22:58 – 23:03 | `3342089` | Invoice lifecycle (`Draft -> Issued -> Paid/Void`), row locks, credit notes, append-only timeline |
| Phase 5 | 2026-11-28 23:04 – 23:08 | `9cca6d1` | DB-backed invoice search, filters, stable sort (`i.id ASC`), pagination, URL state |
| Phase 6 | 2026-11-28 23:09 – 23:15 | `a3b46f4` | Anchored `Asia/Kolkata` billing periods, idempotent bulk generation, formula-safe CSV export |
| Phase 7 | 2026-11-28 23:16 – 23:26 | `066f3b3` | Dashboard DB aggregations, 8-week `recharts` chart, overdue alerts, nav badge, dismiss/reset |
| Phase 8 | 2026-11-28 23:27 – 23:57 | `eac4f57` | Repeatable relative-date `prisma/seed.ts` (4 users, 60 subs, 91 invoices), loading/error boundaries |
| Phase 9 | 2026-11-28 23:58 – ongoing | Final commit | Live URL verification across all 10 goals, browser UI walkthrough, `SUBMISSION.md` & docs |

## Build Order & Rationale

1. **Phase 1 — Scaffold, Schema, Migrations, First Deploy:** Prove PostgreSQL/Supabase pooling, SQL triggers, exclusion constraints, RLS, and Vercel builds immediately before layering business logic.
2. **Phase 2 — Auth, Roles & Permission Layer:** Establish server-side `BILLING_ADMIN` / `ACCOUNT_MANAGER` enforcement, CSRF protection, and permission tests before exposing any domain endpoints.
3. **Phase 3 — Subscriptions & Collaborators:** Build subscription CRUD, archive/restore, and collaborator management (the parent entity for invoices).
4. **Phase 4 — Invoice Lifecycle, Credit Notes & Timeline:** Implement the core state machine (`Draft -> Issued -> Paid/Void`), row locking, snapshots, credit notes, and append-only timeline.
5. **Phase 5 — Invoice Search, Filter, Sort & Pagination:** Add URL-synced, DB-backed querying once invoices and lifecycle statuses exist.
6. **Phase 6 — Bulk Generation & CSV Export:** Implement `Asia/Kolkata` anchored billing periods, idempotent bulk runs, and formula-safe CSV export.
7. **Phase 7 — Dashboard & Overdue Alerts:** Aggregate real invoice/payment data and wire overdue alert dismissal + due-date reset.
8. **Phase 8 — Seed Data & UI Polish:** Populate realistic 60-subscription dataset and verify loading/empty/error/mobile states.
9. **Phase 9 — Production Deploy, Live Verification & Final Docs:** Verify all 10 goals on the live URL as both roles and finalize documentation.

## Estimate vs. Actual

- **Estimated budget (per brief):** ~12 hours across phases.
- **Actual time:** About 4 hours 15 minutes of elapsed time on 28 November 2026 (19:53 to 00:05 IST): planning with Claude, creating and configuring Supabase and Vercel, and the Antigravity build. Build commits run from 21:22 to 00:05.

## What Was Cut

- Stretch ideas listed in `README.md` (usage add-ons, proration, customer portal, reminder emails, multi-currency, tax calculation, automatic annual discounts, accrual revenue spreading, trials) were intentionally left out of scope to deliver all 10 core goals cleanly.
