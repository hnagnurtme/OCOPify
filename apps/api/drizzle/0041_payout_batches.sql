-- plan/10 step 3c, Q47, DR-0047. "Đối soát & Chi trả" (Figma 287:10966,
-- 287:14345, 287:14346, 504:51690): the finance desk groups eligible sub-orders
-- into a payout period, approves each vendor's line singly or in bulk, and
-- locks the figures.
--
--   payout_batches           one payout period. `locked_at` is "khoá số liệu":
--                            once set, the service stops recomputing items.
--                            APPROVED and PAID need both the lock and an
--                            approver. One live batch per period.
--   payout_items             one vendor's line in a batch. Q47: the
--                            beneficiary account is copied from the vendor's
--                            approved application when the period is drawn up
--                            (`vendors` has no bank columns), so a later edit
--                            never rewrites what was paid. The copy may be
--                            missing (old vendors); a line can then not be
--                            approved. `payment_order_code` is "mã lệnh chi".
--   payout_item_sub_orders   the statement by sub-order. A sub-order belongs to
--                            one payout line ever (unique `sub_order_id`);
--                            cancelling a batch deletes its lines first.
--
-- Vendor consistency is declarative: composite FKs pin each sub-order line to
-- the same vendor as its item and its sub-order. That needs unique indexes on
-- (id, vendor_id) of `sub_orders` and `payout_items`, added here (id is
-- already unique, so they only widen the key).
--
-- RLS: one policy per table. Admin reads and writes; a vendor reads its own
-- lines (its payout statement); nobody else sees anything. A FOR ALL policy
-- lets DELETE through on USING alone, so `deny_non_admin_delete()` (new,
-- reused by later migrations) refuses DELETE outside admin mode.
--
-- Down (by hand): DROP TABLE payout_item_sub_orders, payout_items,
--   payout_batches; DROP INDEX uq_sub_orders_id_vendor;
--   DROP FUNCTION deny_non_admin_delete();

CREATE OR REPLACE FUNCTION public.deny_non_admin_delete()
RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF current_user = 'boilerplate_app'
     AND current_setting('app.access_mode', true) IS DISTINCT FROM 'admin' THEN
    RAISE EXCEPTION 'only admin mode may delete from %', TG_TABLE_NAME
      USING ERRCODE = 'insufficient_privilege';
  END IF;
  RETURN OLD;
END;
$$;--> statement-breakpoint

CREATE UNIQUE INDEX IF NOT EXISTS "uq_sub_orders_id_vendor" ON "sub_orders" ("id", "vendor_id");--> statement-breakpoint

CREATE TABLE IF NOT EXISTS "payout_batches" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"batch_code" text NOT NULL,
	"period_start" date NOT NULL,
	"period_end" date NOT NULL,
	"status" text DEFAULT 'DRAFT' NOT NULL,
	"item_count" integer DEFAULT 0 NOT NULL,
	"total_net_minor" bigint DEFAULT 0 NOT NULL,
	"currency_code" char(3) DEFAULT 'VND' NOT NULL,
	"locked_at" timestamp with time zone,
	"locked_by_user_id" uuid REFERENCES "users"("id") ON DELETE RESTRICT,
	"approved_at" timestamp with time zone,
	"approved_by_user_id" uuid REFERENCES "users"("id") ON DELETE RESTRICT,
	"paid_at" timestamp with time zone,
	"note" text,
	"created_by_user_id" uuid NOT NULL REFERENCES "users"("id") ON DELETE RESTRICT,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "ck_payout_batches_status" CHECK ("status" IN ('DRAFT', 'PENDING_APPROVAL', 'APPROVED', 'PAID', 'CANCELLED')),
	CONSTRAINT "ck_payout_batches_period" CHECK ("period_end" >= "period_start"),
	CONSTRAINT "ck_payout_batches_code" CHECK (length(btrim("batch_code")) > 0),
	CONSTRAINT "ck_payout_batches_totals" CHECK ("item_count" >= 0 AND "total_net_minor" >= 0),
	CONSTRAINT "ck_payout_batches_lock_actor" CHECK (("locked_at" IS NULL) = ("locked_by_user_id" IS NULL)),
	CONSTRAINT "ck_payout_batches_approval_actor" CHECK (("approved_at" IS NULL) = ("approved_by_user_id" IS NULL)),
	CONSTRAINT "ck_payout_batches_approved_locked" CHECK (
		"status" NOT IN ('APPROVED', 'PAID') OR ("approved_at" IS NOT NULL AND "locked_at" IS NOT NULL)
	),
	CONSTRAINT "ck_payout_batches_paid" CHECK (("status" = 'PAID') = ("paid_at" IS NOT NULL))
);--> statement-breakpoint

