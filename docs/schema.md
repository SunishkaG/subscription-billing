# Schema

## Tables and Columns

### `users`
| Column | Type | Notes |
|---|---|---|
| `id` | `UUID` (PK) | `DEFAULT gen_random_uuid()` |
| `email` | `TEXT` (UNIQUE) | Login identifier |
| `name` | `TEXT` | Display name |
| `password_hash` | `TEXT` | bcrypt hash |
| `role` | `Role` enum | `BILLING_ADMIN` \| `ACCOUNT_MANAGER` |
| `created_at` | `TIMESTAMPTZ(6)` | Creation timestamp |
| `updated_at` | `TIMESTAMPTZ(6)` | Managed by Prisma `@updatedAt` |

### `sessions`
| Column | Type | Notes |
|---|---|---|
| `id` | `UUID` (PK) | `DEFAULT gen_random_uuid()` |
| `token_hash` | `TEXT` (UNIQUE) | SHA-256 hash of cookie session token |
| `user_id` | `UUID` (FK → `users.id`) | `ON DELETE RESTRICT` |
| `expires_at` | `TIMESTAMPTZ(6)` | Session expiration |
| `created_at` | `TIMESTAMPTZ(6)` | Creation timestamp |

### `subscriptions`
| Column | Type | Notes |
|---|---|---|
| `id` | `UUID` (PK) | `DEFAULT gen_random_uuid()` |
| `customer_name` | `TEXT` | Customer display name |
| `billing_email` | `TEXT` | Billing contact email |
| `plan_name` | `TEXT` | Plan tier name |
| `billing_cycle` | `BillingCycle` enum | `MONTHLY` \| `ANNUAL` |
| `price` | `NUMERIC(12, 2)` | `CHECK (price > 0)` |
| `start_date` | `DATE` | Anchor calendar date for billing periods |
| `owner_id` | `UUID` (FK → `users.id`) | Owning account manager (`ON DELETE RESTRICT`) |
| `archived_at` | `TIMESTAMPTZ(6)` | Nullable; non-null means archived |
| `created_at` | `TIMESTAMPTZ(6)` | Creation timestamp |
| `updated_at` | `TIMESTAMPTZ(6)` | Managed by Prisma `@updatedAt` |

### `subscription_collaborators`
| Column | Type | Notes |
|---|---|---|
| `subscription_id` | `UUID` (FK → `subscriptions.id`) | Composite PK part 1 (`ON DELETE RESTRICT`) |
| `user_id` | `UUID` (FK → `users.id`) | Composite PK part 2 (`ON DELETE RESTRICT`) |
| `created_at` | `TIMESTAMPTZ(6)` | Assignment timestamp |

### `invoices`
| Column | Type | Notes |
|---|---|---|
| `id` | `UUID` (PK) | `DEFAULT gen_random_uuid()` |
| `invoice_number` | `TEXT` (UNIQUE) | Sequence-backed (`invoice_number_seq`) |
| `subscription_id` | `UUID` (FK → `subscriptions.id`) | `ON DELETE RESTRICT`; locked after `DRAFT` |
| `period_start` | `DATE` | `CHECK (period_end >= period_start)`; locked after `DRAFT` |
| `period_end` | `DATE` | Locked after `DRAFT` |
| `amount` | `NUMERIC(12, 2)` | `CHECK (amount > 0)`; locked after `DRAFT` |
| `due_date` | `DATE` | Editable until `PAID` or `VOID` |
| `status` | `InvoiceStatus` enum | `DRAFT` \| `ISSUED` \| `PAID` \| `VOID` |
| `issued_at` | `TIMESTAMPTZ(6)` | Set when transitioning to `ISSUED` |
| `paid_at` | `TIMESTAMPTZ(6)` | Set when transitioning to `PAID` |
| `voided_at` | `TIMESTAMPTZ(6)` | Set when transitioning to `VOID` |
| `void_reason` | `TEXT` | Required when `status = 'VOID'` |
| `snapshot_customer_name` | `TEXT` | Populated on `DRAFT -> ISSUED` |
| `snapshot_billing_email` | `TEXT` | Populated on `DRAFT -> ISSUED` |
| `snapshot_plan_name` | `TEXT` | Populated on `DRAFT -> ISSUED` |
| `snapshot_billing_cycle` | `BillingCycle` | Populated on `DRAFT -> ISSUED` |
| `alert_dismissed_at` | `TIMESTAMPTZ(6)` | Cleared when `due_date` changes |
| `alert_dismissed_by_id` | `UUID` (FK → `users.id`) | Nullable (`ON DELETE RESTRICT`) |
| `created_by_id` | `UUID` (FK → `users.id`) | Creator (`ON DELETE RESTRICT`) |
| `created_at` | `TIMESTAMPTZ(6)` | Creation timestamp |
| `updated_at` | `TIMESTAMPTZ(6)` | Managed by Prisma `@updatedAt` |

### `credit_notes`
| Column | Type | Notes |
|---|---|---|
| `id` | `UUID` (PK) | `DEFAULT gen_random_uuid()` |
| `invoice_id` | `UUID` (FK → `invoices.id`) | `ON DELETE RESTRICT` |
| `amount` | `NUMERIC(12, 2)` | `CHECK (amount > 0)` |
| `reason` | `TEXT` | `CHECK (length(btrim(reason)) > 0)` |
| `issued_by_id` | `UUID` (FK → `users.id`) | `ON DELETE RESTRICT` |
| `created_at` | `TIMESTAMPTZ(6)` | Creation timestamp |

