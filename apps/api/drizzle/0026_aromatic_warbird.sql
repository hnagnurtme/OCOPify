CREATE TABLE IF NOT EXISTS "orders" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"order_code" text NOT NULL,
	"numeric_order_code" bigint NOT NULL,
	"buyer_id" uuid NOT NULL REFERENCES "users"("id") ON DELETE RESTRICT,
	"cart_id" uuid REFERENCES "carts"("id") ON DELETE SET NULL,
	"idempotency_key" text NOT NULL,
	"status" text DEFAULT 'PENDING_PAYMENT' NOT NULL,
	"selected_payment_method" text NOT NULL,
	"merchandise_subtotal_minor" bigint DEFAULT 0 NOT NULL,
	"shipping_total_minor" bigint DEFAULT 0 NOT NULL,
	"vendor_discount_total_minor" bigint DEFAULT 0 NOT NULL,
	"platform_discount_total_minor" bigint DEFAULT 0 NOT NULL,
	"shipping_discount_total_minor" bigint DEFAULT 0 NOT NULL,
	"total_discount_minor" bigint DEFAULT 0 NOT NULL,
	"grand_total_minor" bigint NOT NULL,
	"currency" text DEFAULT 'VND' NOT NULL,
	"applied_platform_voucher_id" uuid REFERENCES "platform_vouchers"("id") ON DELETE SET NULL,
	"applied_platform_voucher_code_snapshot" text,
	"delivery_address_snapshot" jsonb NOT NULL,
	"buyer_note" text,
	"expires_at" timestamp with time zone NOT NULL,
	"paid_at" timestamp with time zone,
	"cancelled_at" timestamp with time zone,
	"cancel_reason" text,
	"completed_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "ck_orders_status" CHECK ("status" IN ('PENDING_PAYMENT', 'PAID', 'PROCESSING', 'COMPLETED', 'CANCELLED', 'REFUNDED')),
	CONSTRAINT "ck_orders_payment_method" CHECK ("selected_payment_method" IN ('VIETQR', 'VNPAY', 'MOMO', 'ZALOPAY')),
	CONSTRAINT "ck_orders_currency_vnd" CHECK ("currency" = 'VND'),
	CONSTRAINT "ck_orders_amounts_non_negative" CHECK ("merchandise_subtotal_minor" >= 0 AND "shipping_total_minor" >= 0 AND "total_discount_minor" >= 0 AND "grand_total_minor" >= 0)
);--> statement-breakpoint

CREATE UNIQUE INDEX IF NOT EXISTS "uq_orders_order_code" ON "orders" ("order_code");--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "uq_orders_numeric_order_code" ON "orders" ("numeric_order_code");--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "uq_orders_buyer_idempotency" ON "orders" ("buyer_id", "idempotency_key");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_orders_buyer_created_at" ON "orders" ("buyer_id", "created_at");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_orders_status_expires_at" ON "orders" ("status", "expires_at");--> statement-breakpoint

