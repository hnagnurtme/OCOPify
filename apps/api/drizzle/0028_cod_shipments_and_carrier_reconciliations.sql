-- 1. carrier_reconciliations
CREATE TABLE IF NOT EXISTS "carrier_reconciliations" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"reconciliation_code" text NOT NULL,
	"carrier_code" text NOT NULL,
	"total_shipments_count" integer DEFAULT 0 NOT NULL,
	"total_cod_collected_minor" bigint DEFAULT 0 NOT NULL,
	"total_shipping_fee_deducted_minor" bigint DEFAULT 0 NOT NULL,
	"net_expected_payout_minor" bigint DEFAULT 0 NOT NULL,
	"actual_received_amount_minor" bigint DEFAULT 0 NOT NULL,
	"discrepancy_amount_minor" bigint DEFAULT 0 NOT NULL,
	"status" text DEFAULT 'DRAFT' NOT NULL,
	"bank_transfer_reference" text,
	"settled_at" timestamp with time zone,
	"notes" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "ck_carrier_reconciliations_status" CHECK ("status" IN ('DRAFT', 'MATCHED', 'DISCREPANCY', 'SETTLED')),
	CONSTRAINT "ck_carrier_reconciliations_code" CHECK (length(btrim("reconciliation_code")) > 0)
);--> statement-breakpoint

CREATE UNIQUE INDEX IF NOT EXISTS "uq_carrier_reconciliations_code" ON "carrier_reconciliations" ("reconciliation_code");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_carrier_reconciliations_carrier_status" ON "carrier_reconciliations" ("carrier_code", "status");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_carrier_reconciliations_settled_at" ON "carrier_reconciliations" ("settled_at");--> statement-breakpoint

-- 2. sub_orders
ALTER TABLE "sub_orders" ADD COLUMN IF NOT EXISTS "payout_status" text DEFAULT 'HOLDING' NOT NULL;--> statement-breakpoint
ALTER TABLE "sub_orders" DROP CONSTRAINT IF EXISTS "ck_sub_orders_payout_status";--> statement-breakpoint
ALTER TABLE "sub_orders" ADD CONSTRAINT "ck_sub_orders_payout_status" CHECK ("payout_status" IN ('HOLDING', 'ELIGIBLE', 'PROCESSING', 'PAID', 'ON_HOLD'));--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_sub_orders_vendor_payout" ON "sub_orders" ("vendor_id", "payout_status");--> statement-breakpoint

-- 3. orders
ALTER TABLE "orders" DROP CONSTRAINT IF EXISTS "ck_orders_payment_method";--> statement-breakpoint
ALTER TABLE "orders" ADD CONSTRAINT "ck_orders_payment_method" CHECK ("selected_payment_method" IN ('VIETQR', 'VNPAY', 'MOMO', 'ZALOPAY', 'COD'));--> statement-breakpoint
ALTER TABLE "orders" DROP CONSTRAINT IF EXISTS "ck_orders_status";--> statement-breakpoint
ALTER TABLE "orders" ADD CONSTRAINT "ck_orders_status" CHECK ("status" IN ('PENDING_PAYMENT', 'PAID', 'PROCESSING', 'PARTIALLY_COMPLETED', 'COMPLETED', 'CANCELLED', 'REFUNDED'));--> statement-breakpoint

-- 4. shipments
CREATE TABLE IF NOT EXISTS "shipments" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"sub_order_id" uuid NOT NULL REFERENCES "sub_orders"("id") ON DELETE RESTRICT,
	"order_id" uuid NOT NULL REFERENCES "orders"("id") ON DELETE RESTRICT,
	"vendor_id" uuid NOT NULL REFERENCES "vendors"("id") ON DELETE RESTRICT,
	"carrier_code" text NOT NULL,
	"tracking_code" text NOT NULL,
	"shipping_status" text DEFAULT 'READY_TO_PICK' NOT NULL,
	"cod_status" text DEFAULT 'UNCOLLECTED' NOT NULL,
	"cod_amount_minor" bigint DEFAULT 0 NOT NULL,
	"shipping_fee_minor" bigint DEFAULT 0 NOT NULL,
	"weight_grams" integer DEFAULT 500 NOT NULL,
	"reconciliation_id" uuid REFERENCES "carrier_reconciliations"("id") ON DELETE SET NULL,
	"cod_collected_at" timestamp with time zone,
	"delivered_at" timestamp with time zone,
	"sender_address_snapshot" jsonb NOT NULL,
	"recipient_address_snapshot" jsonb NOT NULL,
	"carrier_notes" text,
	"delivery_attempts" jsonb DEFAULT '[]'::jsonb,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "ck_shipments_shipping_status" CHECK ("shipping_status" IN ('READY_TO_PICK', 'PICKED', 'IN_TRANSIT', 'OUT_FOR_DELIVERY', 'DELIVERED', 'DELIVERY_FAILED', 'RETURNING', 'RETURNED', 'CANCELLED')),
	CONSTRAINT "ck_shipments_cod_status" CHECK ("cod_status" IN ('UNCOLLECTED', 'COLLECTED', 'FAILED')),
	CONSTRAINT "ck_shipments_amounts_non_negative" CHECK ("cod_amount_minor" >= 0 AND "shipping_fee_minor" >= 0 AND "weight_grams" >= 0)
);--> statement-breakpoint

