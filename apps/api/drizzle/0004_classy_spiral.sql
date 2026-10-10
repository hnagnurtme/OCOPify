CREATE TABLE "product_certifications" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"product_id" uuid NOT NULL,
	"vendor_id" uuid NOT NULL,
	"star_rating" integer NOT NULL,
	"certificate_number" text NOT NULL,
	"issuing_authority" text NOT NULL,
	"issued_at" timestamp with time zone NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"document_asset_id" uuid NOT NULL,
	"status" text DEFAULT 'PENDING' NOT NULL,
	"is_current" boolean DEFAULT false NOT NULL,
	"verified_by_user_id" uuid,
	"verified_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone,
	CONSTRAINT "ck_product_certifications_status" CHECK ("product_certifications"."status" IN ('PENDING', 'VERIFIED', 'REVOKED')),
	CONSTRAINT "ck_product_certifications_star_rating" CHECK ("product_certifications"."star_rating" IN (3, 4, 5)),
	CONSTRAINT "ck_product_certifications_number" CHECK (length(btrim("product_certifications"."certificate_number")) > 0),
	CONSTRAINT "ck_product_certifications_authority" CHECK (length(btrim("product_certifications"."issuing_authority")) > 0),
	CONSTRAINT "ck_product_certifications_dates" CHECK ("product_certifications"."expires_at" > "product_certifications"."issued_at"),
	CONSTRAINT "ck_product_certifications_verification" CHECK (
        (
          "product_certifications"."status" = 'PENDING'
          AND "product_certifications"."verified_by_user_id" IS NULL
          AND "product_certifications"."verified_at" IS NULL
        )
        OR (
          "product_certifications"."status" IN ('VERIFIED', 'REVOKED')
          AND "product_certifications"."verified_by_user_id" IS NOT NULL
          AND "product_certifications"."verified_at" IS NOT NULL
        )
      ),
	CONSTRAINT "ck_product_certifications_current" CHECK (
        NOT "product_certifications"."is_current"
        OR (
          "product_certifications"."status" = 'VERIFIED'
          AND "product_certifications"."deleted_at" IS NULL
        )
      )
);
--> statement-breakpoint
CREATE TABLE "product_images" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"product_id" uuid NOT NULL,
	"asset_id" uuid NOT NULL,
	"alt_text" text,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone,
	CONSTRAINT "ck_product_images_sort_order" CHECK ("product_images"."sort_order" >= 0)
);
--> statement-breakpoint
CREATE TABLE "product_variants" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"product_id" uuid NOT NULL,
	"vendor_id" uuid NOT NULL,
	"sku" text NOT NULL,
	"name" text NOT NULL,
	"price_minor" bigint NOT NULL,
	"currency_code" char(3) DEFAULT 'VND' NOT NULL,
	"is_default" boolean DEFAULT false NOT NULL,
	"is_active" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone,
	CONSTRAINT "uq_product_variants_vendor_sku" UNIQUE("vendor_id","sku"),
	CONSTRAINT "ck_product_variants_sku" CHECK (length(btrim("product_variants"."sku")) > 0),
	CONSTRAINT "ck_product_variants_name" CHECK (length(btrim("product_variants"."name")) > 0),
	CONSTRAINT "ck_product_variants_price_minor" CHECK ("product_variants"."price_minor" >= 0
          AND "product_variants"."price_minor" <= 9007199254740991),
	CONSTRAINT "ck_product_variants_currency_code" CHECK ("product_variants"."currency_code" = 'VND'),
	CONSTRAINT "ck_product_variants_default_active" CHECK (NOT "product_variants"."is_default" OR "product_variants"."is_active"),
	CONSTRAINT "ck_product_variants_deleted_inactive" CHECK ("product_variants"."deleted_at" IS NULL
          OR (NOT "product_variants"."is_active" AND NOT "product_variants"."is_default"))
);
--> statement-breakpoint
CREATE TABLE "products" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"vendor_id" uuid NOT NULL,
	"category_id" uuid NOT NULL,
	"origin_province_id" uuid NOT NULL,
	"name" text NOT NULL,
	"slug" text NOT NULL,
	"summary" text,
	"description" text,
	"status" text DEFAULT 'DRAFT' NOT NULL,
	"published_at" timestamp with time zone,
	"is_featured" boolean DEFAULT false NOT NULL,
	"featured_sort_order" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone,
	CONSTRAINT "uq_products_slug" UNIQUE("slug"),
	CONSTRAINT "uq_products_id_vendor_id" UNIQUE("id","vendor_id"),
	CONSTRAINT "ck_products_status" CHECK ("products"."status" IN ('DRAFT', 'PUBLISHED', 'ARCHIVED')),
	CONSTRAINT "ck_products_name" CHECK (length(btrim("products"."name")) > 0),
	CONSTRAINT "ck_products_slug" CHECK ("products"."slug" ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
	CONSTRAINT "ck_products_featured_sort_order" CHECK ("products"."featured_sort_order" >= 0),
	CONSTRAINT "ck_products_published_at" CHECK ("products"."status" <> 'PUBLISHED' OR "products"."published_at" IS NOT NULL),
	CONSTRAINT "ck_products_deleted_status" CHECK ("products"."deleted_at" IS NULL OR "products"."status" = 'ARCHIVED')
);
--> statement-breakpoint
ALTER TABLE "vendors" ADD COLUMN "description" text;--> statement-breakpoint
ALTER TABLE "vendors" ADD COLUMN "logo_asset_id" uuid;--> statement-breakpoint
ALTER TABLE "vendors" ADD COLUMN "cover_asset_id" uuid;--> statement-breakpoint
ALTER TABLE "vendors" ADD COLUMN "province_id" uuid;--> statement-breakpoint
ALTER TABLE "vendors" ADD COLUMN "is_featured" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "vendors" ADD COLUMN "featured_sort_order" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "product_certifications" ADD CONSTRAINT "product_certifications_document_asset_id_media_assets_id_fk" FOREIGN KEY ("document_asset_id") REFERENCES "public"."media_assets"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "product_certifications" ADD CONSTRAINT "product_certifications_verified_by_user_id_users_id_fk" FOREIGN KEY ("verified_by_user_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "product_certifications" ADD CONSTRAINT "fk_product_certifications_product_vendor" FOREIGN KEY ("product_id","vendor_id") REFERENCES "public"."products"("id","vendor_id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "product_images" ADD CONSTRAINT "product_images_product_id_products_id_fk" FOREIGN KEY ("product_id") REFERENCES "public"."products"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "product_images" ADD CONSTRAINT "product_images_asset_id_media_assets_id_fk" FOREIGN KEY ("asset_id") REFERENCES "public"."media_assets"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "product_variants" ADD CONSTRAINT "fk_product_variants_product_vendor" FOREIGN KEY ("product_id","vendor_id") REFERENCES "public"."products"("id","vendor_id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "products" ADD CONSTRAINT "products_vendor_id_vendors_id_fk" FOREIGN KEY ("vendor_id") REFERENCES "public"."vendors"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "products" ADD CONSTRAINT "products_category_id_categories_id_fk" FOREIGN KEY ("category_id") REFERENCES "public"."categories"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "products" ADD CONSTRAINT "products_origin_province_id_provinces_id_fk" FOREIGN KEY ("origin_province_id") REFERENCES "public"."provinces"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "uq_product_certifications_current" ON "product_certifications" USING btree ("product_id") WHERE 
        "product_certifications"."is_current" = true
        AND "product_certifications"."deleted_at" IS NULL
      ;--> statement-breakpoint
CREATE INDEX "idx_product_certifications_product_vendor" ON "product_certifications" USING btree ("product_id","vendor_id");--> statement-breakpoint
CREATE INDEX "idx_product_certifications_vendor_id" ON "product_certifications" USING btree ("vendor_id");--> statement-breakpoint
CREATE INDEX "idx_product_certifications_document_asset_id" ON "product_certifications" USING btree ("document_asset_id");--> statement-breakpoint
CREATE INDEX "idx_product_certifications_verified_by_user_id" ON "product_certifications" USING btree ("verified_by_user_id");--> statement-breakpoint
CREATE UNIQUE INDEX "uq_product_images_live_asset" ON "product_images" USING btree ("product_id","asset_id") WHERE "product_images"."deleted_at" IS NULL;--> statement-breakpoint
CREATE INDEX "idx_product_images_product_sort" ON "product_images" USING btree ("product_id","sort_order","id");--> statement-breakpoint
CREATE INDEX "idx_product_images_asset_id" ON "product_images" USING btree ("asset_id");--> statement-breakpoint
CREATE INDEX "idx_product_variants_product_vendor" ON "product_variants" USING btree ("product_id","vendor_id");--> statement-breakpoint
CREATE UNIQUE INDEX "uq_product_variants_active_default" ON "product_variants" USING btree ("product_id") WHERE 
        "product_variants"."is_default" = true
        AND "product_variants"."is_active" = true
        AND "product_variants"."deleted_at" IS NULL
      ;--> statement-breakpoint
CREATE INDEX "idx_products_vendor_created" ON "products" USING btree ("vendor_id","created_at","id");--> statement-breakpoint
CREATE INDEX "idx_products_category_id" ON "products" USING btree ("category_id");--> statement-breakpoint
CREATE INDEX "idx_products_origin_province_id" ON "products" USING btree ("origin_province_id");--> statement-breakpoint
CREATE INDEX "idx_products_featured" ON "products" USING btree ("featured_sort_order","id") WHERE 
        "products"."status" = 'PUBLISHED'
        AND "products"."is_featured" = true
        AND "products"."deleted_at" IS NULL
      ;--> statement-breakpoint
ALTER TABLE "vendors" ADD CONSTRAINT "vendors_logo_asset_id_media_assets_id_fk" FOREIGN KEY ("logo_asset_id") REFERENCES "public"."media_assets"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "vendors" ADD CONSTRAINT "vendors_cover_asset_id_media_assets_id_fk" FOREIGN KEY ("cover_asset_id") REFERENCES "public"."media_assets"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "vendors" ADD CONSTRAINT "vendors_province_id_provinces_id_fk" FOREIGN KEY ("province_id") REFERENCES "public"."provinces"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "idx_vendors_logo_asset_id" ON "vendors" USING btree ("logo_asset_id");--> statement-breakpoint
CREATE INDEX "idx_vendors_cover_asset_id" ON "vendors" USING btree ("cover_asset_id");--> statement-breakpoint
CREATE INDEX "idx_vendors_province_id" ON "vendors" USING btree ("province_id");--> statement-breakpoint
CREATE INDEX "idx_vendors_featured" ON "vendors" USING btree ("featured_sort_order","id") WHERE 
    "vendors"."is_featured" = true
    AND "vendors"."is_active" = true
    AND "vendors"."operational_status" = 'READY_FOR_SALE'
    AND "vendors"."deleted_at" IS NULL
  ;--> statement-breakpoint
ALTER TABLE "vendors" ADD CONSTRAINT "ck_vendors_featured_sort_order" CHECK ("vendors"."featured_sort_order" >= 0);

--> statement-breakpoint

ALTER TABLE public.products ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE public.products FORCE ROW LEVEL SECURITY;
--> statement-breakpoint

CREATE POLICY products_access_policy
ON public.products
FOR ALL
TO boilerplate_app
USING (
  current_setting('app.access_mode', true) = 'admin'
)
WITH CHECK (
  current_setting('app.access_mode', true) = 'admin'
);
--> statement-breakpoint

ALTER TABLE public.product_variants ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE public.product_variants FORCE ROW LEVEL SECURITY;
--> statement-breakpoint

CREATE POLICY product_variants_access_policy
ON public.product_variants
FOR ALL
TO boilerplate_app
USING (
  current_setting('app.access_mode', true) = 'admin'
)
WITH CHECK (
  current_setting('app.access_mode', true) = 'admin'
);
--> statement-breakpoint

ALTER TABLE public.product_images ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE public.product_images FORCE ROW LEVEL SECURITY;
--> statement-breakpoint

CREATE POLICY product_images_access_policy
ON public.product_images
FOR ALL
TO boilerplate_app
USING (
  current_setting('app.access_mode', true) = 'admin'
)
WITH CHECK (
  current_setting('app.access_mode', true) = 'admin'
);
--> statement-breakpoint

ALTER TABLE public.product_certifications ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE public.product_certifications FORCE ROW LEVEL SECURITY;
--> statement-breakpoint

CREATE POLICY product_certifications_access_policy
ON public.product_certifications
FOR ALL
TO boilerplate_app
USING (
  current_setting('app.access_mode', true) = 'admin'
)
WITH CHECK (
  current_setting('app.access_mode', true) = 'admin'
);

--> statement-breakpoint

CREATE TRIGGER trg_products_updated_at
BEFORE UPDATE ON public.products
FOR EACH ROW
EXECUTE FUNCTION public.set_homepage_updated_at();
--> statement-breakpoint

CREATE TRIGGER trg_product_variants_updated_at
BEFORE UPDATE ON public.product_variants
FOR EACH ROW
EXECUTE FUNCTION public.set_homepage_updated_at();
--> statement-breakpoint

CREATE TRIGGER trg_product_images_updated_at
BEFORE UPDATE ON public.product_images
FOR EACH ROW
EXECUTE FUNCTION public.set_homepage_updated_at();
--> statement-breakpoint

CREATE TRIGGER trg_product_certifications_updated_at
BEFORE UPDATE ON public.product_certifications
FOR EACH ROW
EXECUTE FUNCTION public.set_homepage_updated_at();
--> statement-breakpoint

CREATE TRIGGER trg_vendors_updated_at
BEFORE UPDATE ON public.vendors
FOR EACH ROW
EXECUTE FUNCTION public.set_homepage_updated_at();