CREATE TABLE IF NOT EXISTS "sub_orders" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"sub_order_code" text NOT NULL,
	"order_id" uuid NOT NULL REFERENCES "orders"("id") ON DELETE CASCADE,
	"vendor_id" uuid NOT NULL REFERENCES "vendors"("id") ON DELETE RESTRICT,
	"buyer_id" uuid NOT NULL REFERENCES "users"("id") ON DELETE RESTRICT,
	"package_index" integer DEFAULT 1 NOT NULL,
	"status" text DEFAULT 'PENDING_PAYMENT' NOT NULL,
	"escrow_status" text DEFAULT 'HOLDING' NOT NULL,
	"raw_subtotal_minor" bigint NOT NULL,
	"vendor_voucher_id" uuid REFERENCES "vendor_vouchers"("id") ON DELETE SET NULL,
	"vendor_voucher_code_snapshot" text,
	"vendor_discount_minor" bigint DEFAULT 0 NOT NULL,
	"sub_order_value_minor" bigint NOT NULL,
	"platform_discount_allocated_minor" bigint DEFAULT 0 NOT NULL,
	"shipping_fee_minor" bigint DEFAULT 0 NOT NULL,
	"shipping_discount_allocated_minor" bigint DEFAULT 0 NOT NULL,
	"payable_minor" bigint NOT NULL,
	"commission_rate_bps" integer DEFAULT 800 NOT NULL,
	"commission_amount_minor" bigint DEFAULT 0 NOT NULL,
	"vendor_net_earning_minor" bigint DEFAULT 0 NOT NULL,
	"total_weight_grams" integer DEFAULT 0 NOT NULL,
	"confirm_by_at" timestamp with time zone,
	"confirmed_at" timestamp with time zone,
	"shipped_at" timestamp with time zone,
	"delivered_at" timestamp with time zone,
	"escrow_release_at" timestamp with time zone,
	"completed_at" timestamp with time zone,
	"cancelled_at" timestamp with time zone,
	"cancel_reason" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "ck_sub_orders_status" CHECK ("status" IN ('PENDING_PAYMENT', 'AWAITING_CONFIRMATION', 'CONFIRMED', 'PACKING', 'SHIPPING', 'DELIVERED', 'COMPLETED', 'CANCELLED', 'DISPUTED', 'RETURNED')),
	CONSTRAINT "ck_sub_orders_escrow_status" CHECK ("escrow_status" IN ('HOLDING', 'FROZEN', 'RELEASED', 'REFUNDED')),
	CONSTRAINT "ck_sub_orders_amounts_non_negative" CHECK ("raw_subtotal_minor" >= 0 AND "vendor_discount_minor" >= 0 AND "sub_order_value_minor" >= 0 AND "payable_minor" >= 0 AND "commission_amount_minor" >= 0 AND "vendor_net_earning_minor" >= 0)
);--> statement-breakpoint

CREATE UNIQUE INDEX IF NOT EXISTS "uq_sub_orders_code" ON "sub_orders" ("sub_order_code");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_sub_orders_order_id" ON "sub_orders" ("order_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_sub_orders_vendor_status" ON "sub_orders" ("vendor_id", "status");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_sub_orders_buyer_id" ON "sub_orders" ("buyer_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_sub_orders_escrow_release" ON "sub_orders" ("escrow_status", "escrow_release_at");--> statement-breakpoint

CREATE TABLE IF NOT EXISTS "order_items" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"order_id" uuid NOT NULL REFERENCES "orders"("id") ON DELETE CASCADE,
	"sub_order_id" uuid NOT NULL REFERENCES "sub_orders"("id") ON DELETE CASCADE,
	"vendor_id" uuid NOT NULL REFERENCES "vendors"("id") ON DELETE RESTRICT,
	"buyer_id" uuid NOT NULL REFERENCES "users"("id") ON DELETE RESTRICT,
	"product_id" uuid NOT NULL REFERENCES "products"("id") ON DELETE RESTRICT,
	"variant_id" uuid NOT NULL REFERENCES "product_variants"("id") ON DELETE RESTRICT,
	"product_name_snapshot" text NOT NULL,
	"product_slug_snapshot" text NOT NULL,
	"variant_name_snapshot" text NOT NULL,
	"sku_snapshot" text NOT NULL,
	"unit_label_snapshot" text NOT NULL,
	"thumbnail_url_snapshot" text,
	"ocop_star_rating_snapshot" integer,
	"ocop_certificate_no_snapshot" text,
	"weight_grams_snapshot" integer DEFAULT 500 NOT NULL,
	"unit_price_minor" bigint NOT NULL,
	"original_unit_price_minor" bigint NOT NULL,
	"is_flash_sale_applied" boolean DEFAULT false NOT NULL,
	"quantity" integer NOT NULL,
	"line_total_minor" bigint NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "ck_order_items_quantity_positive" CHECK ("quantity" > 0),
	CONSTRAINT "ck_order_items_prices_non_negative" CHECK ("unit_price_minor" >= 0 AND "original_unit_price_minor" >= 0 AND "line_total_minor" >= 0)
);--> statement-breakpoint

