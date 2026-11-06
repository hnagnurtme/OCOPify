-- plan/10 step 3d, DR-0047. "Xử lý bồi hoàn" (Figma 287:11328) and "Đối soát
-- chênh lệch vận chuyển" (Figma 504:51006).
--
-- 1. refunds
--   refund_scope          FULL (every existing row) or PARTIAL. A partial
--                         refund is always against one sub-order.
--   prorata_basis_minor   the sub-order amount the partial refund is a share
--                         of, frozen at decision time so the ratio can be
--                         replayed after the sub-order changes.
--   vendor_borne_minor    who pays the refund: the vendor's share (taken from
--   platform_borne_minor  its net earning) and the platform's share (commission
--                         and platform discount handed back). Both or neither;
--                         when set they add up to amount_minor. Required on
--                         PARTIAL; optional on FULL, whose split the existing
--                         ledger code already implies.
--   The 0026 policy is unchanged: admin writes, vendor and buyer read their own.
--
-- 2. shipping_adjustments — the carrier billed a different weight or size than
--    declared. One adjustment per shipment. adjustment_minor = actual fee -
--    declared fee, may be negative (carrier overcharge refunded). Status:
--    PENDING -> DEDUCTED (taken from the vendor) | WAIVED, or DISPUTED (the
--    vendor contests it; note required). Composite FKs pin shipment and
--    sub-order to the same vendor, which needs (id, vendor_id) unique on
--    `shipments` (added here). Admin writes; a vendor reads its own rows.
--
-- Down (by hand): DROP TABLE shipping_adjustments; DROP INDEX
--   uq_shipments_id_vendor; ALTER TABLE refunds DROP CONSTRAINT
--   ck_refunds_scope, DROP CONSTRAINT ck_refunds_partial_sub_order,
--   DROP CONSTRAINT ck_refunds_allocation, DROP CONSTRAINT ck_refunds_partial_allocation,
--   DROP COLUMN refund_scope, DROP COLUMN prorata_basis_minor,
--   DROP COLUMN vendor_borne_minor, DROP COLUMN platform_borne_minor;

ALTER TABLE "refunds" ADD COLUMN IF NOT EXISTS "refund_scope" text DEFAULT 'FULL' NOT NULL;--> statement-breakpoint
ALTER TABLE "refunds" ADD COLUMN IF NOT EXISTS "prorata_basis_minor" bigint;--> statement-breakpoint
ALTER TABLE "refunds" ADD COLUMN IF NOT EXISTS "vendor_borne_minor" bigint;--> statement-breakpoint
ALTER TABLE "refunds" ADD COLUMN IF NOT EXISTS "platform_borne_minor" bigint;--> statement-breakpoint

ALTER TABLE "refunds" ADD CONSTRAINT "ck_refunds_scope" CHECK ("refund_scope" IN ('FULL', 'PARTIAL'));--> statement-breakpoint
ALTER TABLE "refunds" ADD CONSTRAINT "ck_refunds_partial_sub_order" CHECK (
  "refund_scope" <> 'PARTIAL' OR "sub_order_id" IS NOT NULL
);--> statement-breakpoint
ALTER TABLE "refunds" ADD CONSTRAINT "ck_refunds_allocation" CHECK (
  ("vendor_borne_minor" IS NULL) = ("platform_borne_minor" IS NULL)
  AND (
    "vendor_borne_minor" IS NULL
    OR (
      "vendor_borne_minor" >= 0
      AND "platform_borne_minor" >= 0
      AND "vendor_borne_minor" + "platform_borne_minor" = "amount_minor"
    )
  )
  AND ("prorata_basis_minor" IS NULL OR "prorata_basis_minor" >= "amount_minor")
);--> statement-breakpoint
ALTER TABLE "refunds" ADD CONSTRAINT "ck_refunds_partial_allocation" CHECK (
  "refund_scope" <> 'PARTIAL'
  OR ("vendor_borne_minor" IS NOT NULL AND "prorata_basis_minor" IS NOT NULL)
);--> statement-breakpoint

CREATE UNIQUE INDEX IF NOT EXISTS "uq_shipments_id_vendor" ON "shipments" ("id", "vendor_id");--> statement-breakpoint