### `invoice_timeline_events`
| Column | Type | Notes |
|---|---|---|
| `id` | `UUID` (PK) | `DEFAULT gen_random_uuid()` |
| `invoice_id` | `UUID` (FK → `invoices.id`) | `ON DELETE RESTRICT` |
| `event_type` | `TimelineEventType` enum | `CREATED` \| `STATUS_CHANGED` \| `CREDIT_NOTE_ISSUED` \| `NOTE_ADDED` \| `DUE_DATE_CHANGED` |
| `old_status` | `InvoiceStatus` | Nullable |
| `new_status` | `InvoiceStatus` | Nullable |
| `actor_id` | `UUID` (FK → `users.id`) | `ON DELETE RESTRICT` |
| `note` | `TEXT` | Nullable |
| `credit_note_id` | `UUID` (FK → `credit_notes.id`) | Nullable (`ON DELETE RESTRICT`) |
| `credit_note_amount` | `NUMERIC(12, 2)` | Denormalized from `credit_notes` |
| `credit_note_reason` | `TEXT` | Denormalized from `credit_notes` |
| `created_at` | `TIMESTAMPTZ(6)` | Creation timestamp |

---

## Relationships

- **One-to-many:**
  - `users (1) -> (N) sessions`
  - `users (1) -> (N) subscriptions` (owner)
  - `subscriptions (1) -> (N) invoices`
  - `invoices (1) -> (N) credit_notes`
  - `invoices (1) -> (N) invoice_timeline_events`
  - `users (1) -> (N) invoices` (creator, alert dismisser)
  - `users (1) -> (N) credit_notes` (issuer)
  - `users (1) -> (N) invoice_timeline_events` (actor)
- **Many-to-many:**
  - `subscriptions (N) <-> (M) users` (collaborators) via join table `subscription_collaborators` with composite PK `(subscription_id, user_id)`.

---

## Database vs. Application Constraints

- **Enforced by PostgreSQL (and why):**
  - **Foreign keys with `ON DELETE RESTRICT`:** Prevents accidental cascading deletion of financial history.
  - **Check constraints (`price > 0`, `amount > 0`, `period_end >= period_start`, `void_reason` non-empty when `VOID`, `credit_notes.reason` non-empty):** Cheap, row-local invariants that must hold regardless of caller.
  - **Partial unique index `invoices_active_exact_period_uq` + `btree_gist` exclusion constraint `invoices_no_overlapping_non_void_period` (`WHERE status <> 'VOID'`):** Prevents duplicate or overlapping non-void periods even under concurrent bulk generation or parallel manual requests.
  - **Trigger `invoices_immutability_trigger`:** Rejects `DELETE`, blocks any modification to `PAID` or `VOID` invoices, blocks changing `subscription_id`, `period_start`, `period_end`, or `amount` once an invoice leaves `DRAFT`, and rejects illegal status transitions. Placed in the DB so no application bug or raw SQL can alter settled financial records.
  - **Triggers `invoice_timeline_events_append_only_trigger` and `credit_notes_append_only_trigger`:** Rejects `UPDATE` and `DELETE` on audit and credit-note records.
  - **Row Level Security (`ENABLE ROW LEVEL SECURITY` with no `anon`/`authenticated` policies):** Blocks Supabase's public PostgREST Data API from reading or modifying any table.
- **Enforced by Application Code (and why):**
  - **Role & ownership authorization (`permissions` service):** Depends on authenticated session user (`BILLING_ADMIN` vs `ACCOUNT_MANAGER`, owner/collaborator checks), which cannot live cleanly in static table constraints when using a single pooled server role.
  - **Cross-row aggregate credit note limit (`SUM(credit_notes.amount) + new_amount <= invoice.amount`):** Enforced inside a transaction with `SELECT ... FOR UPDATE` on the `PAID` invoice row, because standard SQL `CHECK` constraints cannot query across rows.
  - **Overdue status (`status = 'ISSUED' AND due_date < today_ist`):** Computed dynamically against `Asia/Kolkata` "today" rather than stored, because time passes without row writes.
  - **Archived subscription check for new invoices & anchored period math:** Business workflow rules handled in `invoiceLifecycle` and `billingPeriods`.

---

## Deliberate Denormalisation

1. **Issued invoice customer/email/plan snapshots (`snapshot_customer_name`, `snapshot_billing_email`, `snapshot_plan_name`, `snapshot_billing_cycle`):** Copied onto `invoices` at `DRAFT -> ISSUED` so later edits to a subscription never rewrite historical issued/paid invoices.
2. **Credit note fields on `invoice_timeline_events` (`credit_note_amount`, `credit_note_reason`):** Copied alongside `credit_note_id` so the timeline is a self-contained, immutable log.

---

## What Breaks First at 100x Data (~20,000 Subscriptions, ~240,000+ Invoices)

1. **Full-table `ILIKE` search on `/invoices`:** Searching `COALESCE(snapshot_customer_name, customer_name) ILIKE '%q%'` and `billing_email` forces sequential scans; at 100x it needs PostgreSQL `pg_trgm` GIN indexes (or a pre-computed search column + GIN index).
2. **Bulk generation in one request:** Iterating 20,000 active subscriptions inside a single Vercel serverless function invocation will hit serverless execution timeouts; it would need batched chunking or a background job queue.
3. **Dashboard live aggregations (`COUNT`, `SUM`, 8-week `DATE_TRUNC`):** Aggregating 240k invoices on every dashboard load adds latency; partial indexes on `status = 'ISSUED'` and `paid_at` (plus monthly summary rollups) would be needed.
4. **Expired `sessions` rows:** Without periodic cleanup, `sessions` grows unbounded; requires a scheduled cleanup query on `expires_at < now()`.