CREATE INDEX IF NOT EXISTS "idx_order_items_order_id" ON "order_items" ("order_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_order_items_sub_order_id" ON "order_items" ("sub_order_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_order_items_vendor_id" ON "order_items" ("vendor_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_order_items_buyer_id" ON "order_items" ("buyer_id");--> statement-breakpoint

CREATE TABLE IF NOT EXISTS "stock_reservations" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"order_id" uuid NOT NULL REFERENCES "orders"("id") ON DELETE CASCADE,
	"sub_order_id" uuid NOT NULL REFERENCES "sub_orders"("id") ON DELETE CASCADE,
	"vendor_id" uuid NOT NULL REFERENCES "vendors"("id") ON DELETE RESTRICT,
	"buyer_id" uuid NOT NULL REFERENCES "users"("id") ON DELETE RESTRICT,
	"variant_id" uuid NOT NULL REFERENCES "product_variants"("id") ON DELETE RESTRICT,
	"quantity" integer NOT NULL,
	"status" text DEFAULT 'ACTIVE' NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"consumed_at" timestamp with time zone,
	"released_at" timestamp with time zone,
	"release_reason" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "ck_stock_reservations_quantity_positive" CHECK ("quantity" > 0),
	CONSTRAINT "ck_stock_reservations_status" CHECK ("status" IN ('ACTIVE', 'CONSUMED', 'RELEASED'))
);--> statement-breakpoint

CREATE INDEX IF NOT EXISTS "idx_stock_reservations_order_id" ON "stock_reservations" ("order_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_stock_reservations_status_expires" ON "stock_reservations" ("status", "expires_at");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_stock_reservations_variant_id" ON "stock_reservations" ("variant_id");--> statement-breakpoint

CREATE TABLE IF NOT EXISTS "payments" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"order_id" uuid NOT NULL REFERENCES "orders"("id") ON DELETE CASCADE,
	"buyer_id" uuid NOT NULL REFERENCES "users"("id") ON DELETE RESTRICT,
	"numeric_payment_code" bigint NOT NULL,
	"method" text NOT NULL,
	"provider" text NOT NULL,
	"amount_minor" bigint NOT NULL,
	"currency" text DEFAULT 'VND' NOT NULL,
	"status" text DEFAULT 'PENDING' NOT NULL,
	"provider_txn_id" text,
	"qr_payload" text,
	"qr_image_url" text,
	"redirect_url" text,
	"bank_transfer_snapshot" jsonb,
	"statement_counterparty" jsonb,
	"raw_init_response" jsonb,
	"failure_reason" text,
	"expires_at" timestamp with time zone NOT NULL,
	"paid_at" timestamp with time zone,
	"cancelled_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "ck_payments_method" CHECK ("method" IN ('VIETQR', 'VNPAY', 'MOMO', 'ZALOPAY')),
	CONSTRAINT "ck_payments_provider" CHECK ("provider" IN ('PAYOS', 'VNPAY', 'MOMO', 'ZALOPAY')),
	CONSTRAINT "ck_payments_status" CHECK ("status" IN ('PENDING', 'SUCCEEDED', 'FAILED', 'EXPIRED', 'CANCELLED')),
	CONSTRAINT "ck_payments_amount_positive" CHECK ("amount_minor" >= 0)
);--> statement-breakpoint

CREATE UNIQUE INDEX IF NOT EXISTS "uq_payments_numeric_payment_code" ON "payments" ("numeric_payment_code");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_payments_order_id" ON "payments" ("order_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_payments_buyer_id" ON "payments" ("buyer_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_payments_provider_txn" ON "payments" ("provider", "provider_txn_id");--> statement-breakpoint

CREATE TABLE IF NOT EXISTS "webhook_events" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"source" text NOT NULL,
	"external_event_id" text NOT NULL,
	"event_type" text NOT NULL,
	"signature_valid" boolean DEFAULT false NOT NULL,
	"signature_raw" text,
	"payload_sha256" text NOT NULL,
	"payload" jsonb NOT NULL,
	"status" text DEFAULT 'RECEIVED' NOT NULL,
	"order_id" uuid REFERENCES "orders"("id") ON DELETE SET NULL,
	"payment_id" uuid REFERENCES "payments"("id") ON DELETE SET NULL,
	"error_message" text,
	"received_at" timestamp with time zone DEFAULT now() NOT NULL,
	"processed_at" timestamp with time zone,
	CONSTRAINT "ck_webhook_events_source" CHECK ("source" IN ('PAYOS', 'VNPAY', 'MOMO', 'ZALOPAY')),
	CONSTRAINT "ck_webhook_events_status" CHECK ("status" IN ('RECEIVED', 'PROCESSED', 'FAILED', 'IGNORED'))
);--> statement-breakpoint

CREATE UNIQUE INDEX IF NOT EXISTS "uq_webhook_events_source_external_id" ON "webhook_events" ("source", "external_event_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_webhook_events_order_id" ON "webhook_events" ("order_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_webhook_events_payment_id" ON "webhook_events" ("payment_id");--> statement-breakpoint

CREATE TABLE IF NOT EXISTS "financial_ledger_entries" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"sequence_no" bigserial NOT NULL,
	"transaction_ref" text NOT NULL,
	"entry_type" text NOT NULL,
	"direction" text NOT NULL,
	"account_bucket" text NOT NULL,
	"amount_minor" bigint NOT NULL,
	"balance_before_minor" bigint NOT NULL,
	"balance_after_minor" bigint NOT NULL,
	"currency" text DEFAULT 'VND' NOT NULL,
	"order_id" uuid REFERENCES "orders"("id") ON DELETE RESTRICT,
	"sub_order_id" uuid REFERENCES "sub_orders"("id") ON DELETE RESTRICT,
	"payment_id" uuid REFERENCES "payments"("id") ON DELETE RESTRICT,
	"refund_id" uuid,
	"vendor_id" uuid REFERENCES "vendors"("id") ON DELETE RESTRICT,
	"buyer_id" uuid REFERENCES "users"("id") ON DELETE RESTRICT,
	"webhook_event_id" uuid REFERENCES "webhook_events"("id") ON DELETE RESTRICT,
	"provider" text,
	"provider_txn_id" text,
	"bank_reference_code" text,
	"counterparty_snapshot" jsonb,
	"description" text NOT NULL,
	"dedupe_key" text NOT NULL,
	"prev_entry_hash" text NOT NULL,
	"entry_hash" text NOT NULL,
	"occurred_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "ck_financial_ledger_entry_type" CHECK ("entry_type" IN ('PAYMENT_IN_ESCROW', 'ESCROW_RELEASE_TO_VENDOR', 'PLATFORM_COMMISSION', 'VOUCHER_SUBSIDY', 'SHIPPING_CLEARING', 'REFUND_OUT', 'PAYOUT_OUT')),
	CONSTRAINT "ck_financial_ledger_direction" CHECK ("direction" IN ('CREDIT', 'DEBIT')),
	CONSTRAINT "ck_financial_ledger_bucket" CHECK ("account_bucket" IN ('PLATFORM_ESCROW', 'VENDOR_PAYABLE', 'PLATFORM_REVENUE', 'PLATFORM_PROMOTION_EXPENSE', 'PLATFORM_SHIPPING_CLEARING', 'CUSTOMER_REFUND')),
	CONSTRAINT "ck_financial_ledger_amount_positive" CHECK ("amount_minor" > 0)
);--> statement-breakpoint

CREATE UNIQUE INDEX IF NOT EXISTS "uq_financial_ledger_sequence_no" ON "financial_ledger_entries" ("sequence_no");--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "uq_financial_ledger_dedupe_key" ON "financial_ledger_entries" ("dedupe_key");--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "uq_financial_ledger_entry_hash" ON "financial_ledger_entries" ("entry_hash");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_financial_ledger_order_id" ON "financial_ledger_entries" ("order_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_financial_ledger_payment_id" ON "financial_ledger_entries" ("payment_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_financial_ledger_bucket_seq" ON "financial_ledger_entries" ("account_bucket", "sequence_no");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_financial_ledger_bank_ref" ON "financial_ledger_entries" ("bank_reference_code");--> statement-breakpoint

CREATE TABLE IF NOT EXISTS "vendor_ledger_entries" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"sequence_no" bigserial NOT NULL,
	"vendor_id" uuid NOT NULL REFERENCES "vendors"("id") ON DELETE RESTRICT,
	"order_id" uuid REFERENCES "orders"("id") ON DELETE RESTRICT,
	"sub_order_id" uuid REFERENCES "sub_orders"("id") ON DELETE RESTRICT,
	"refund_id" uuid,
	"entry_type" text NOT NULL,
	"direction" text NOT NULL,
	"amount_minor" bigint NOT NULL,
	"balance_before_minor" bigint NOT NULL,
	"balance_after_minor" bigint NOT NULL,
	"dedupe_key" text NOT NULL,
	"description" text NOT NULL,
	"metadata" jsonb,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "ck_vendor_ledger_entry_type" CHECK ("entry_type" IN ('SALE', 'COMMISSION', 'SHIPPING_DEBT_WEIGHT', 'SHIPPING_DEBT_RETURN', 'REFUND', 'PAYOUT')),
	CONSTRAINT "ck_vendor_ledger_direction" CHECK ("direction" IN ('CREDIT', 'DEBIT')),
	CONSTRAINT "ck_vendor_ledger_amount_positive" CHECK ("amount_minor" > 0)
);--> statement-breakpoint

CREATE UNIQUE INDEX IF NOT EXISTS "uq_vendor_ledger_sequence_no" ON "vendor_ledger_entries" ("sequence_no");--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "uq_vendor_ledger_dedupe_key" ON "vendor_ledger_entries" ("dedupe_key");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_vendor_ledger_vendor_seq" ON "vendor_ledger_entries" ("vendor_id", "sequence_no");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_vendor_ledger_sub_order_id" ON "vendor_ledger_entries" ("sub_order_id");--> statement-breakpoint

CREATE TABLE IF NOT EXISTS "order_state_history" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"order_id" uuid NOT NULL REFERENCES "orders"("id") ON DELETE CASCADE,
	"sub_order_id" uuid REFERENCES "sub_orders"("id") ON DELETE CASCADE,
	"vendor_id" uuid REFERENCES "vendors"("id") ON DELETE SET NULL,
	"buyer_id" uuid NOT NULL REFERENCES "users"("id") ON DELETE RESTRICT,
	"entity_type" text NOT NULL,
	"from_status" text,
	"to_status" text NOT NULL,
	"actor_type" text NOT NULL,
	"actor_id" uuid,
	"ip_address" text,
	"user_agent" text,
	"reason" text,
	"metadata" jsonb,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "ck_order_state_history_entity_type" CHECK ("entity_type" IN ('MASTER_ORDER', 'SUB_ORDER', 'PAYMENT', 'ESCROW')),
	CONSTRAINT "ck_order_state_history_actor_type" CHECK ("actor_type" IN ('BUYER', 'VENDOR', 'ADMIN', 'SYSTEM_WEBHOOK', 'SYSTEM_CRON'))
);--> statement-breakpoint

