CREATE TABLE "cart_items" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"cart_id" uuid NOT NULL,
	"product_id" uuid NOT NULL,
	"variant_id" uuid NOT NULL,
	"vendor_id" uuid NOT NULL,
	"quantity" integer DEFAULT 1 NOT NULL,
	"is_selected" boolean DEFAULT true NOT NULL,
	"unit_price_snapshot_minor" bigint NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "ck_cart_items_quantity" CHECK ("cart_items"."quantity" >= 1 AND "cart_items"."quantity" <= 999),
	CONSTRAINT "ck_cart_items_price_snapshot" CHECK ("cart_items"."unit_price_snapshot_minor" >= 0)
);
--> statement-breakpoint
CREATE TABLE "cart_vendor_vouchers" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"cart_id" uuid NOT NULL,
	"vendor_id" uuid NOT NULL,
	"vendor_voucher_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "carts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid,
	"browsing_session_id" uuid,
	"selected_address_id" uuid,
	"applied_platform_voucher_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "ck_carts_owner_present" CHECK ("carts"."user_id" IS NOT NULL OR "carts"."browsing_session_id" IS NOT NULL)
);
--> statement-breakpoint
CREATE TABLE "platform_vouchers" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"code" text NOT NULL,
	"title" text NOT NULL,
	"description" text,
	"voucher_scope" text DEFAULT 'ORDER_DISCOUNT' NOT NULL,
	"discount_type" text DEFAULT 'FIXED_AMOUNT' NOT NULL,
	"discount_value" integer NOT NULL,
	"min_order_value_minor" bigint DEFAULT 0 NOT NULL,
	"max_discount_minor" bigint,
	"usage_limit" integer,
	"used_count" integer DEFAULT 0 NOT NULL,
	"starts_at" timestamp with time zone DEFAULT now() NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone,
	CONSTRAINT "ck_platform_vouchers_scope" CHECK ("platform_vouchers"."voucher_scope" IN ('ORDER_DISCOUNT', 'SHIPPING_DISCOUNT')),
	CONSTRAINT "ck_platform_vouchers_discount_type" CHECK ("platform_vouchers"."discount_type" IN ('PERCENTAGE', 'FIXED_AMOUNT')),
	CONSTRAINT "ck_platform_vouchers_discount_value" CHECK ("platform_vouchers"."discount_value" > 0),
	CONSTRAINT "ck_platform_vouchers_min_order" CHECK ("platform_vouchers"."min_order_value_minor" >= 0),
	CONSTRAINT "ck_platform_vouchers_used_count" CHECK ("platform_vouchers"."used_count" >= 0),
	CONSTRAINT "ck_platform_vouchers_validity_window" CHECK ("platform_vouchers"."expires_at" > "platform_vouchers"."starts_at")
);
--> statement-breakpoint
CREATE TABLE "user_addresses" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"recipient_name" text NOT NULL,
	"recipient_phone" text NOT NULL,
	"province_id" uuid NOT NULL,
	"province_name" text NOT NULL,
	"district_name" text NOT NULL,
	"ward_name" text NOT NULL,
	"street_address" text NOT NULL,
	"is_default" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone,
	CONSTRAINT "ck_user_addresses_recipient_name" CHECK (length(btrim("user_addresses"."recipient_name")) > 0),
	CONSTRAINT "ck_user_addresses_recipient_phone" CHECK (length(btrim("user_addresses"."recipient_phone")) >= 8),
	CONSTRAINT "ck_user_addresses_district_name" CHECK (length(btrim("user_addresses"."district_name")) > 0),
	CONSTRAINT "ck_user_addresses_ward_name" CHECK (length(btrim("user_addresses"."ward_name")) > 0),
	CONSTRAINT "ck_user_addresses_street_address" CHECK (length(btrim("user_addresses"."street_address")) > 0)
);
--> statement-breakpoint
ALTER TABLE "product_variants" ADD COLUMN "attributes" jsonb DEFAULT '{}'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "products" ADD COLUMN "specifications" jsonb DEFAULT '[]'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "cart_items" ADD CONSTRAINT "cart_items_cart_id_carts_id_fk" FOREIGN KEY ("cart_id") REFERENCES "public"."carts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cart_items" ADD CONSTRAINT "cart_items_product_id_products_id_fk" FOREIGN KEY ("product_id") REFERENCES "public"."products"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cart_items" ADD CONSTRAINT "cart_items_variant_id_product_variants_id_fk" FOREIGN KEY ("variant_id") REFERENCES "public"."product_variants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cart_items" ADD CONSTRAINT "cart_items_vendor_id_vendors_id_fk" FOREIGN KEY ("vendor_id") REFERENCES "public"."vendors"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cart_vendor_vouchers" ADD CONSTRAINT "cart_vendor_vouchers_cart_id_carts_id_fk" FOREIGN KEY ("cart_id") REFERENCES "public"."carts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cart_vendor_vouchers" ADD CONSTRAINT "cart_vendor_vouchers_vendor_id_vendors_id_fk" FOREIGN KEY ("vendor_id") REFERENCES "public"."vendors"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cart_vendor_vouchers" ADD CONSTRAINT "cart_vendor_vouchers_vendor_voucher_id_vendor_vouchers_id_fk" FOREIGN KEY ("vendor_voucher_id") REFERENCES "public"."vendor_vouchers"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "carts" ADD CONSTRAINT "carts_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "carts" ADD CONSTRAINT "carts_browsing_session_id_browsing_sessions_id_fk" FOREIGN KEY ("browsing_session_id") REFERENCES "public"."browsing_sessions"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "carts" ADD CONSTRAINT "carts_selected_address_id_user_addresses_id_fk" FOREIGN KEY ("selected_address_id") REFERENCES "public"."user_addresses"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "carts" ADD CONSTRAINT "carts_applied_platform_voucher_id_platform_vouchers_id_fk" FOREIGN KEY ("applied_platform_voucher_id") REFERENCES "public"."platform_vouchers"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "user_addresses" ADD CONSTRAINT "user_addresses_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "user_addresses" ADD CONSTRAINT "user_addresses_province_id_provinces_id_fk" FOREIGN KEY ("province_id") REFERENCES "public"."provinces"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "uq_cart_items_cart_variant" ON "cart_items" USING btree ("cart_id","variant_id");--> statement-breakpoint
CREATE INDEX "idx_cart_items_cart_id" ON "cart_items" USING btree ("cart_id");--> statement-breakpoint
CREATE INDEX "idx_cart_items_cart_vendor" ON "cart_items" USING btree ("cart_id","vendor_id");--> statement-breakpoint
CREATE INDEX "idx_cart_items_variant_id" ON "cart_items" USING btree ("variant_id");--> statement-breakpoint
CREATE UNIQUE INDEX "uq_cart_vendor_vouchers_cart_vendor" ON "cart_vendor_vouchers" USING btree ("cart_id","vendor_id");--> statement-breakpoint
CREATE INDEX "idx_cart_vendor_vouchers_cart_id" ON "cart_vendor_vouchers" USING btree ("cart_id");--> statement-breakpoint
CREATE INDEX "idx_cart_vendor_vouchers_voucher_id" ON "cart_vendor_vouchers" USING btree ("vendor_voucher_id");--> statement-breakpoint
CREATE UNIQUE INDEX "uq_carts_user_id" ON "carts" USING btree ("user_id") WHERE "carts"."user_id" IS NOT NULL;--> statement-breakpoint
CREATE UNIQUE INDEX "uq_carts_guest_session_id" ON "carts" USING btree ("browsing_session_id") WHERE "carts"."browsing_session_id" IS NOT NULL AND "carts"."user_id" IS NULL;--> statement-breakpoint
CREATE INDEX "idx_carts_selected_address_id" ON "carts" USING btree ("selected_address_id");--> statement-breakpoint
CREATE INDEX "idx_carts_applied_platform_voucher_id" ON "carts" USING btree ("applied_platform_voucher_id");--> statement-breakpoint
CREATE UNIQUE INDEX "uq_platform_vouchers_code" ON "platform_vouchers" USING btree ("code") WHERE "platform_vouchers"."deleted_at" IS NULL;--> statement-breakpoint
CREATE INDEX "idx_platform_vouchers_active" ON "platform_vouchers" USING btree ("is_active","expires_at");--> statement-breakpoint
CREATE INDEX "idx_user_addresses_user_id" ON "user_addresses" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "idx_user_addresses_province_id" ON "user_addresses" USING btree ("province_id");--> statement-breakpoint
CREATE UNIQUE INDEX "uq_user_addresses_one_default" ON "user_addresses" USING btree ("user_id") WHERE "user_addresses"."is_default" = true AND "user_addresses"."deleted_at" IS NULL;--> statement-breakpoint
ALTER TABLE "vendor_collections" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "vendor_collections" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY "vendor_collections_access_policy" ON "vendor_collections"
  FOR ALL TO boilerplate_app
  USING (
    current_setting('app.access_mode', true) = 'admin'
    OR (current_setting('app.access_mode', true) = 'vendor' AND "vendor_id" = NULLIF(current_setting('app.vendor_id', true), '')::uuid)
    OR (current_setting('app.access_mode', true) = 'public' AND "is_active" = true AND "deleted_at" IS NULL)
  )
  WITH CHECK (
    current_setting('app.access_mode', true) = 'admin'
    OR (current_setting('app.access_mode', true) = 'vendor' AND "vendor_id" = NULLIF(current_setting('app.vendor_id', true), '')::uuid)
  );--> statement-breakpoint