CREATE TABLE IF NOT EXISTS "shipping_adjustments" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"shipment_id" uuid NOT NULL,
	"sub_order_id" uuid NOT NULL,
	"vendor_id" uuid NOT NULL REFERENCES "vendors"("id") ON DELETE RESTRICT,
	"declared_weight_grams" integer NOT NULL,
	"actual_weight_grams" integer NOT NULL,
	"declared_length_mm" integer,
	"declared_width_mm" integer,
	"declared_height_mm" integer,
	"actual_length_mm" integer,
	"actual_width_mm" integer,
	"actual_height_mm" integer,
	"declared_fee_minor" bigint NOT NULL,
	"actual_fee_minor" bigint NOT NULL,
	"adjustment_minor" bigint NOT NULL,
	"currency_code" char(3) DEFAULT 'VND' NOT NULL,
	"status" text DEFAULT 'PENDING' NOT NULL,
	"dispute_note" text,
	"resolved_at" timestamp with time zone,
	"resolved_by_user_id" uuid REFERENCES "users"("id") ON DELETE RESTRICT,
	"created_by_user_id" uuid NOT NULL REFERENCES "users"("id") ON DELETE RESTRICT,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "fk_shipping_adjustments_shipment_vendor" FOREIGN KEY ("shipment_id", "vendor_id")
		REFERENCES "shipments" ("id", "vendor_id") ON DELETE RESTRICT,
	CONSTRAINT "fk_shipping_adjustments_sub_order_vendor" FOREIGN KEY ("sub_order_id", "vendor_id")
		REFERENCES "sub_orders" ("id", "vendor_id") ON DELETE RESTRICT,
	CONSTRAINT "ck_shipping_adjustments_status" CHECK ("status" IN ('PENDING', 'DEDUCTED', 'DISPUTED', 'WAIVED')),
	CONSTRAINT "ck_shipping_adjustments_measures" CHECK (
		"declared_weight_grams" >= 0
		AND "actual_weight_grams" >= 0
		AND coalesce("declared_length_mm", 0) >= 0
		AND coalesce("declared_width_mm", 0) >= 0
		AND coalesce("declared_height_mm", 0) >= 0
		AND coalesce("actual_length_mm", 0) >= 0
		AND coalesce("actual_width_mm", 0) >= 0
		AND coalesce("actual_height_mm", 0) >= 0
	),
	CONSTRAINT "ck_shipping_adjustments_fees" CHECK (
		"declared_fee_minor" >= 0
		AND "actual_fee_minor" >= 0
		AND "adjustment_minor" = "actual_fee_minor" - "declared_fee_minor"
	),
	CONSTRAINT "ck_shipping_adjustments_resolution" CHECK (
		("resolved_at" IS NULL) = ("resolved_by_user_id" IS NULL)
		AND (("status" IN ('DEDUCTED', 'WAIVED')) = ("resolved_at" IS NOT NULL))
	),
	CONSTRAINT "ck_shipping_adjustments_dispute_note" CHECK (
		"status" <> 'DISPUTED' OR length(btrim(coalesce("dispute_note", ''))) > 0
	)
);--> statement-breakpoint

CREATE UNIQUE INDEX IF NOT EXISTS "uq_shipping_adjustments_shipment" ON "shipping_adjustments" ("shipment_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_shipping_adjustments_vendor_status" ON "shipping_adjustments" ("vendor_id", "status");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_shipping_adjustments_status_created" ON "shipping_adjustments" ("status", "created_at");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_shipping_adjustments_sub_order" ON "shipping_adjustments" ("sub_order_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_shipping_adjustments_created_by" ON "shipping_adjustments" ("created_by_user_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_shipping_adjustments_resolved_by" ON "shipping_adjustments" ("resolved_by_user_id") WHERE "resolved_by_user_id" IS NOT NULL;--> statement-breakpoint

CREATE TRIGGER trg_shipping_adjustments_updated_at
BEFORE UPDATE ON public.shipping_adjustments
FOR EACH ROW
EXECUTE FUNCTION public.set_homepage_updated_at();--> statement-breakpoint

CREATE TRIGGER trg_shipping_adjustments_deny_non_admin_delete
BEFORE DELETE ON public.shipping_adjustments
FOR EACH ROW
EXECUTE FUNCTION public.deny_non_admin_delete();--> statement-breakpoint

ALTER TABLE public.shipping_adjustments ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE public.shipping_adjustments FORCE ROW LEVEL SECURITY;--> statement-breakpoint
DROP POLICY IF EXISTS shipping_adjustments_access_policy ON public.shipping_adjustments;--> statement-breakpoint
CREATE POLICY shipping_adjustments_access_policy
ON public.shipping_adjustments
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

GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.shipping_adjustments TO boilerplate_app;--> statement-breakpoint
GRANT SELECT ON TABLE public.shipping_adjustments TO boilerplate_readonly;