CREATE INDEX IF NOT EXISTS "idx_order_state_history_order_id" ON "order_state_history" ("order_id", "created_at");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_order_state_history_sub_order_id" ON "order_state_history" ("sub_order_id", "created_at");--> statement-breakpoint

CREATE TABLE IF NOT EXISTS "refunds" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"refund_code" text NOT NULL,
	"order_id" uuid NOT NULL REFERENCES "orders"("id") ON DELETE RESTRICT,
	"sub_order_id" uuid REFERENCES "sub_orders"("id") ON DELETE RESTRICT,
	"payment_id" uuid NOT NULL REFERENCES "payments"("id") ON DELETE RESTRICT,
	"buyer_id" uuid NOT NULL REFERENCES "users"("id") ON DELETE RESTRICT,
	"vendor_id" uuid REFERENCES "vendors"("id") ON DELETE RESTRICT,
	"amount_minor" bigint NOT NULL,
	"reason" text NOT NULL,
	"status" text DEFAULT 'PENDING' NOT NULL,
	"provider" text NOT NULL,
	"provider_refund_id" text,
	"refund_bank_snapshot" jsonb,
	"notes" text,
	"processed_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "ck_refunds_reason" CHECK ("reason" IN ('USER_CANCEL', 'VENDOR_REJECT', 'SLA_TIMEOUT', 'LATE_IPN_NO_STOCK', 'DISPUTE_WON')),
	CONSTRAINT "ck_refunds_status" CHECK ("status" IN ('PENDING', 'PROCESSING', 'SUCCEEDED', 'FAILED')),
	CONSTRAINT "ck_refunds_amount_positive" CHECK ("amount_minor" > 0)
);--> statement-breakpoint

