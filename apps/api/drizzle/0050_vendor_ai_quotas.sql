-- 0050_vendor_ai_quotas.sql
-- Quỹ lượt sử dụng AI và lịch sử mua gói AI VietQR cho Gian hàng (Vendor)

CREATE TABLE IF NOT EXISTS "vendor_ai_quotas" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"vendor_id" uuid NOT NULL REFERENCES "vendors"("id") ON DELETE RESTRICT,
	"current_plan_code" text DEFAULT 'FREE_STARTER' NOT NULL,
	"total_granted_credits" integer DEFAULT 10 NOT NULL,
	"used_credits" integer DEFAULT 0 NOT NULL,
	"remaining_credits" integer DEFAULT 10 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "uq_vendor_ai_quotas_vendor_id" UNIQUE("vendor_id"),
	CONSTRAINT "ck_vendor_ai_quotas_plan_code" CHECK ("current_plan_code" IN ('FREE_STARTER', 'AI_PACK_30', 'AI_PACK_100', 'AI_PACK_300')),
	CONSTRAINT "ck_vendor_ai_quotas_total_granted" CHECK ("total_granted_credits" >= 0),
	CONSTRAINT "ck_vendor_ai_quotas_used" CHECK ("used_credits" >= 0),
	CONSTRAINT "ck_vendor_ai_quotas_remaining" CHECK ("remaining_credits" >= 0)
);--> statement-breakpoint

CREATE TABLE IF NOT EXISTS "vendor_ai_purchases" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"vendor_id" uuid NOT NULL REFERENCES "vendors"("id") ON DELETE RESTRICT,
	"purchased_by_user_id" uuid NOT NULL REFERENCES "users"("id") ON DELETE RESTRICT,
	"plan_code" text NOT NULL,
	"plan_name" text NOT NULL,
	"credits_added" integer NOT NULL,
	"price_minor" bigint NOT NULL,
	"currency_code" char(3) DEFAULT 'VND' NOT NULL,
	"payment_method" text DEFAULT 'VIETQR' NOT NULL,
	"transfer_reference" text NOT NULL,
	"status" text DEFAULT 'COMPLETED' NOT NULL,
	"idempotency_key" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "ck_vendor_ai_purchases_plan_code" CHECK ("plan_code" IN ('AI_PACK_30', 'AI_PACK_100', 'AI_PACK_300')),
	CONSTRAINT "ck_vendor_ai_purchases_payment_method" CHECK ("payment_method" IN ('VIETQR')),
	CONSTRAINT "ck_vendor_ai_purchases_status" CHECK ("status" IN ('COMPLETED', 'PENDING', 'CANCELLED')),
	CONSTRAINT "ck_vendor_ai_purchases_credits_positive" CHECK ("credits_added" > 0),
	CONSTRAINT "ck_vendor_ai_purchases_price_minor" CHECK ("price_minor" > 0)
);--> statement-breakpoint

CREATE UNIQUE INDEX IF NOT EXISTS "uq_vendor_ai_purchases_idempotency" ON "vendor_ai_purchases" ("vendor_id", "idempotency_key");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_vendor_ai_purchases_vendor_created" ON "vendor_ai_purchases" ("vendor_id", "created_at");--> statement-breakpoint

CREATE TRIGGER trg_vendor_ai_quotas_updated_at
BEFORE UPDATE ON public.vendor_ai_quotas
FOR EACH ROW
EXECUTE FUNCTION public.set_homepage_updated_at();--> statement-breakpoint

CREATE TRIGGER trg_vendor_ai_quotas_deny_non_admin_delete
BEFORE DELETE ON public.vendor_ai_quotas
FOR EACH ROW
EXECUTE FUNCTION public.deny_non_admin_delete();--> statement-breakpoint

CREATE TRIGGER trg_vendor_ai_purchases_deny_non_admin_delete
BEFORE DELETE ON public.vendor_ai_purchases
FOR EACH ROW
EXECUTE FUNCTION public.deny_non_admin_delete();--> statement-breakpoint

ALTER TABLE public.vendor_ai_quotas ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE public.vendor_ai_quotas FORCE ROW LEVEL SECURITY;--> statement-breakpoint

DROP POLICY IF EXISTS vendor_ai_quotas_access_policy ON public.vendor_ai_quotas;--> statement-breakpoint
CREATE POLICY vendor_ai_quotas_access_policy
ON public.vendor_ai_quotas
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
    OR (
      current_setting('app.access_mode', true) = 'vendor'
      AND vendor_id = NULLIF(current_setting('app.vendor_id', true), '')::uuid
    )
  END
);--> statement-breakpoint

ALTER TABLE public.vendor_ai_purchases ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE public.vendor_ai_purchases FORCE ROW LEVEL SECURITY;--> statement-breakpoint

DROP POLICY IF EXISTS vendor_ai_purchases_access_policy ON public.vendor_ai_purchases;--> statement-breakpoint
CREATE POLICY vendor_ai_purchases_access_policy
ON public.vendor_ai_purchases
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
    OR (
      current_setting('app.access_mode', true) = 'vendor'
      AND vendor_id = NULLIF(current_setting('app.vendor_id', true), '')::uuid
    )
  END
);