CREATE UNIQUE INDEX IF NOT EXISTS "uq_payout_batches_code" ON "payout_batches" ("batch_code");--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "uq_payout_batches_live_period" ON "payout_batches" ("period_start", "period_end") WHERE "status" <> 'CANCELLED';--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_payout_batches_status" ON "payout_batches" ("status", "period_end");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_payout_batches_created_by" ON "payout_batches" ("created_by_user_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_payout_batches_approved_by" ON "payout_batches" ("approved_by_user_id") WHERE "approved_by_user_id" IS NOT NULL;--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_payout_batches_locked_by" ON "payout_batches" ("locked_by_user_id") WHERE "locked_by_user_id" IS NOT NULL;--> statement-breakpoint

CREATE TABLE IF NOT EXISTS "payout_items" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"batch_id" uuid NOT NULL REFERENCES "payout_batches"("id") ON DELETE RESTRICT,
	"vendor_id" uuid NOT NULL REFERENCES "vendors"("id") ON DELETE RESTRICT,
	"status" text DEFAULT 'PENDING' NOT NULL,
	"order_count" integer DEFAULT 0 NOT NULL,
	"gross_amount_minor" bigint NOT NULL,
	"commission_amount_minor" bigint DEFAULT 0 NOT NULL,
	"deduction_amount_minor" bigint DEFAULT 0 NOT NULL,
	"net_amount_minor" bigint NOT NULL,
	"currency_code" char(3) DEFAULT 'VND' NOT NULL,
	"source_application_id" uuid REFERENCES "vendor_applications"("id") ON DELETE RESTRICT,
	"beneficiary_bank_code" text,
	"beneficiary_bank_name" text,
	"beneficiary_account_number" text,
	"beneficiary_account_holder" text,
	"payment_order_code" text,
	"approved_at" timestamp with time zone,
	"approved_by_user_id" uuid REFERENCES "users"("id") ON DELETE RESTRICT,
	"paid_at" timestamp with time zone,
	"note" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "ck_payout_items_status" CHECK ("status" IN ('PENDING', 'APPROVED', 'PAID', 'FAILED', 'ON_HOLD')),
	CONSTRAINT "ck_payout_items_amounts" CHECK (
		"order_count" >= 0
		AND "gross_amount_minor" >= 0
		AND "commission_amount_minor" >= 0
		AND "deduction_amount_minor" >= 0
		AND "net_amount_minor" >= 0
		AND "net_amount_minor" = "gross_amount_minor" - "commission_amount_minor" - "deduction_amount_minor"
	),
	CONSTRAINT "ck_payout_items_approval_actor" CHECK (("approved_at" IS NULL) = ("approved_by_user_id" IS NULL)),
	CONSTRAINT "ck_payout_items_approved" CHECK (
		"status" NOT IN ('APPROVED', 'PAID')
		OR (
			"approved_at" IS NOT NULL
			AND "beneficiary_bank_code" IS NOT NULL
			AND "beneficiary_account_number" IS NOT NULL
			AND "beneficiary_account_holder" IS NOT NULL
		)
	),
	CONSTRAINT "ck_payout_items_paid" CHECK (("status" = 'PAID') = ("paid_at" IS NOT NULL)),
	CONSTRAINT "ck_payout_items_paid_order" CHECK ("status" <> 'PAID' OR "payment_order_code" IS NOT NULL)
);--> statement-breakpoint

CREATE UNIQUE INDEX IF NOT EXISTS "uq_payout_items_batch_vendor" ON "payout_items" ("batch_id", "vendor_id");--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "uq_payout_items_id_vendor" ON "payout_items" ("id", "vendor_id");--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "uq_payout_items_payment_order_code" ON "payout_items" ("payment_order_code") WHERE "payment_order_code" IS NOT NULL;--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_payout_items_vendor" ON "payout_items" ("vendor_id", "created_at");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_payout_items_batch_status" ON "payout_items" ("batch_id", "status");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_payout_items_source_application" ON "payout_items" ("source_application_id") WHERE "source_application_id" IS NOT NULL;--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_payout_items_approved_by" ON "payout_items" ("approved_by_user_id") WHERE "approved_by_user_id" IS NOT NULL;--> statement-breakpoint

CREATE TABLE IF NOT EXISTS "payout_item_sub_orders" (
	"payout_item_id" uuid NOT NULL,
	"sub_order_id" uuid NOT NULL,
	"vendor_id" uuid NOT NULL REFERENCES "vendors"("id") ON DELETE RESTRICT,
	"net_amount_minor" bigint NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "payout_item_sub_orders_pkey" PRIMARY KEY ("payout_item_id", "sub_order_id"),
	CONSTRAINT "fk_payout_item_sub_orders_item_vendor" FOREIGN KEY ("payout_item_id", "vendor_id")
		REFERENCES "payout_items" ("id", "vendor_id") ON DELETE RESTRICT,
	CONSTRAINT "fk_payout_item_sub_orders_sub_order_vendor" FOREIGN KEY ("sub_order_id", "vendor_id")
		REFERENCES "sub_orders" ("id", "vendor_id") ON DELETE RESTRICT,
	CONSTRAINT "ck_payout_item_sub_orders_amount" CHECK ("net_amount_minor" >= 0)
);--> statement-breakpoint

