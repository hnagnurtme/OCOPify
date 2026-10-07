CREATE TABLE "banners" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"title" text NOT NULL,
	"description" text DEFAULT '' NOT NULL,
	"desktop_asset_id" uuid NOT NULL,
	"mobile_asset_id" uuid,
	"cta_label" text,
	"target_type" text,
	"target_value" jsonb,
	"placement" text DEFAULT 'HOME_HERO' NOT NULL,
	"starts_at" timestamp with time zone NOT NULL,
	"ends_at" timestamp with time zone,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"status" text DEFAULT 'DRAFT' NOT NULL,
	"published_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone,
	CONSTRAINT "ck_banners_title" CHECK (length(btrim("banners"."title")) > 0),
	CONSTRAINT "ck_banners_placement" CHECK ("banners"."placement" = 'HOME_HERO'),
	CONSTRAINT "ck_banners_status" CHECK ("banners"."status" IN ('DRAFT', 'PUBLISHED', 'ARCHIVED')),
	CONSTRAINT "ck_banners_schedule" CHECK ("banners"."ends_at" IS NULL OR "banners"."ends_at" > "banners"."starts_at"),
	CONSTRAINT "ck_banners_sort_order" CHECK ("banners"."sort_order" >= 0),
	CONSTRAINT "ck_banners_published_at" CHECK ("banners"."status" <> 'PUBLISHED'
          OR "banners"."published_at" IS NOT NULL),
	CONSTRAINT "ck_banners_deleted_status" CHECK ("banners"."deleted_at" IS NULL
          OR "banners"."status" = 'ARCHIVED'),
	CONSTRAINT "ck_banners_cta" CHECK (
        (
          "banners"."cta_label" IS NULL
          AND "banners"."target_type" IS NULL
          AND "banners"."target_value" IS NULL
        )
        OR (
          "banners"."cta_label" IS NOT NULL
          AND length(btrim("banners"."cta_label")) > 0
          AND "banners"."target_type" IS NOT NULL
          AND "banners"."target_type" IN (
            'PRODUCT', 'VENDOR', 'STORY', 'CATEGORY', 'CATALOG'
          )
          AND "banners"."target_value" IS NOT NULL
          AND jsonb_typeof("banners"."target_value") = 'object'
        )
      )
);
--> statement-breakpoint
CREATE TABLE "flash_sale_products" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"flash_sale_id" uuid NOT NULL,
	"variant_id" uuid NOT NULL,
	"price_minor" bigint NOT NULL,
	"currency_code" char(3) DEFAULT 'VND' NOT NULL,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone,
	CONSTRAINT "ck_flash_sale_products_price" CHECK ("flash_sale_products"."price_minor" > 0
          AND "flash_sale_products"."price_minor" <= 9007199254740991),
	CONSTRAINT "ck_flash_sale_products_currency" CHECK ("flash_sale_products"."currency_code" = 'VND'),
	CONSTRAINT "ck_flash_sale_products_sort_order" CHECK ("flash_sale_products"."sort_order" >= 0)
);
--> statement-breakpoint
CREATE TABLE "flash_sales" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" text NOT NULL,
	"slug" text NOT NULL,
	"starts_at" timestamp with time zone NOT NULL,
	"ends_at" timestamp with time zone NOT NULL,
	"status" text DEFAULT 'DRAFT' NOT NULL,
	"published_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone,
	CONSTRAINT "uq_flash_sales_slug" UNIQUE("slug"),
	CONSTRAINT "ck_flash_sales_name" CHECK (length(btrim("flash_sales"."name")) > 0),
	CONSTRAINT "ck_flash_sales_slug" CHECK ("flash_sales"."slug" ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
	CONSTRAINT "ck_flash_sales_status" CHECK ("flash_sales"."status" IN ('DRAFT', 'PUBLISHED', 'ARCHIVED')),
	CONSTRAINT "ck_flash_sales_schedule" CHECK ("flash_sales"."ends_at" > "flash_sales"."starts_at"),
	CONSTRAINT "ck_flash_sales_published_at" CHECK ("flash_sales"."status" <> 'PUBLISHED'
          OR "flash_sales"."published_at" IS NOT NULL),
	CONSTRAINT "ck_flash_sales_deleted_status" CHECK ("flash_sales"."deleted_at" IS NULL
          OR "flash_sales"."status" = 'ARCHIVED')
);
--> statement-breakpoint
CREATE TABLE "stories" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"title" text NOT NULL,
	"slug" text NOT NULL,
	"excerpt" text NOT NULL,
	"body" text NOT NULL,
	"cover_asset_id" uuid NOT NULL,
	"vendor_id" uuid,
	"province_id" uuid,
	"is_featured" boolean DEFAULT false NOT NULL,
	"featured_sort_order" integer DEFAULT 0 NOT NULL,
	"status" text DEFAULT 'DRAFT' NOT NULL,
	"published_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone,
	CONSTRAINT "uq_stories_slug" UNIQUE("slug"),
	CONSTRAINT "ck_stories_title" CHECK (length(btrim("stories"."title")) > 0),
	CONSTRAINT "ck_stories_excerpt" CHECK (length(btrim("stories"."excerpt")) > 0),
	CONSTRAINT "ck_stories_body" CHECK (length(btrim("stories"."body")) > 0),
	CONSTRAINT "ck_stories_slug" CHECK ("stories"."slug" ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
	CONSTRAINT "ck_stories_status" CHECK ("stories"."status" IN ('DRAFT', 'PUBLISHED', 'ARCHIVED')),
	CONSTRAINT "ck_stories_featured_sort_order" CHECK ("stories"."featured_sort_order" >= 0),
	CONSTRAINT "ck_stories_published_at" CHECK ("stories"."status" <> 'PUBLISHED'
          OR "stories"."published_at" IS NOT NULL),
	CONSTRAINT "ck_stories_deleted_status" CHECK ("stories"."deleted_at" IS NULL
          OR "stories"."status" = 'ARCHIVED')
);
--> statement-breakpoint
ALTER TABLE "banners" ADD CONSTRAINT "banners_desktop_asset_id_media_assets_id_fk" FOREIGN KEY ("desktop_asset_id") REFERENCES "public"."media_assets"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "banners" ADD CONSTRAINT "banners_mobile_asset_id_media_assets_id_fk" FOREIGN KEY ("mobile_asset_id") REFERENCES "public"."media_assets"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "flash_sale_products" ADD CONSTRAINT "flash_sale_products_flash_sale_id_flash_sales_id_fk" FOREIGN KEY ("flash_sale_id") REFERENCES "public"."flash_sales"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "flash_sale_products" ADD CONSTRAINT "flash_sale_products_variant_id_product_variants_id_fk" FOREIGN KEY ("variant_id") REFERENCES "public"."product_variants"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "stories" ADD CONSTRAINT "stories_cover_asset_id_media_assets_id_fk" FOREIGN KEY ("cover_asset_id") REFERENCES "public"."media_assets"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "stories" ADD CONSTRAINT "stories_vendor_id_vendors_id_fk" FOREIGN KEY ("vendor_id") REFERENCES "public"."vendors"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "stories" ADD CONSTRAINT "stories_province_id_provinces_id_fk" FOREIGN KEY ("province_id") REFERENCES "public"."provinces"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "idx_banners_desktop_asset_id" ON "banners" USING btree ("desktop_asset_id");--> statement-breakpoint
CREATE INDEX "idx_banners_mobile_asset_id" ON "banners" USING btree ("mobile_asset_id");--> statement-breakpoint
CREATE INDEX "idx_banners_public_placement_sort" ON "banners" USING btree ("placement","sort_order","id") WHERE 
        "banners"."status" = 'PUBLISHED'
        AND "banners"."deleted_at" IS NULL
      ;--> statement-breakpoint
