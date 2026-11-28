# AI prompts

Tools used: Claude (to plan the work, write the build prompt and guide setup) and Google
Antigravity (to write, test and document the code).

## A. Prompts to Claude (my own words, in order, main ones only)

1. "i want to make this complete project today itself with help of antigravity so generate a clean and complete prompt for antigravity so that it can do everything regarding the project mentioned in these files."
   - Got: the build prompt reproduced in section B.
2. "tell me step by step what i need to do and how from start to end" / "i am new to supabase and varcel how do i proceed"
   - Got: setup and deployment instructions.
3. "now i want all this to be completed quickly where i don't have to intervene, antigravity handles and finishes everything"
   - Got: an instruction to run Phases 2-9 without stopping, with safety limits.
4. "is the projet ready to be submitted bcoz i need to do it now"
   - Got: a review of the repository, which found that this log was missing the actual prompts.

### Where Claude was wrong, and what I did

- It told me to use "File -> Open Folder" in Antigravity. My version of the app has no such menu; the folder is added as a project (New Project -> Add Folder).
- Its Git setup command used the placeholder "Your Name", which ended up as my configured Git name. I changed it to "Sunishka" before the first commit.

## B. Build prompt given to Antigravity (written by Claude; form link removed)

````markdown
# Build task: Subscription Billing (take-home assignment)

## 0. Read first

This workspace holds `README.md` (the brief), `SUBMISSION.md`, `.gitignore` and five doc stubs
(`architecture.md`, `schema.md`, `plan.md`, `decisions.md`, `ai-prompts.md`). The stubs belong in
`docs/`; move them there if they are not already. Read every file in full before doing anything.
`README.md` is the source of truth. If this prompt conflicts with it, follow the README and tell me.

This is a hiring assessment. I will be questioned on the code and the decisions, so I must be able
to explain all of it. Prefer simple, readable code over clever code or extra libraries.

## 1. How we work

1. Start in planning mode. Produce an implementation plan with the schema, route list, folder
   structure, phase list and the open questions from section 4. **Write no code until I approve it.**
2. Work one phase at a time. After each phase: run type check, lint and tests, verify in the browser,
   commit, then stop and tell me (a) what you built, (b) how to check it myself, (c) the 3 questions
   an interviewer is most likely to ask about it, with answers pointing to the code.
3. Ask me before making any judgement call not covered here. Give options and trade-offs.
4. Stop and give exact steps when something needs me (GitHub, Supabase, Vercel, secrets).
5. Never claim something works unless you ran it. Report failures plainly.

## 2. Honesty rules (strict)

- Commit after each meaningful step with a descriptive message. Never backdate, rewrite, squash or
  stage a fake history. Do not commit `.env` files, secrets or my recruitment email.
- `docs/ai-prompts.md`: append each prompt I give you, verbatim and in order, with what you produced
  and what had to be corrected. Include real mistakes. Never invent prompts or mistakes.
- `docs/decisions.md`: record only decisions actually made. The brief needs at least one that was
  later reversed; record it only if it really happens. If none has by the end, tell me.
- `docs/plan.md`: record real session times (ask me or use commit timestamps). Never invent hours.
- In `SUBMISSION.md`, mark any goal Partial or Not done if that is the truth.

## 3. Stack

- Next.js (App Router) with TypeScript in strict mode: UI and server in one deployment
- PostgreSQL on Supabase, Prisma with SQL migrations
- Email/password login: bcrypt hashes, database-backed sessions, httpOnly secure cookie
- Zod for input validation, Tailwind for styling, a small chart library, Vitest for tests
- Hosting: Vercel (app) and Supabase (database), free tiers only
- Use the pooled connection string at runtime and the direct one for migrations. Make sure the tables
  are not readable through Supabase's public Data API (disable it or enable row level security).

Structure: route handlers / server actions stay thin; business rules live in a service layer
(`permissions`, `invoiceLifecycle`, `billingPeriods`, `alerts`); database access is separate from UI.
Every permission and lifecycle rule is checked on the server. Hiding a button is not enforcement.