CREATE UNIQUE INDEX IF NOT EXISTS "uq_payout_item_sub_orders_sub_order" ON "payout_item_sub_orders" ("sub_order_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_payout_item_sub_orders_vendor" ON "payout_item_sub_orders" ("vendor_id");--> statement-breakpoint

CREATE TRIGGER trg_payout_batches_updated_at
BEFORE UPDATE ON public.payout_batches
FOR EACH ROW
EXECUTE FUNCTION public.set_homepage_updated_at();--> statement-breakpoint

CREATE TRIGGER trg_payout_items_updated_at
BEFORE UPDATE ON public.payout_items
FOR EACH ROW
EXECUTE FUNCTION public.set_homepage_updated_at();--> statement-breakpoint

CREATE TRIGGER trg_payout_items_deny_non_admin_delete
BEFORE DELETE ON public.payout_items
FOR EACH ROW
EXECUTE FUNCTION public.deny_non_admin_delete();--> statement-breakpoint

CREATE TRIGGER trg_payout_item_sub_orders_deny_non_admin_delete
BEFORE DELETE ON public.payout_item_sub_orders
FOR EACH ROW
EXECUTE FUNCTION public.deny_non_admin_delete();--> statement-breakpoint

-- payout_batches: platform staff only.
ALTER TABLE public.payout_batches ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE public.payout_batches FORCE ROW LEVEL SECURITY;--> statement-breakpoint
DROP POLICY IF EXISTS payout_batches_access_policy ON public.payout_batches;--> statement-breakpoint
CREATE POLICY payout_batches_access_policy
ON public.payout_batches
FOR ALL
TO boilerplate_app, boilerplate_owner
USING (
  CASE WHEN current_user = 'boilerplate_owner' THEN true ELSE
    current_setting('app.access_mode', true) = 'admin'
  END
)
WITH CHECK (
  CASE WHEN current_user = 'boilerplate_owner' THEN true ELSE
    current_setting('app.access_mode', true) = 'admin'
  END
);--> statement-breakpoint

-- payout_items: admin writes; a vendor reads its own lines.
ALTER TABLE public.payout_items ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE public.payout_items FORCE ROW LEVEL SECURITY;--> statement-breakpoint
DROP POLICY IF EXISTS payout_items_access_policy ON public.payout_items;--> statement-breakpoint
CREATE POLICY payout_items_access_policy
ON public.payout_items
FOR ALL
TO boilerplate_app, boilerplate_owner
USING (
  CASE WHEN current_user = 'boilerplate_owner' THEN true ELSE
    current_setting('app.access_mode', true) = 'admin'
    OR (
      current_setting('app.access_mode', true) = 'vendor'
      AND vendor_id = NULLIF(current_setting('app.vendor_id', true), '')::uuid
    )
  END
)
WITH CHECK (
  CASE WHEN current_user = 'boilerplate_owner' THEN true ELSE
    current_setting('app.access_mode', true) = 'admin'
  END
);--> statement-breakpoint

-- payout_item_sub_orders: same rule as payout_items.
ALTER TABLE public.payout_item_sub_orders ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE public.payout_item_sub_orders FORCE ROW LEVEL SECURITY;--> statement-breakpoint
DROP POLICY IF EXISTS payout_item_sub_orders_access_policy ON public.payout_item_sub_orders;--> statement-breakpoint
CREATE POLICY payout_item_sub_orders_access_policy
ON public.payout_item_sub_orders
FOR ALL
TO boilerplate_app, boilerplate_owner
USING (
  CASE WHEN current_user = 'boilerplate_owner' THEN true ELSE
    current_setting('app.access_mode', true) = 'admin'
    OR (
      current_setting('app.access_mode', true) = 'vendor'
      AND vendor_id = NULLIF(current_setting('app.vendor_id', true), '')::uuid
    )
  END
)
WITH CHECK (
  CASE WHEN current_user = 'boilerplate_owner' THEN true ELSE
    current_setting('app.access_mode', true) = 'admin'
  END
);--> statement-breakpoint

GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.payout_batches, public.payout_items, public.payout_item_sub_orders TO boilerplate_app;--> statement-breakpoint
GRANT SELECT ON TABLE public.payout_batches, public.payout_items, public.payout_item_sub_orders TO boilerplate_readonly;