CREATE UNIQUE INDEX "uq_flash_sale_products_live_variant" ON "flash_sale_products" USING btree ("flash_sale_id","variant_id") WHERE "flash_sale_products"."deleted_at" IS NULL;--> statement-breakpoint
CREATE INDEX "idx_flash_sale_products_campaign_sort" ON "flash_sale_products" USING btree ("flash_sale_id","sort_order","id");--> statement-breakpoint
CREATE INDEX "idx_flash_sale_products_variant_id" ON "flash_sale_products" USING btree ("variant_id");--> statement-breakpoint
CREATE INDEX "idx_flash_sales_published_schedule" ON "flash_sales" USING btree ("starts_at","ends_at") WHERE 
        "flash_sales"."status" = 'PUBLISHED'
        AND "flash_sales"."deleted_at" IS NULL
      ;--> statement-breakpoint
CREATE INDEX "idx_stories_cover_asset_id" ON "stories" USING btree ("cover_asset_id");--> statement-breakpoint
CREATE INDEX "idx_stories_vendor_id" ON "stories" USING btree ("vendor_id");--> statement-breakpoint
CREATE INDEX "idx_stories_province_id" ON "stories" USING btree ("province_id");--> statement-breakpoint
CREATE INDEX "idx_stories_published" ON "stories" USING btree ("published_at","id") WHERE 
        "stories"."status" = 'PUBLISHED'
        AND "stories"."deleted_at" IS NULL
      ;--> statement-breakpoint
