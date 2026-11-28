# Plan

## Sessions

| Session | Date & Time (IST) | Scope | Status |
|---|---|---|---|
| Session 1 | 2026-11-28 20:56 – ongoing | Planning + Phases 1–7 (auth, subscriptions, invoices, search, bulk billing, dashboard, alerts) | Phase 7 complete |

## Build Order & Rationale

1. **Phase 1 — Scaffold, Schema, Migrations, First Deploy:** Prove PostgreSQL/Supabase pooling, SQL triggers, exclusion constraints, RLS, and Vercel builds immediately before layering business logic.
2. **Phase 2 — Auth, Roles & Permission Layer:** Establish server-side `BILLING_ADMIN` / `ACCOUNT_MANAGER` enforcement, CSRF protection, and permission tests before exposing any domain endpoints.
3. **Phase 3 — Subscriptions & Collaborators:** Build subscription CRUD, archive/restore, and collaborator management (the parent entity for invoices).
4. **Phase 4 — Invoice Lifecycle, Credit Notes & Timeline:** Implement the core state machine (`Draft -> Issued -> Paid/Void`), row locking, snapshots, credit notes, and append-only timeline.
5. **Phase 5 — Invoice Search, Filter, Sort & Pagination:** Add URL-synced, DB-backed querying once invoices and lifecycle statuses exist.
6. **Phase 6 — Bulk Generation & CSV Export:** Implement `Asia/Kolkata` anchored billing periods, idempotent bulk runs, and formula-safe CSV export.
7. **Phase 7 — Dashboard & Overdue Alerts:** Aggregate real invoice/payment data and wire overdue alert dismissal + due-date reset.
8. **Phase 8 — Seed Data & UI Polish:** Populate realistic ~60-subscription dataset and verify loading/empty/error/mobile states.
9. **Phase 9 — Production Deploy, Live Verification & Final Docs:** Test all 10 goals end-to-end on the live URL as both roles and finalize documentation.

## Estimate vs. Actual

- **Estimated budget (per brief):** ~12 hours across phases.
- **Actual time:** Tracked from git commit timestamps as phases complete.
  - Phase 1 started: 2026-11-28 20:56 IST.

## What Was Cut

- Stretch ideas listed in `README.md` (usage add-ons, proration, customer portal, reminder emails, multi-currency, taxes, automatic annual discounts, accrual revenue spreading, trials) were intentionally excluded to keep all 10 required goals solid.
