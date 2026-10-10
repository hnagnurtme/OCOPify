CREATE TABLE "categories" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" text NOT NULL,
	"slug" text NOT NULL,
	"parent_id" uuid,
	"image_asset_id" uuid,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"is_active" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone,
	CONSTRAINT "uq_categories_slug" UNIQUE("slug"),
	CONSTRAINT "ck_categories_name" CHECK (length(btrim("categories"."name")) > 0),
	CONSTRAINT "ck_categories_slug" CHECK ("categories"."slug" ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
	CONSTRAINT "ck_categories_not_self_parent" CHECK ("categories"."parent_id" IS NULL
                OR "categories"."parent_id" <> "categories"."id"),
	CONSTRAINT "ck_categories_sort_order" CHECK ("categories"."sort_order" >= 0)
);
--> statement-breakpoint
CREATE TABLE "media_assets" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"storage_key" text NOT NULL,
	"original_file_name" text NOT NULL,
	"mime_type" text NOT NULL,
	"size_bytes" bigint NOT NULL,
	"width" integer,
	"height" integer,
	"visibility" text DEFAULT 'PRIVATE' NOT NULL,
	"status" text DEFAULT 'PENDING' NOT NULL,
	"created_by_user_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone,
	CONSTRAINT "uq_media_assets_storage_key" UNIQUE("storage_key"),
	CONSTRAINT "ck_media_assets_status" CHECK ("media_assets"."status" IN (
        'PENDING', 'VERIFIED', 'PUBLISHED', 'REJECTED'
      )),
	CONSTRAINT "ck_media_assets_visibility" CHECK ("media_assets"."visibility" IN ('PRIVATE', 'PUBLIC')),
	CONSTRAINT "ck_media_assets_size_bytes" CHECK ("media_assets"."size_bytes" > 0
        AND "media_assets"."size_bytes" <= 9007199254740991),
	CONSTRAINT "ck_media_assets_dimensions" CHECK (
        ("media_assets"."width" IS NULL AND "media_assets"."height" IS NULL)
        OR (
          "media_assets"."width" IS NOT NULL
          AND "media_assets"."height" IS NOT NULL
          AND "media_assets"."width" > 0
          AND "media_assets"."height" > 0
        )
      ),
	CONSTRAINT "ck_media_assets_published_image" CHECK (
        "media_assets"."status" <> 'PUBLISHED'
        OR (
          "media_assets"."visibility" = 'PUBLIC'
          AND "media_assets"."mime_type" LIKE 'image/%'
          AND "media_assets"."width" IS NOT NULL
          AND "media_assets"."height" IS NOT NULL
        )
      ),
	CONSTRAINT "ck_media_assets_storage_key" CHECK (length(btrim("media_assets"."storage_key")) > 0)
);
--> statement-breakpoint
CREATE TABLE "provinces" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"code" text NOT NULL,
	"name" text NOT NULL,
	"region_id" uuid NOT NULL,
	"is_active" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "uq_provinces_code" UNIQUE("code"),
	CONSTRAINT "ck_provinces_code" CHECK (length(btrim("provinces"."code")) > 0),
	CONSTRAINT "ck_provinces_name" CHECK (length(btrim("provinces"."name")) > 0)
);
--> statement-breakpoint
CREATE TABLE "regions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"code" text NOT NULL,
	"slug" text NOT NULL,
	"name" text NOT NULL,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"is_active" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "uq_regions_code" UNIQUE("code"),
	CONSTRAINT "uq_regions_slug" UNIQUE("slug"),
	CONSTRAINT "ck_regions_code" CHECK (length(btrim("regions"."code")) > 0),
	CONSTRAINT "ck_regions_name" CHECK (length(btrim("regions"."name")) > 0),
	CONSTRAINT "ck_regions_slug" CHECK ("regions"."slug" ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
	CONSTRAINT "ck_regions_sort_order" CHECK ("regions"."sort_order" >= 0)
);
--> statement-breakpoint
ALTER TABLE "categories" ADD CONSTRAINT "categories_image_asset_id_media_assets_id_fk" FOREIGN KEY ("image_asset_id") REFERENCES "public"."media_assets"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "categories" ADD CONSTRAINT "fk_categories_parent_id" FOREIGN KEY ("parent_id") REFERENCES "public"."categories"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "media_assets" ADD CONSTRAINT "media_assets_created_by_user_id_users_id_fk" FOREIGN KEY ("created_by_user_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "provinces" ADD CONSTRAINT "provinces_region_id_regions_id_fk" FOREIGN KEY ("region_id") REFERENCES "public"."regions"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "idx_categories_parent_order" ON "categories" USING btree ("parent_id","sort_order","id");--> statement-breakpoint
CREATE INDEX "idx_categories_image_asset_id" ON "categories" USING btree ("image_asset_id");--> statement-breakpoint
CREATE INDEX "idx_categories_public_order" ON "categories" USING btree ("sort_order","id") WHERE 
                "categories"."is_active" = true
                AND "categories"."deleted_at" IS NULL
            ;--> statement-breakpoint
CREATE INDEX "idx_media_assets_created_by_user_id" ON "media_assets" USING btree ("created_by_user_id");--> statement-breakpoint
CREATE INDEX "idx_media_assets_public" ON "media_assets" USING btree ("visibility","status","id") WHERE "media_assets"."deleted_at" IS NULL;--> statement-breakpoint
CREATE INDEX "idx_provinces_region_id" ON "provinces" USING btree ("region_id");--> statement-breakpoint
CREATE INDEX "idx_provinces_public_name" ON "provinces" USING btree ("name","id") WHERE "provinces"."is_active" = true;--> statement-breakpoint
CREATE INDEX "idx_regions_public_order" ON "regions" USING btree ("sort_order","id") WHERE "regions"."is_active" = true;--> statement-breakpoint
CREATE UNIQUE INDEX "uq_vendors_tax_id" ON "vendors" USING btree ("tax_id") WHERE "vendors"."tax_id" IS NOT NULL;

--> statement-breakpoint
ALTER TABLE public.media_assets ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE public.media_assets FORCE ROW LEVEL SECURITY;
--> statement-breakpoint

CREATE POLICY media_assets_access_policy
ON public.media_assets
FOR ALL
TO boilerplate_app
USING (
  current_setting('app.access_mode', true) = 'admin'
  OR (
    current_setting('app.access_mode', true) = 'public'
    AND visibility = 'PUBLIC'
    AND status = 'PUBLISHED'
    AND deleted_at IS NULL
  )
)
WITH CHECK (
  current_setting('app.access_mode', true) = 'admin'
);

--> statement-breakpoint
ALTER TABLE public.regions ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE public.regions FORCE ROW LEVEL SECURITY;
--> statement-breakpoint

CREATE POLICY regions_access_policy
ON public.regions
FOR ALL
TO boilerplate_app
USING (
  current_setting('app.access_mode', true) = 'admin'
  OR (
    current_setting('app.access_mode', true) = 'public'
    AND is_active = true
  )
)
WITH CHECK (
  current_setting('app.access_mode', true) = 'admin'
);

--> statement-breakpoint
ALTER TABLE public.provinces ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE public.provinces FORCE ROW LEVEL SECURITY;
--> statement-breakpoint

CREATE POLICY provinces_access_policy
ON public.provinces
FOR ALL
TO boilerplate_app
USING (
  current_setting('app.access_mode', true) = 'admin'
  OR (
    current_setting('app.access_mode', true) = 'public'
    AND is_active = true
    AND EXISTS (
      SELECT 1
      FROM public.regions r
      WHERE r.id = provinces.region_id
        AND r.is_active = true
    )
  )
)
WITH CHECK (
  current_setting('app.access_mode', true) = 'admin'
);

--> statement-breakpoint
ALTER TABLE public.categories ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE public.categories FORCE ROW LEVEL SECURITY;
--> statement-breakpoint

CREATE POLICY categories_access_policy
ON public.categories
FOR ALL
TO boilerplate_app
USING (
  current_setting('app.access_mode', true) = 'admin'
  OR (
    current_setting('app.access_mode', true) = 'public'
    AND is_active = true
    AND deleted_at IS NULL
  )
)
WITH CHECK (
  current_setting('app.access_mode', true) = 'admin'
);

--> statement-breakpoint
CREATE FUNCTION public.set_homepage_updated_at()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog
AS $$
BEGIN
  NEW.updated_at := statement_timestamp();
  RETURN NEW;
END;
$$;

--> statement-breakpoint
CREATE TRIGGER trg_media_assets_updated_at
BEFORE UPDATE ON public.media_assets
FOR EACH ROW
EXECUTE FUNCTION public.set_homepage_updated_at();

--> statement-breakpoint
CREATE TRIGGER trg_categories_updated_at
BEFORE UPDATE ON public.categories
FOR EACH ROW
EXECUTE FUNCTION public.set_homepage_updated_at();

--> statement-breakpoint
CREATE TRIGGER trg_regions_updated_at
BEFORE UPDATE ON public.regions
FOR EACH ROW
EXECUTE FUNCTION public.set_homepage_updated_at();

--> statement-breakpoint
CREATE TRIGGER trg_provinces_updated_at
BEFORE UPDATE ON public.provinces
FOR EACH ROW
EXECUTE FUNCTION public.set_homepage_updated_at();