CREATE UNIQUE INDEX IF NOT EXISTS "uq_refunds_refund_code" ON "refunds" ("refund_code");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_refunds_order_id" ON "refunds" ("order_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_refunds_buyer_id" ON "refunds" ("buyer_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_refunds_vendor_id" ON "refunds" ("vendor_id");--> statement-breakpoint

CREATE TABLE IF NOT EXISTS "outbox_events" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"event_type" text NOT NULL,
	"aggregate_type" text NOT NULL,
	"aggregate_id" uuid NOT NULL,
	"dedupe_key" text NOT NULL,
	"payload" jsonb NOT NULL,
	"status" text DEFAULT 'PENDING' NOT NULL,
	"attempts" integer DEFAULT 0 NOT NULL,
	"max_attempts" integer DEFAULT 5 NOT NULL,
	"next_retry_at" timestamp with time zone DEFAULT now() NOT NULL,
	"last_error" text,
	"processed_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "ck_outbox_events_status" CHECK ("status" IN ('PENDING', 'PROCESSING', 'PROCESSED', 'FAILED')),
	CONSTRAINT "ck_outbox_events_attempts_non_negative" CHECK ("attempts" >= 0 AND "max_attempts" > 0)
);--> statement-breakpoint

CREATE UNIQUE INDEX IF NOT EXISTS "uq_outbox_events_dedupe_key" ON "outbox_events" ("dedupe_key");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_outbox_events_pending_retry" ON "outbox_events" ("status", "next_retry_at");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_outbox_events_aggregate" ON "outbox_events" ("aggregate_type", "aggregate_id");--> statement-breakpoint

