CREATE TABLE "vendor_collection_products" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"collection_id" uuid NOT NULL,
	"product_id" uuid NOT NULL,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "ck_vendor_collection_products_sort_order" CHECK ("vendor_collection_products"."sort_order" >= 0)
);
--> statement-breakpoint
CREATE TABLE "vendor_collections" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"vendor_id" uuid NOT NULL,
	"title" text NOT NULL,
	"slug" text NOT NULL,
	"description" text,
	"cover_asset_id" uuid,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone,
	CONSTRAINT "ck_vendor_collections_title" CHECK (length(btrim("vendor_collections"."title")) > 0),
	CONSTRAINT "ck_vendor_collections_slug" CHECK (length(btrim("vendor_collections"."slug")) > 0),
	CONSTRAINT "ck_vendor_collections_sort_order" CHECK ("vendor_collections"."sort_order" >= 0)
);
--> statement-breakpoint
CREATE TABLE "vendor_vouchers" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"vendor_id" uuid NOT NULL,
	"code" text NOT NULL,
	"title" text NOT NULL,
	"description" text,
	"discount_type" text DEFAULT 'PERCENTAGE' NOT NULL,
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
	CONSTRAINT "ck_vendor_vouchers_discount_type" CHECK ("vendor_vouchers"."discount_type" IN ('PERCENTAGE', 'FIXED_AMOUNT')),
	CONSTRAINT "ck_vendor_vouchers_discount_value" CHECK ("vendor_vouchers"."discount_value" > 0),
	CONSTRAINT "ck_vendor_vouchers_min_order" CHECK ("vendor_vouchers"."min_order_value_minor" >= 0),
	CONSTRAINT "ck_vendor_vouchers_used_count" CHECK ("vendor_vouchers"."used_count" >= 0),
	CONSTRAINT "ck_vendor_vouchers_validity_window" CHECK ("vendor_vouchers"."expires_at" > "vendor_vouchers"."starts_at")
);
--> statement-breakpoint
ALTER TABLE "vendors" ADD COLUMN "follower_count" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "vendors" ADD COLUMN "chat_response_rate" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "vendors" ADD COLUMN "farmer_count" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "vendors" ADD COLUMN "total_sold_count" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "vendor_collection_products" ADD CONSTRAINT "vendor_collection_products_collection_id_vendor_collections_id_fk" FOREIGN KEY ("collection_id") REFERENCES "public"."vendor_collections"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "vendor_collection_products" ADD CONSTRAINT "vendor_collection_products_product_id_products_id_fk" FOREIGN KEY ("product_id") REFERENCES "public"."products"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "vendor_collections" ADD CONSTRAINT "vendor_collections_vendor_id_vendors_id_fk" FOREIGN KEY ("vendor_id") REFERENCES "public"."vendors"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "vendor_collections" ADD CONSTRAINT "vendor_collections_cover_asset_id_media_assets_id_fk" FOREIGN KEY ("cover_asset_id") REFERENCES "public"."media_assets"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "vendor_vouchers" ADD CONSTRAINT "vendor_vouchers_vendor_id_vendors_id_fk" FOREIGN KEY ("vendor_id") REFERENCES "public"."vendors"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "uq_vendor_collection_products_collection_product" ON "vendor_collection_products" USING btree ("collection_id","product_id");--> statement-breakpoint
CREATE INDEX "idx_vendor_collection_products_collection_id" ON "vendor_collection_products" USING btree ("collection_id");--> statement-breakpoint
CREATE INDEX "idx_vendor_collection_products_product_id" ON "vendor_collection_products" USING btree ("product_id");--> statement-breakpoint
CREATE UNIQUE INDEX "uq_vendor_collections_vendor_slug" ON "vendor_collections" USING btree ("vendor_id","slug") WHERE "vendor_collections"."deleted_at" IS NULL;--> statement-breakpoint
CREATE INDEX "idx_vendor_collections_vendor_id" ON "vendor_collections" USING btree ("vendor_id");--> statement-breakpoint
CREATE INDEX "idx_vendor_collections_active" ON "vendor_collections" USING btree ("vendor_id","is_active","sort_order");--> statement-breakpoint
CREATE UNIQUE INDEX "uq_vendor_vouchers_vendor_code" ON "vendor_vouchers" USING btree ("vendor_id","code") WHERE "vendor_vouchers"."deleted_at" IS NULL;--> statement-breakpoint
CREATE INDEX "idx_vendor_vouchers_vendor_id" ON "vendor_vouchers" USING btree ("vendor_id");--> statement-breakpoint
CREATE INDEX "idx_vendor_vouchers_active" ON "vendor_vouchers" USING btree ("vendor_id","is_active","expires_at");--> statement-breakpoint
ALTER TABLE "vendors" ADD CONSTRAINT "ck_vendors_follower_count" CHECK ("vendors"."follower_count" >= 0);--> statement-breakpoint
ALTER TABLE "vendors" ADD CONSTRAINT "ck_vendors_chat_response_rate" CHECK ("vendors"."chat_response_rate" >= 0 AND "vendors"."chat_response_rate" <= 100);--> statement-breakpoint
ALTER TABLE "vendors" ADD CONSTRAINT "ck_vendors_farmer_count" CHECK ("vendors"."farmer_count" >= 0);--> statement-breakpoint
ALTER TABLE "vendors" ADD CONSTRAINT "ck_vendors_total_sold_count" CHECK ("vendors"."total_sold_count" >= 0);