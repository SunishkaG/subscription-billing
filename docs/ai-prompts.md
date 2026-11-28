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
