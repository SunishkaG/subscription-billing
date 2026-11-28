-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- Extensions
CREATE EXTENSION IF NOT EXISTS "btree_gist";

-- CreateEnum
CREATE TYPE "Role" AS ENUM ('BILLING_ADMIN', 'ACCOUNT_MANAGER');

-- CreateEnum
CREATE TYPE "BillingCycle" AS ENUM ('MONTHLY', 'ANNUAL');

-- CreateEnum
CREATE TYPE "InvoiceStatus" AS ENUM ('DRAFT', 'ISSUED', 'PAID', 'VOID');

-- CreateEnum
CREATE TYPE "TimelineEventType" AS ENUM ('CREATED', 'STATUS_CHANGED', 'CREDIT_NOTE_ISSUED', 'NOTE_ADDED', 'DUE_DATE_CHANGED');

-- Sequence for human-readable invoice numbers
CREATE SEQUENCE IF NOT EXISTS "invoice_number_seq" START WITH 1001;

-- CreateTable
CREATE TABLE "users" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "email" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "password_hash" TEXT NOT NULL,
    "role" "Role" NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "users_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "sessions" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "token_hash" TEXT NOT NULL,
    "user_id" UUID NOT NULL,
    "expires_at" TIMESTAMPTZ(6) NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "sessions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "subscriptions" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "customer_name" TEXT NOT NULL,
    "billing_email" TEXT NOT NULL,
    "plan_name" TEXT NOT NULL,
    "billing_cycle" "BillingCycle" NOT NULL,
    "price" DECIMAL(12,2) NOT NULL,
    "start_date" DATE NOT NULL,
    "owner_id" UUID NOT NULL,
    "archived_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "subscriptions_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "subscriptions_price_positive" CHECK ("price" > 0)
);

-- CreateTable
CREATE TABLE "subscription_collaborators" (
    "subscription_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "subscription_collaborators_pkey" PRIMARY KEY ("subscription_id","user_id")
);

-- CreateTable
CREATE TABLE "invoices" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "invoice_number" TEXT NOT NULL,
    "subscription_id" UUID NOT NULL,
    "period_start" DATE NOT NULL,
    "period_end" DATE NOT NULL,
    "amount" DECIMAL(12,2) NOT NULL,
    "due_date" DATE NOT NULL,
    "status" "InvoiceStatus" NOT NULL DEFAULT 'DRAFT',
    "issued_at" TIMESTAMPTZ(6),
    "paid_at" TIMESTAMPTZ(6),
    "voided_at" TIMESTAMPTZ(6),
    "void_reason" TEXT,
    "snapshot_customer_name" TEXT,
    "snapshot_billing_email" TEXT,
    "snapshot_plan_name" TEXT,
    "snapshot_billing_cycle" "BillingCycle",
    "alert_dismissed_at" TIMESTAMPTZ(6),
    "alert_dismissed_by_id" UUID,
    "created_by_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "invoices_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "invoices_amount_positive" CHECK ("amount" > 0),
    CONSTRAINT "invoices_period_valid" CHECK ("period_end" >= "period_start"),
    CONSTRAINT "invoices_void_reason_required" CHECK (
        "status" <> 'VOID'
        OR ("void_reason" IS NOT NULL AND length(btrim("void_reason")) > 0)
    )
);

-- CreateTable
CREATE TABLE "credit_notes" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "invoice_id" UUID NOT NULL,
    "amount" DECIMAL(12,2) NOT NULL,
    "reason" TEXT NOT NULL,
    "issued_by_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "credit_notes_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "credit_notes_amount_positive" CHECK ("amount" > 0),
    CONSTRAINT "credit_notes_reason_required" CHECK (length(btrim("reason")) > 0)
);

-- CreateTable
CREATE TABLE "invoice_timeline_events" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "invoice_id" UUID NOT NULL,
    "event_type" "TimelineEventType" NOT NULL,
    "old_status" "InvoiceStatus",
    "new_status" "InvoiceStatus",
    "actor_id" UUID NOT NULL,
    "note" TEXT,
    "credit_note_id" UUID,
    "credit_note_amount" DECIMAL(12,2),
    "credit_note_reason" TEXT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "invoice_timeline_events_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "users_email_key" ON "users"("email");

-- CreateIndex
CREATE UNIQUE INDEX "sessions_token_hash_key" ON "sessions"("token_hash");

-- CreateIndex
CREATE INDEX "sessions_user_id_idx" ON "sessions"("user_id");

-- CreateIndex
CREATE INDEX "sessions_expires_at_idx" ON "sessions"("expires_at");

-- CreateIndex
CREATE INDEX "subscriptions_owner_id_idx" ON "subscriptions"("owner_id");

-- CreateIndex
CREATE INDEX "subscriptions_archived_at_idx" ON "subscriptions"("archived_at");

-- CreateIndex
CREATE INDEX "subscription_collaborators_user_id_idx" ON "subscription_collaborators"("user_id");

-- CreateIndex
CREATE UNIQUE INDEX "invoices_invoice_number_key" ON "invoices"("invoice_number");

-- CreateIndex
CREATE INDEX "invoices_subscription_id_idx" ON "invoices"("subscription_id");

-- CreateIndex
CREATE INDEX "invoices_status_due_date_idx" ON "invoices"("status", "due_date");

-- CreateIndex
CREATE INDEX "invoices_paid_at_idx" ON "invoices"("paid_at");

