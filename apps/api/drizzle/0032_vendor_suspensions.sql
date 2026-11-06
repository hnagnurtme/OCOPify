-- Q32 (plan/09 §7.1): a platform admin can suspend a vendor by hand. A
-- suspension hides every product of the vendor from the storefront for at
-- least seven days, and only PLATFORM_ADMIN can lift it, after that mark.
-- This reverses DR-0013 Q-V4, which refused a suspension model while `orders`
-- did not exist.
--
-- Hiding is done by `vendors.operational_status = 'OFFLINE'`, which
-- `catalog_product_is_public` (0006) already treats as not public. This table
-- is the memory the status column lacks: who suspended, why, and the earliest
-- moment it may be lifted. `VendorsService.updateOperation` refuses
-- READY_FOR_SALE while a row here is still open.
--
-- Down (by hand): DROP TABLE public.vendor_suspensions;

CREATE TABLE IF NOT EXISTS "vendor_suspensions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"vendor_id" uuid NOT NULL REFERENCES "vendors"("id") ON DELETE RESTRICT,
	"reason" text NOT NULL,
	"source" text DEFAULT 'MANUAL' NOT NULL,
	"starts_at" timestamp with time zone DEFAULT now() NOT NULL,
	"min_lifted_at" timestamp with time zone NOT NULL,
	"lifted_at" timestamp with time zone,
	"lifted_by_user_id" uuid REFERENCES "users"("id") ON DELETE RESTRICT,
	"lift_note" text,
	"created_by_user_id" uuid NOT NULL REFERENCES "users"("id") ON DELETE RESTRICT,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "ck_vendor_suspensions_reason" CHECK (length(btrim("reason")) > 0),
	CONSTRAINT "ck_vendor_suspensions_source" CHECK ("source" IN ('MANUAL')),
	CONSTRAINT "ck_vendor_suspensions_min_duration" CHECK ("min_lifted_at" >= "starts_at" + interval '7 days'),
	CONSTRAINT "ck_vendor_suspensions_lift_after_min" CHECK ("lifted_at" IS NULL OR "lifted_at" >= "min_lifted_at"),
	CONSTRAINT "ck_vendor_suspensions_lift_actor" CHECK (("lifted_at" IS NULL) = ("lifted_by_user_id" IS NULL))
);--> statement-breakpoint

-- At most one open suspension per vendor.
CREATE UNIQUE INDEX IF NOT EXISTS "uq_vendor_suspensions_open_vendor" ON "vendor_suspensions" ("vendor_id") WHERE "lifted_at" IS NULL;--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_vendor_suspensions_vendor_starts" ON "vendor_suspensions" ("vendor_id", "starts_at");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_vendor_suspensions_created_by" ON "vendor_suspensions" ("created_by_user_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_vendor_suspensions_lifted_by" ON "vendor_suspensions" ("lifted_by_user_id");--> statement-breakpoint

ALTER TABLE public.vendor_suspensions ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE public.vendor_suspensions FORCE ROW LEVEL SECURITY;--> statement-breakpoint

DROP POLICY IF EXISTS vendor_suspensions_access_policy ON public.vendor_suspensions;--> statement-breakpoint
CREATE POLICY vendor_suspensions_access_policy
ON public.vendor_suspensions
FOR ALL
TO boilerplate_app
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

GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.vendor_suspensions TO boilerplate_app;--> statement-breakpoint
GRANT SELECT ON TABLE public.vendor_suspensions TO boilerplate_readonly;