## 4. Requirements

All ten goals in the README are required. Stretch ideas are out of scope. The notes below sharpen them.

### Proposed defaults for ambiguous points
Show me these in the plan, let me confirm or change each, and log the outcome in `decisions.md`.

| Question | Proposed default |
|---|---|
| What can an account manager see? | Only subscriptions they own or collaborate on, including in lists, dashboard, alerts and search |
| Goal 3 names only the owner, goals 1 and 5 give collaborators invoice creation. Can collaborators edit drafts and due dates? | Yes, same as the owner for these actions |
| Who can change a subscription's owner? | Billing admin only. A manager creating a subscription becomes its owner |
| Who can restore, bulk-generate, export CSV? | Billing admin only |
| Time zone for "today", "this month", weeks | Asia/Kolkata, defined in one place; weeks start Monday |
| When is it overdue? | Status is Issued and due date is before today. Computed, never stored as a status |
| How are billing periods anchored? | On the subscription start date. Clamp short months without drifting (31 Jan, 28 Feb, 31 Mar) |
| What counts as "an invoice already exists"? | Any non-void invoice overlapping the period |
| Can a voided period be generated again? | Yes |
| Status and due date of generated invoices | Draft, due 14 days after period start |
| Subscription not yet started | Reported as failed with the reason |
| Due date edits on a Void invoice | Rejected |
| Manual invoices on an archived subscription | Rejected |
| Credit note limits | Amount above 0; total credit notes cannot exceed the invoice amount |
| Revenue collected | Gross payments by paid date; credit notes shown separately |
| Customer name, email, plan on old invoices | Snapshot onto the invoice when issued, so later edits do not change history |

### Goal-by-goal acceptance checks

1. **Roles:** `BILLING_ADMIN` and `ACCOUNT_MANAGER`. A manager calling a forbidden action directly
   (not through the UI) gets 403. Archive, issue, pay, void and credit note are admin only.
2. **Subscriptions:** customer name, billing email, plan name, cycle (monthly/annual), price, start
   date, owner. Create, edit, archive, restore. Archiving keeps invoices and stops generation.
3. **Invoices:** period start/end, amount, due date. Money is `NUMERIC` in the database and a decimal
   type or string in code, never a float. Subscription page lists all its invoices.
4. **Lifecycle:** only Draft→Issued, Issued→Paid, Draft→Void, Issued→Void. Void needs a reason.
   Period and amount lock at Issued. Paid is immutable. Corrections are separate credit note records.
   Every other move is rejected with a clear message. Guard against two simultaneous requests.
5. **Collaborators:** many-to-many; only admins add or remove; each manager has one "My
   subscriptions" list covering owned and collaborating.
6. **Invoice list:** search on customer name and billing email; filters for status, overdue and owner;
   sort by due date, amount, status; pagination with total count. All in the database query, with a
   stable tie-breaker sort and filters kept in the URL.
7. **Bulk generation:** one action over all active subscriptions, returning a per-subscription report
   of generated / skipped / failed with reason. One failure must not abort the rest. Running it twice
   or concurrently must not create duplicates. CSV export of all Issued (including overdue) invoices
   with subscription, amount, due date; escape values and block spreadsheet formula injection.
8. **Dashboard:** invoices issued this month, revenue collected this month, receivables, overdue
   count; breakdown by status and by plan; weekly revenue chart for the last 8 weeks including
   empty weeks. Aggregate in the database.
9. **Timeline:** creation, every status change (old, new, who, when), credit notes (reason, amount)
   and user notes. Append-only: no update or delete endpoints, plus database triggers that reject
   UPDATE and DELETE. Write the event in the same transaction as the change.
10. **Alerts:** list of overdue invoices and a count badge in the navigation. Only admins dismiss.
    Changing the due date clears the dismissal, so the alert returns once the new date has passed and
    the invoice is still unpaid.

Back the important rules with database constraints where practical (foreign keys without cascading
deletes, check constraints on amounts and dates, a partial unique index against duplicate periods,
a trigger protecting Paid invoices), and explain each in `schema.md`.