CREATE UNIQUE INDEX IF NOT EXISTS "uq_shipments_tracking_code" ON "shipments" ("tracking_code");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_shipments_sub_order_id" ON "shipments" ("sub_order_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_shipments_order_id" ON "shipments" ("order_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_shipments_vendor_id" ON "shipments" ("vendor_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_shipments_carrier_shipping_status" ON "shipments" ("carrier_code", "shipping_status");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_shipments_cod_status" ON "shipments" ("cod_status");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_shipments_reconciliation_id" ON "shipments" ("reconciliation_id");--> statement-breakpoint

-- 5. refunds
ALTER TABLE "refunds" ALTER COLUMN "payment_id" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "refunds" ALTER COLUMN "provider" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "refunds" ADD COLUMN IF NOT EXISTS "is_return_required" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "refunds" ADD COLUMN IF NOT EXISTS "refund_destination_type" text DEFAULT 'ORIGINAL_PAYMENT' NOT NULL;--> statement-breakpoint
ALTER TABLE "refunds" ADD COLUMN IF NOT EXISTS "refund_bank_snapshot" jsonb;--> statement-breakpoint
ALTER TABLE "refunds" ADD COLUMN IF NOT EXISTS "voucher_id" uuid REFERENCES "platform_vouchers"("id") ON DELETE SET NULL;--> statement-breakpoint
ALTER TABLE "refunds" DROP CONSTRAINT IF EXISTS "ck_refunds_reason";--> statement-breakpoint
ALTER TABLE "refunds" ADD CONSTRAINT "ck_refunds_reason" CHECK ("reason" IN ('USER_CANCEL', 'VENDOR_REJECT', 'SLA_TIMEOUT', 'LATE_IPN_NO_STOCK', 'DISPUTE_WON', 'PERISHABLE_DAMAGED', 'GOODS_RETURNED', 'QUALITY_DISPUTE'));--> statement-breakpoint
ALTER TABLE "refunds" DROP CONSTRAINT IF EXISTS "ck_refunds_destination_type";--> statement-breakpoint
ALTER TABLE "refunds" ADD CONSTRAINT "ck_refunds_destination_type" CHECK ("refund_destination_type" IN ('ORIGINAL_PAYMENT', 'BANK_ACCOUNT', 'PLATFORM_VOUCHER'));--> statement-breakpoint

-- 6. financial_ledger_entries
ALTER TABLE "financial_ledger_entries" DROP CONSTRAINT IF EXISTS "ck_financial_ledger_entry_type";--> statement-breakpoint
ALTER TABLE "financial_ledger_entries" ADD CONSTRAINT "ck_financial_ledger_entry_type" CHECK ("entry_type" IN ('PAYMENT_IN_ESCROW', 'ESCROW_RELEASE_TO_VENDOR', 'PLATFORM_COMMISSION', 'VOUCHER_SUBSIDY', 'SHIPPING_CLEARING', 'REFUND_OUT', 'PAYOUT_OUT', 'COD_COLLECTED_BY_CARRIER', 'CARRIER_RECONCILIATION_SETTLED', 'COD_ESCROW_ALLOCATED'));--> statement-breakpoint
ALTER TABLE "financial_ledger_entries" DROP CONSTRAINT IF EXISTS "ck_financial_ledger_bucket";--> statement-breakpoint
ALTER TABLE "financial_ledger_entries" ADD CONSTRAINT "ck_financial_ledger_bucket" CHECK ("account_bucket" IN ('PLATFORM_ESCROW', 'VENDOR_PAYABLE', 'PLATFORM_REVENUE', 'PLATFORM_PROMOTION_EXPENSE', 'PLATFORM_SHIPPING_CLEARING', 'CUSTOMER_REFUND', 'CARRIER_RECEIVABLE', 'COD_CLEARING', 'PLATFORM_BANK'));--> statement-breakpoint

-- 7. RLS & Grants
ALTER TABLE public.carrier_reconciliations ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE public.carrier_reconciliations FORCE ROW LEVEL SECURITY;--> statement-breakpoint

DROP POLICY IF EXISTS carrier_reconciliations_access_policy ON public.carrier_reconciliations;--> statement-breakpoint
CREATE POLICY carrier_reconciliations_access_policy
ON public.carrier_reconciliations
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

ALTER TABLE public.shipments ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE public.shipments FORCE ROW LEVEL SECURITY;--> statement-breakpoint

DROP POLICY IF EXISTS shipments_access_policy ON public.shipments;--> statement-breakpoint
CREATE POLICY shipments_access_policy
ON public.shipments
FOR ALL
TO boilerplate_app
USING (
  CASE WHEN current_user = 'boilerplate_owner' THEN true ELSE
    current_setting('app.access_mode', true) = 'admin'
    OR (
      current_setting('app.access_mode', true) = 'vendor'
      AND vendor_id = NULLIF(current_setting('app.vendor_id', true), '')::uuid
    )
    OR (
      current_setting('app.access_mode', true) = 'customer'
      AND EXISTS (
        SELECT 1 FROM public.orders o
        WHERE o.id = public.shipments.order_id
          AND o.buyer_id = NULLIF(current_setting('app.user_id', true), '')::uuid
      )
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
    OR (
      current_setting('app.access_mode', true) = 'customer'
      AND EXISTS (
        SELECT 1 FROM public.orders o
        WHERE o.id = public.shipments.order_id
          AND o.buyer_id = NULLIF(current_setting('app.user_id', true), '')::uuid
      )
    )
  END
);--> statement-breakpoint

GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.carrier_reconciliations TO boilerplate_app;--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.shipments TO boilerplate_app;--> statement-breakpoint
GRANT SELECT ON TABLE public.carrier_reconciliations TO boilerplate_readonly;--> statement-breakpoint
GRANT SELECT ON TABLE public.shipments TO boilerplate_readonly;