-- Partial unique index and exclusion constraint guarding against duplicate/overlapping non-void periods
CREATE UNIQUE INDEX "invoices_active_exact_period_uq"
    ON "invoices"("subscription_id", "period_start", "period_end")
    WHERE "status" <> 'VOID';

ALTER TABLE "invoices"
    ADD CONSTRAINT "invoices_no_overlapping_non_void_period"
    EXCLUDE USING gist (
        "subscription_id" WITH =,
        daterange("period_start", "period_end", '[]') WITH &&
    )
    WHERE ("status" <> 'VOID');

-- CreateIndex
CREATE INDEX "credit_notes_invoice_id_idx" ON "credit_notes"("invoice_id");

-- CreateIndex
CREATE INDEX "invoice_timeline_events_invoice_id_created_at_idx" ON "invoice_timeline_events"("invoice_id", "created_at");

-- AddForeignKey (all ON DELETE RESTRICT to prevent cascading deletion of financial history)
ALTER TABLE "sessions" ADD CONSTRAINT "sessions_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "subscriptions" ADD CONSTRAINT "subscriptions_owner_id_fkey" FOREIGN KEY ("owner_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "subscription_collaborators" ADD CONSTRAINT "subscription_collaborators_subscription_id_fkey" FOREIGN KEY ("subscription_id") REFERENCES "subscriptions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "subscription_collaborators" ADD CONSTRAINT "subscription_collaborators_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "invoices" ADD CONSTRAINT "invoices_subscription_id_fkey" FOREIGN KEY ("subscription_id") REFERENCES "subscriptions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "invoices" ADD CONSTRAINT "invoices_alert_dismissed_by_id_fkey" FOREIGN KEY ("alert_dismissed_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "invoices" ADD CONSTRAINT "invoices_created_by_id_fkey" FOREIGN KEY ("created_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "credit_notes" ADD CONSTRAINT "credit_notes_invoice_id_fkey" FOREIGN KEY ("invoice_id") REFERENCES "invoices"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "credit_notes" ADD CONSTRAINT "credit_notes_issued_by_id_fkey" FOREIGN KEY ("issued_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "invoice_timeline_events" ADD CONSTRAINT "invoice_timeline_events_invoice_id_fkey" FOREIGN KEY ("invoice_id") REFERENCES "invoices"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "invoice_timeline_events" ADD CONSTRAINT "invoice_timeline_events_actor_id_fkey" FOREIGN KEY ("actor_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "invoice_timeline_events" ADD CONSTRAINT "invoice_timeline_events_credit_note_id_fkey" FOREIGN KEY ("credit_note_id") REFERENCES "credit_notes"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Trigger function: enforce invoice lifecycle immutability and legal transitions
CREATE OR REPLACE FUNCTION "enforce_invoice_immutability"()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
    IF TG_OP = 'DELETE' THEN
        RAISE EXCEPTION 'Invoices cannot be deleted';
    END IF;

    IF OLD."status" = 'PAID' THEN
        RAISE EXCEPTION 'Paid invoices are immutable and cannot be modified';
    END IF;

    IF OLD."status" = 'VOID' THEN
        RAISE EXCEPTION 'Void invoices cannot be modified';
    END IF;

    IF NEW."status" IS DISTINCT FROM OLD."status" THEN
        IF NOT (
            (OLD."status" = 'DRAFT' AND NEW."status" IN ('ISSUED', 'VOID'))
            OR (OLD."status" = 'ISSUED' AND NEW."status" IN ('PAID', 'VOID'))
        ) THEN
            RAISE EXCEPTION 'Illegal invoice status transition from % to %', OLD."status", NEW."status";
        END IF;
    END IF;

    IF OLD."status" <> 'DRAFT' THEN
        IF NEW."subscription_id" IS DISTINCT FROM OLD."subscription_id" THEN
            RAISE EXCEPTION 'subscription_id cannot be changed after invoice leaves DRAFT';
        END IF;
        IF NEW."period_start" IS DISTINCT FROM OLD."period_start"
            OR NEW."period_end" IS DISTINCT FROM OLD."period_end"
            OR NEW."amount" IS DISTINCT FROM OLD."amount" THEN
            RAISE EXCEPTION 'Billing period and amount are locked once an invoice leaves DRAFT';
        END IF;
    END IF;

    RETURN NEW;
END;
$$;

CREATE TRIGGER "invoices_immutability_trigger"
BEFORE UPDATE OR DELETE ON "invoices"
FOR EACH ROW
EXECUTE FUNCTION "enforce_invoice_immutability"();

-- Trigger function: enforce append-only audit tables
CREATE OR REPLACE FUNCTION "reject_append_only_mutation"()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
    RAISE EXCEPTION '% is append-only and cannot be modified or deleted', TG_TABLE_NAME;
END;
$$;

CREATE TRIGGER "invoice_timeline_events_append_only_trigger"
BEFORE UPDATE OR DELETE ON "invoice_timeline_events"
FOR EACH ROW
EXECUTE FUNCTION "reject_append_only_mutation"();

CREATE TRIGGER "credit_notes_append_only_trigger"
BEFORE UPDATE OR DELETE ON "credit_notes"
FOR EACH ROW
EXECUTE FUNCTION "reject_append_only_mutation"();

-- Row Level Security: block Supabase public Data API (anon/authenticated have no policies)
ALTER TABLE "users" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "sessions" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "subscriptions" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "subscription_collaborators" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "invoices" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "credit_notes" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "invoice_timeline_events" ENABLE ROW LEVEL SECURITY;