-- ============================================================================
-- TABLE & SEQUENCE GRANTS (APPEND-ONLY ENFORCED ON LEDGER & HISTORY TABLES)
-- ============================================================================
GRANT SELECT, INSERT, UPDATE ON TABLE "orders" TO boilerplate_app;--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON TABLE "sub_orders" TO boilerplate_app;--> statement-breakpoint
GRANT SELECT, INSERT ON TABLE "order_items" TO boilerplate_app;--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON TABLE "stock_reservations" TO boilerplate_app;--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON TABLE "payments" TO boilerplate_app;--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON TABLE "webhook_events" TO boilerplate_app;--> statement-breakpoint
GRANT SELECT, INSERT ON TABLE "financial_ledger_entries" TO boilerplate_app;--> statement-breakpoint
GRANT SELECT, INSERT ON TABLE "vendor_ledger_entries" TO boilerplate_app;--> statement-breakpoint
GRANT SELECT, INSERT ON TABLE "order_state_history" TO boilerplate_app;--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON TABLE "refunds" TO boilerplate_app;--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON TABLE "outbox_events" TO boilerplate_app;--> statement-breakpoint

GRANT USAGE, SELECT ON SEQUENCE "financial_ledger_entries_sequence_no_seq" TO boilerplate_app;--> statement-breakpoint
GRANT USAGE, SELECT ON SEQUENCE "vendor_ledger_entries_sequence_no_seq" TO boilerplate_app;--> statement-breakpoint

-- ============================================================================
-- ROW-LEVEL SECURITY (RLS) POLICIES (1 UNIFIED POLICY PER TABLE)
-- ============================================================================

-- 1. orders
ALTER TABLE public.orders ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE public.orders FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY orders_access_policy
ON public.orders
FOR ALL
TO boilerplate_app
USING (
  CASE WHEN current_user = 'boilerplate_owner' THEN true ELSE
    current_setting('app.access_mode', true) = 'admin'
    OR (
      current_setting('app.access_mode', true) = 'customer'
      AND buyer_id = NULLIF(current_setting('app.user_id', true), '')::uuid
    )
  END
)
WITH CHECK (
  CASE WHEN current_user = 'boilerplate_owner' THEN true ELSE
    current_setting('app.access_mode', true) = 'admin'
    OR (
      current_setting('app.access_mode', true) = 'customer'
      AND buyer_id = NULLIF(current_setting('app.user_id', true), '')::uuid
    )
  END
);--> statement-breakpoint

-- 2. sub_orders
ALTER TABLE public.sub_orders ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE public.sub_orders FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY sub_orders_access_policy
ON public.sub_orders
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
      AND buyer_id = NULLIF(current_setting('app.user_id', true), '')::uuid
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
      AND buyer_id = NULLIF(current_setting('app.user_id', true), '')::uuid
    )
  END
);--> statement-breakpoint

-- 3. order_items
ALTER TABLE public.order_items ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE public.order_items FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY order_items_access_policy
ON public.order_items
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
      AND buyer_id = NULLIF(current_setting('app.user_id', true), '')::uuid
    )
  END
)
WITH CHECK (
  CASE WHEN current_user = 'boilerplate_owner' THEN true ELSE
    current_setting('app.access_mode', true) = 'admin'
    OR (
      current_setting('app.access_mode', true) = 'customer'
      AND buyer_id = NULLIF(current_setting('app.user_id', true), '')::uuid
    )
  END
);--> statement-breakpoint