CREATE INDEX "idx_stories_featured" ON "stories" USING btree ("featured_sort_order","id") WHERE 
        "stories"."status" = 'PUBLISHED'
        AND "stories"."is_featured" = true
        AND "stories"."deleted_at" IS NULL
      ;

--> statement-breakpoint

ALTER TABLE public.flash_sales
ADD CONSTRAINT ex_flash_sales_published_schedule
EXCLUDE USING gist (
  tstzrange(starts_at, ends_at, '[)') WITH &&
)
WHERE (
  status = 'PUBLISHED'
  AND deleted_at IS NULL
);

--> statement-breakpoint

ALTER TABLE public.flash_sales ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE public.flash_sales FORCE ROW LEVEL SECURITY;
--> statement-breakpoint

CREATE POLICY flash_sales_access_policy
ON public.flash_sales
FOR ALL TO boilerplate_app
USING (current_setting('app.access_mode', true) = 'admin')
WITH CHECK (current_setting('app.access_mode', true) = 'admin');
--> statement-breakpoint

ALTER TABLE public.flash_sale_products ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE public.flash_sale_products FORCE ROW LEVEL SECURITY;
--> statement-breakpoint

CREATE POLICY flash_sale_products_access_policy
ON public.flash_sale_products
FOR ALL TO boilerplate_app
USING (current_setting('app.access_mode', true) = 'admin')
WITH CHECK (current_setting('app.access_mode', true) = 'admin');
--> statement-breakpoint

ALTER TABLE public.banners ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE public.banners FORCE ROW LEVEL SECURITY;
--> statement-breakpoint

CREATE POLICY banners_access_policy
ON public.banners
FOR ALL TO boilerplate_app
USING (current_setting('app.access_mode', true) = 'admin')
WITH CHECK (current_setting('app.access_mode', true) = 'admin');
--> statement-breakpoint

ALTER TABLE public.stories ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE public.stories FORCE ROW LEVEL SECURITY;
--> statement-breakpoint

CREATE POLICY stories_access_policy
ON public.stories
FOR ALL TO boilerplate_app
USING (current_setting('app.access_mode', true) = 'admin')
WITH CHECK (current_setting('app.access_mode', true) = 'admin');

--> statement-breakpoint

CREATE TRIGGER trg_flash_sales_updated_at
BEFORE UPDATE ON public.flash_sales
FOR EACH ROW
EXECUTE FUNCTION public.set_homepage_updated_at();
--> statement-breakpoint

CREATE TRIGGER trg_flash_sale_products_updated_at
BEFORE UPDATE ON public.flash_sale_products
FOR EACH ROW
EXECUTE FUNCTION public.set_homepage_updated_at();
--> statement-breakpoint

CREATE TRIGGER trg_banners_updated_at
BEFORE UPDATE ON public.banners
FOR EACH ROW
EXECUTE FUNCTION public.set_homepage_updated_at();
--> statement-breakpoint

CREATE TRIGGER trg_stories_updated_at
BEFORE UPDATE ON public.stories
FOR EACH ROW
EXECUTE FUNCTION public.set_homepage_updated_at();