## 5. Phases

1. Scaffold, schema, migrations, first deploy of a skeleton (find hosting problems early)
2. Authentication, roles, permission layer with tests
3. Subscriptions, archive/restore, collaborators
4. Invoices, lifecycle, credit notes, timeline, with tests
5. Invoice list: search, filters, sort, pagination
6. Bulk generation and CSV export, with billing period tests
7. Dashboard and alerts
8. Seed data, UI polish (loading, empty and error states, usable on mobile)
9. Production deploy, verification, documentation

## 6. Tests

At minimum: the permission matrix per role; every legal and illegal status transition; Paid and
timeline immutability; billing periods (month end, leap year, annual, future start); bulk generation
run twice; alert dismiss then due date change.

## 7. Seed data

A repeatable seed script: 1 billing admin, 3 account managers, about 60 subscriptions on 3-4 plans,
some archived, some with collaborators, and invoices in every status, including overdue, credit-noted,
and payments spread over the last 8 weeks. Dates are relative to the day the script runs. Each seeded
invoice has a matching timeline. Leave some subscriptions without a current invoice so that bulk
generation has visible work to do.

## 8. Documentation

Update docs as you go, not at the end. Answer every question in each stub:

- `architecture.md`: components, where each runs, one user action traced end to end (use "mark invoice
  paid"), what was not built and why
- `schema.md`: every table, column and type; one-to-many vs many-to-many; database vs application
  constraints and why; deliberate denormalisation; what breaks first at 100x data
- `plan.md`: sessions, build order and why, estimate vs actual, what was cut
- `decisions.md`: at least five real decisions with rejected alternatives
- `ai-prompts.md`: as described in section 2
- `SUBMISSION.md`: links, demo credentials for each role (demo-only passwords), stack, goal checklist,
  time spent, next steps, weakest part of the code, and a note about cold starts or database pausing

Also add a short "Run locally" file (`docs/setup.md`) and `.env.example` with placeholder values.
Keep `README.md` as the original brief.

## 9. Definition of done

- All ten goals checked one by one on the **live URL**, once as each role, with forbidden requests
  tried directly against the server
- Tests, type check and production build pass
- Fresh clone runs by following `docs/setup.md`
- No secrets in the repository or its history
- Public GitHub repository and live URL both open in a private browser window
- A final table: goal, how it was verified, status, known gaps

## 10. Deadline and submission

Submission is due Thursday 3 December 2026. I aim to finish the build today; if a phase is at risk,
tell me early and finish fewer goals properly rather than all of them badly. At the end, remind me to
submit the public GitHub URL, the live URL and the completed `SUBMISSION.md` through the form linked
in my assignment email: [link removed] (do not commit this link to the repository).
````

## C. Antigravity work log, phase by phase

The "Prompt" entries below are summaries, not my exact words. After the Phase 2-9 instruction,
Antigravity continued on its own, so Phases 3-9 had no separate prompt from me.

### 1. Initial planning and requirements alignment

#### Prompt (summary)

Asked to read the repository files (`README.md`, `SUBMISSION.md`, `.gitignore`, `docs/*`), enter planning mode without writing code, and produce a full implementation plan (schema, route list, folder structure, phase list, and Section 4 proposed defaults for confirmation).

#### What you got

A complete implementation plan covering PostgreSQL/Prisma schema with `NUMERIC(12, 2)`, `@db.Date` calendar dates, SQL triggers/constraints/RLS, REST-style API routes, UI pages, service-layer layout, and all 16 proposed defaults plus Phase 1 Git/Vercel setup questions.

#### What you corrected

Confirmed all 16 defaults and added four refinements before Phase 1 coding:
- Restrict credit notes to `PAID` invoices only and lock the invoice row (`SELECT ... FOR UPDATE`) to prevent concurrent credit notes exceeding the invoice amount.
- Also block changing `subscription_id` in the DB trigger once an invoice leaves `DRAFT`.
- Add explicit CSRF protection on state-changing API routes and document how it works.
- Document the overlap constraint and timeline credit-note denormalization trade-offs in `docs/decisions.md`.

### 2. Phase 1 scaffold, database schema, and initial deploy

#### Prompt (summary)

Approved defaults and refinements, configured git identity and `origin`, provided `.env` locally, and instructed to execute Phase 1 (scaffold, schema, migrations, health endpoint, commit, and stop for live Vercel deploy verification).

#### What you got

Next.js 15 App Router + TypeScript strict scaffold, Prisma 6 schema, SQL migration with constraints/triggers/RLS, `/api/health`, Vitest setup, and `docs/setup.md`.

#### What you corrected

No code corrections were needed; during verification, `*.tsbuildinfo` and `next-env.d.ts` were added to `.gitignore` so generated TypeScript/Next artifacts are not tracked, and `git status -u` was checked before committing to verify no secrets files are included.

### 3. Live Phase 1 verification and Phases 2–9 execution

#### Prompt (summary)

Confirmed skeleton deployment on Vercel, supplied the project link, and instructed to run Phases 2–9 continuously without stopping for approval unless blocked, running typecheck, lint, tests, build, doc updates, commit, push, and live deployment verification after each phase (with strict safety limits against touching live DB data or `.env`).

#### What you got

Verified `/api/health` on `https://subscription-billing-sunishka.vercel.app` after turning off Vercel Deployment Protection. Completed Phase 2: `bcryptjs` password hashing, DB-backed `sessions` with SHA-256 token hashes, `httpOnly` `SameSite=Lax` cookie (`sb_session`), CSRF protection (`assertSameOrigin` checking `Sec-Fetch-Site`, `Origin`/`Referer` host match, and `application/json`), `permissions` service + unit tests, `/api/auth/*`, `/api/users`, `AppShell`, and `/login`.

#### What you corrected

Initial probe of the `.vercel.app` URL hit Vercel SSO login (`sso-api`) because Deployment Protection was enabled on the Vercel project; guided disabling Vercel Authentication so the live URL is publicly reachable.

### 4. Phase 3 subscriptions, archive/restore, and collaborators

#### Prompt (summary)

Continued autonomously into Phase 3 per instructions.

#### What you got

Exact decimal money helper (`src/lib/decimal.ts`), `subscriptions` service (`listSubscriptions`, `getSubscriptionDetail`, `createSubscription`, `updateSubscription`, `archiveSubscription`, `restoreSubscription`, collaborator add/remove), API routes under `/api/subscriptions/*`, unit tests for money and subscription permission enforcement, and UI routes `/subscriptions`, `/subscriptions/new`, `/subscriptions/[id]`.

#### What you corrected

Removed an unused `Role` import in `SubscriptionDetailClient.tsx` and added UUID validation in `/subscriptions/[id]` before querying Prisma.

### 5. Phase 4 invoice lifecycle, credit notes, and timeline

#### Prompt (summary)

Continued autonomously into Phase 4 per instructions.

#### What you got

`invoiceLifecycle` service (`src/services/invoiceLifecycle.ts`) with row-locked (`FOR UPDATE`) transitions (`DRAFT -> ISSUED -> PAID` and `DRAFT/ISSUED -> VOID`), subscription field snapshots on Issue, locked `PAID` credit-note issuance capped at invoice amount, append-only timeline events in the same transaction, `dueDate` edit clearing alert dismissals, API routes under `/api/invoices/*`, lifecycle/immutability Vitest suite, `/invoices/new`, `/invoices/[id]`, and end-to-end "Mark Invoice Paid" trace in `docs/architecture.md`.

#### What you corrected

No fixes required beyond keeping `InvoiceDetailClient` aligned with server-enforced state locks.

### 6. Phase 5 database-backed invoice search, filtering, sorting, and pagination

#### Prompt (summary)

Continued autonomously into Phase 5 per instructions.

#### What you got

`invoiceQueries` service (`src/services/invoiceQueries.ts`) using parameterized PostgreSQL SQL (`COALESCE` over snapshots, `ILIKE` search, `status`/`overdue`/`ownerId` filters, strict sort whitelist with `i.id ASC` tie-breaker, `COUNT(*) OVER()` pagination, and role scoping), `GET /api/invoices`, URL-synced `/invoices` UI, and Vitest query/tie-breaker tests.

#### What you corrected

Added `download="receivables.csv"` to the CSV export `<a>` tag in `InvoicesListClient.tsx` to satisfy `@next/next/no-html-link-for-pages`.

### 7. Phase 6 bulk invoice generation and receivables CSV export

#### Prompt (summary)

Continued autonomously into Phase 6 per instructions.

#### What you got

`billingPeriods` service (`src/services/billingPeriods.ts`) implementing anchored `Asia/Kolkata` periods with month-end/leap-year clamping and no drift, `bulkBilling` service (`src/services/bulkBilling.ts`) with per-subscription transaction isolation and `FOR UPDATE` duplicate guards, formula-safe CSV helper (`src/lib/csv.ts`), `/api/invoices/bulk-generate`, `/api/invoices/export`, `/bulk-billing` UI, and Vitest suites for billing periods, idempotent bulk runs, and CSV formula injection.

#### What you corrected

No issues encountered.

### 8. Phase 7 dashboard aggregations and overdue alerts

#### Prompt (summary)

Continued autonomously into Phase 7 per instructions.

#### What you got

`dashboard` service (`src/services/dashboard.ts`) computing headline metrics, status/plan breakdowns, and 8-week Monday-start IST revenue buckets in PostgreSQL, `alerts` service (`src/services/alerts.ts`) with active overdue count, admin-only dismiss, and due-date dismissal reset, `recharts` weekly bar chart in `DashboardClient`, `/alerts` page, live nav badge count across all pages, `/api/dashboard`, `/api/alerts`, and Vitest suites for dashboard padding/scoping and alert dismiss + due-date reappearance.

#### What you corrected

Fixed `$queryRaw` mock signature in `alerts.test.ts` to read `sqlObj.values[0]` from `Prisma.sql` objects rather than tagged-template rest args.

### 9. Phase 8 repeatable seed script and UI loading/error polish

#### Prompt (summary)

Continued autonomously into Phase 8 per instructions.

#### What you got

Idempotent relative-date `prisma/seed.ts` (1 billing admin, 3 account managers, 60 subscriptions across 4 plans including 6 archived, 18 with collaborators, 1 future-start, and 10 without current-period invoices for bulk generation demo, plus invoices across all statuses, 8-week revenue distribution, credit notes, overdue alerts, and matching timeline events), `src/app/loading.tsx`, and `src/app/error.tsx`.

#### What you corrected

First seed run hit a transient `P1001` connection drop midway through sequential per-invoice inserts, and trying `DIRECT_URL` (`:5432`) hit session-mode pool exhaustion; an initial interactive transaction also hit its 30s timeout over remote PgBouncer. Refactored `prisma/seed.ts` to run five ordered `createMany({ skipDuplicates: true })` batches using `DATABASE_URL` (`:6543`) with `connect_timeout=30&pool_timeout=30`, and updated `package.json` `db:seed` to `tsx --env-file=.env prisma/seed.ts`.

### 10. Phase 9 live verification and final documentation

#### Prompt (summary)

Continued autonomously into Phase 9 per instructions.

#### What you got

End-to-end HTTP verification script run against `https://subscription-billing-sunishka.vercel.app` (both `BILLING_ADMIN` and `ACCOUNT_MANAGER` logins, dashboard aggregations, scoped subscriptions, invoice search/timeline, CSV export, overdue alerts, and 12 direct `403` authorization/CSRF checks), browser UI verification via subagent, and completed `docs/*.md` and `SUBMISSION.md`.

#### What you corrected

Live browser verification caught narrow-viewport text wrapping on `Days Overdue` badges in `AlertsClient.tsx` and invoice numbers/due dates in `InvoicesListClient.tsx`; added `whitespace-nowrap` to keep table badges and dates single-line inside horizontal scroll containers.