-- 4. stock_reservations
ALTER TABLE public.stock_reservations ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE public.stock_reservations FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY stock_reservations_access_policy
ON public.stock_reservations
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
      AND buyer_id = NULLIF(current_setting('app.user_id', true), '')::uuid
    )
  END
)
WITH CHECK (
  CASE WHEN current_user = 'boilerplate_owner' THEN true ELSE
    current_setting('app.access_mode', true) = 'admin'
    OR (
      current_setting('app.access_mode', true) = 'customer'
      AND buyer_id = NULLIF(current_setting('app.user_id', true), '')::uuid
    )
  END
);--> statement-breakpoint

-- 5. payments
ALTER TABLE public.payments ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE public.payments FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY payments_access_policy
ON public.payments
FOR ALL
TO boilerplate_app
USING (
  CASE WHEN current_user = 'boilerplate_owner' THEN true ELSE
    current_setting('app.access_mode', true) = 'admin'
    OR (
      current_setting('app.access_mode', true) = 'customer'
      AND buyer_id = NULLIF(current_setting('app.user_id', true), '')::uuid
    )
  END
)
WITH CHECK (
  CASE WHEN current_user = 'boilerplate_owner' THEN true ELSE
    current_setting('app.access_mode', true) = 'admin'
    OR (
      current_setting('app.access_mode', true) = 'customer'
      AND buyer_id = NULLIF(current_setting('app.user_id', true), '')::uuid
    )
  END
);--> statement-breakpoint

-- 6. webhook_events
ALTER TABLE public.webhook_events ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE public.webhook_events FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY webhook_events_access_policy
ON public.webhook_events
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

-- 7. financial_ledger_entries
ALTER TABLE public.financial_ledger_entries ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE public.financial_ledger_entries FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY financial_ledger_entries_access_policy
ON public.financial_ledger_entries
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
      AND buyer_id = NULLIF(current_setting('app.user_id', true), '')::uuid
    )
  END
)
WITH CHECK (
  CASE WHEN current_user = 'boilerplate_owner' THEN true ELSE
    current_setting('app.access_mode', true) = 'admin'
  END
);--> statement-breakpoint

-- 8. vendor_ledger_entries
ALTER TABLE public.vendor_ledger_entries ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE public.vendor_ledger_entries FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY vendor_ledger_entries_access_policy
ON public.vendor_ledger_entries
FOR ALL
TO boilerplate_app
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

-- 9. order_state_history
ALTER TABLE public.order_state_history ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE public.order_state_history FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY order_state_history_access_policy
ON public.order_state_history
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
      AND buyer_id = NULLIF(current_setting('app.user_id', true), '')::uuid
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
      AND buyer_id = NULLIF(current_setting('app.user_id', true), '')::uuid
    )
  END
);--> statement-breakpoint

-- 10. refunds
ALTER TABLE public.refunds ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE public.refunds FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY refunds_access_policy
ON public.refunds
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
      AND buyer_id = NULLIF(current_setting('app.user_id', true), '')::uuid
    )
  END
)
WITH CHECK (
  CASE WHEN current_user = 'boilerplate_owner' THEN true ELSE
    current_setting('app.access_mode', true) = 'admin'
  END
);--> statement-breakpoint

-- 11. outbox_events
ALTER TABLE public.outbox_events ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE public.outbox_events FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY outbox_events_access_policy
ON public.outbox_events
FOR ALL
TO boilerplate_app
USING (
  CASE WHEN current_user = 'boilerplate_owner' THEN true ELSE
    current_setting('app.access_mode', true) = 'admin'
    OR current_setting('app.access_mode', true) = 'customer'
    OR current_setting('app.access_mode', true) = 'vendor'
  END
)
WITH CHECK (
  CASE WHEN current_user = 'boilerplate_owner' THEN true ELSE
    current_setting('app.access_mode', true) = 'admin'
    OR current_setting('app.access_mode', true) = 'customer'
    OR current_setting('app.access_mode', true) = 'vendor'
  END
);