ALTER TABLE "vendor_vouchers" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "vendor_vouchers" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY "vendor_vouchers_access_policy" ON "vendor_vouchers"
  FOR ALL TO boilerplate_app
  USING (
    current_setting('app.access_mode', true) = 'admin'
    OR (current_setting('app.access_mode', true) = 'vendor' AND "vendor_id" = NULLIF(current_setting('app.vendor_id', true), '')::uuid)
    OR (current_setting('app.access_mode', true) = 'public' AND "is_active" = true AND "deleted_at" IS NULL)
  )
  WITH CHECK (
    current_setting('app.access_mode', true) = 'admin'
    OR (current_setting('app.access_mode', true) = 'vendor' AND "vendor_id" = NULLIF(current_setting('app.vendor_id', true), '')::uuid)
  );--> statement-breakpoint
ALTER TABLE "cart_items" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "cart_items" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY "cart_items_access_policy" ON "cart_items"
  FOR ALL TO boilerplate_app
  USING (
    current_setting('app.access_mode', true) = 'admin'
    OR (current_setting('app.access_mode', true) = 'vendor' AND "vendor_id" = NULLIF(current_setting('app.vendor_id', true), '')::uuid)
  )
  WITH CHECK (
    current_setting('app.access_mode', true) = 'admin'
    OR (current_setting('app.access_mode', true) = 'vendor' AND "vendor_id" = NULLIF(current_setting('app.vendor_id', true), '')::uuid)
  );--> statement-breakpoint
ALTER TABLE "cart_vendor_vouchers" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "cart_vendor_vouchers" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY "cart_vendor_vouchers_access_policy" ON "cart_vendor_vouchers"
  FOR ALL TO boilerplate_app
  USING (
    current_setting('app.access_mode', true) = 'admin'
    OR (current_setting('app.access_mode', true) = 'vendor' AND "vendor_id" = NULLIF(current_setting('app.vendor_id', true), '')::uuid)
  )
  WITH CHECK (
    current_setting('app.access_mode', true) = 'admin'
    OR (current_setting('app.access_mode', true) = 'vendor' AND "vendor_id" = NULLIF(current_setting('app.vendor_id', true), '')::uuid)
  );
