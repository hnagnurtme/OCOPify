ALTER TABLE "products" DROP CONSTRAINT "ck_products_status";--> statement-breakpoint
ALTER TABLE "product_variants" ADD COLUMN "net_weight_grams" integer;--> statement-breakpoint
ALTER TABLE "product_variants" ADD COLUMN "gross_weight_grams" integer;--> statement-breakpoint
ALTER TABLE "product_variants" ADD COLUMN "length_cm" integer;--> statement-breakpoint
ALTER TABLE "product_variants" ADD COLUMN "width_cm" integer;--> statement-breakpoint
ALTER TABLE "product_variants" ADD COLUMN "height_cm" integer;--> statement-breakpoint
ALTER TABLE "product_variants" ADD COLUMN "shelf_life_days" integer;--> statement-breakpoint
ALTER TABLE "product_variants" ADD COLUMN "packaging_spec" text;--> statement-breakpoint
ALTER TABLE "product_variants" ADD CONSTRAINT "ck_product_variants_net_weight_grams" CHECK ("product_variants"."net_weight_grams" IS NULL OR "product_variants"."net_weight_grams" > 0);--> statement-breakpoint
ALTER TABLE "product_variants" ADD CONSTRAINT "ck_product_variants_gross_weight_grams" CHECK ("product_variants"."gross_weight_grams" IS NULL OR "product_variants"."gross_weight_grams" > 0);--> statement-breakpoint
ALTER TABLE "product_variants" ADD CONSTRAINT "ck_product_variants_weight_order" CHECK ("product_variants"."net_weight_grams" IS NULL
          OR "product_variants"."gross_weight_grams" IS NULL
          OR "product_variants"."gross_weight_grams" >= "product_variants"."net_weight_grams");--> statement-breakpoint
ALTER TABLE "product_variants" ADD CONSTRAINT "ck_product_variants_length_cm" CHECK ("product_variants"."length_cm" IS NULL OR "product_variants"."length_cm" > 0);--> statement-breakpoint
ALTER TABLE "product_variants" ADD CONSTRAINT "ck_product_variants_width_cm" CHECK ("product_variants"."width_cm" IS NULL OR "product_variants"."width_cm" > 0);--> statement-breakpoint
ALTER TABLE "product_variants" ADD CONSTRAINT "ck_product_variants_height_cm" CHECK ("product_variants"."height_cm" IS NULL OR "product_variants"."height_cm" > 0);--> statement-breakpoint
ALTER TABLE "product_variants" ADD CONSTRAINT "ck_product_variants_shelf_life_days" CHECK ("product_variants"."shelf_life_days" IS NULL OR "product_variants"."shelf_life_days" > 0);--> statement-breakpoint
ALTER TABLE "product_variants" ADD CONSTRAINT "ck_product_variants_packaging_spec" CHECK ("product_variants"."packaging_spec" IS NULL OR length(btrim("product_variants"."packaging_spec")) > 0);--> statement-breakpoint
ALTER TABLE "products" ADD CONSTRAINT "ck_products_status" CHECK ("products"."status" IN ('DRAFT', 'PENDING_REVIEW', 'PUBLISHED', 'ARCHIVED'));--> statement-breakpoint

-- ---------------------------------------------------------------------------
-- Hand-written below this line: vendor-scoped RLS for the four product tables,
-- and the trigger that keeps a vendor out of the publication columns.
-- DR-0012. Pattern follows 0017_vendor_scoped_rls.sql.
--
-- Before this migration the four policies had an `admin` branch (0004) and a
-- `public` branch bolted onto USING only (0006). A transaction opened by
-- TransactionManager.runInVendorContext therefore matched no branch at all:
-- every SELECT returned zero rows and every write was refused. That is why
-- runInVendorContext had no call site in apps/api/src.
--
-- The `vendor` branch of USING deliberately does NOT filter on status: a
-- vendor has to be able to read its own DRAFT. Keeping it out of the
-- publication columns is the trigger's job, not the policy's, because a
-- WITH CHECK only ever sees the row AFTER the update and so cannot tell
-- "status unchanged" from "status just changed".
-- ---------------------------------------------------------------------------

ALTER POLICY products_access_policy ON public.products
USING (CASE WHEN current_user = 'boilerplate_owner' THEN true ELSE
  current_setting('app.access_mode', true) = 'admin' OR
  (current_setting('app.access_mode', true) = 'vendor'
   AND vendor_id = NULLIF(current_setting('app.vendor_id', true), '')::uuid) OR
  (current_setting('app.access_mode', true) = 'public' AND public.catalog_product_is_public(id)) END)
WITH CHECK (CASE WHEN current_user = 'boilerplate_owner' THEN true ELSE
  current_setting('app.access_mode', true) = 'admin' OR
  (current_setting('app.access_mode', true) = 'vendor'
   AND vendor_id = NULLIF(current_setting('app.vendor_id', true), '')::uuid) END);
--> statement-breakpoint

ALTER POLICY product_variants_access_policy ON public.product_variants
USING (CASE WHEN current_user = 'boilerplate_owner' THEN true ELSE
  current_setting('app.access_mode', true) = 'admin' OR
  (current_setting('app.access_mode', true) = 'vendor'
   AND vendor_id = NULLIF(current_setting('app.vendor_id', true), '')::uuid) OR
  (current_setting('app.access_mode', true) = 'public' AND is_active AND deleted_at IS NULL
   AND price_minor > 0 AND public.catalog_product_is_public(product_id)) END)
WITH CHECK (CASE WHEN current_user = 'boilerplate_owner' THEN true ELSE
  current_setting('app.access_mode', true) = 'admin' OR
  (current_setting('app.access_mode', true) = 'vendor'
   AND vendor_id = NULLIF(current_setting('app.vendor_id', true), '')::uuid) END);
--> statement-breakpoint

-- product_images carries no vendor_id of its own, so ownership is derived from
-- the parent product, the way vendor_collection_products derives it in 0017.
ALTER POLICY product_images_access_policy ON public.product_images
USING (CASE WHEN current_user = 'boilerplate_owner' THEN true ELSE
  current_setting('app.access_mode', true) = 'admin' OR
  (current_setting('app.access_mode', true) = 'vendor' AND EXISTS (
    SELECT 1 FROM public.products p
    WHERE p.id = product_images.product_id
      AND p.vendor_id = NULLIF(current_setting('app.vendor_id', true), '')::uuid)) OR
  (current_setting('app.access_mode', true) = 'public' AND deleted_at IS NULL
   AND public.catalog_product_is_public(product_id)
   AND EXISTS (SELECT 1 FROM public.media_assets m WHERE m.id = asset_id)) END)
WITH CHECK (CASE WHEN current_user = 'boilerplate_owner' THEN true ELSE
  current_setting('app.access_mode', true) = 'admin' OR
  (current_setting('app.access_mode', true) = 'vendor' AND EXISTS (
    SELECT 1 FROM public.products p
    WHERE p.id = product_images.product_id
      AND p.vendor_id = NULLIF(current_setting('app.vendor_id', true), '')::uuid)) END);
--> statement-breakpoint

ALTER POLICY product_certifications_access_policy ON public.product_certifications
USING (CASE WHEN current_user = 'boilerplate_owner' THEN true ELSE
  current_setting('app.access_mode', true) = 'admin' OR
  (current_setting('app.access_mode', true) = 'vendor'
   AND vendor_id = NULLIF(current_setting('app.vendor_id', true), '')::uuid) OR
  (current_setting('app.access_mode', true) = 'public' AND is_current AND status = 'VERIFIED'
   AND deleted_at IS NULL AND issued_at <= statement_timestamp() AND expires_at > statement_timestamp()
   AND public.catalog_product_is_public(product_id)) END)
WITH CHECK (CASE WHEN current_user = 'boilerplate_owner' THEN true ELSE
  current_setting('app.access_mode', true) = 'admin' OR
  (current_setting('app.access_mode', true) = 'vendor'
   AND vendor_id = NULLIF(current_setting('app.vendor_id', true), '')::uuid) END);
--> statement-breakpoint

-- The one transition a vendor owns is DRAFT -> PENDING_REVIEW ("Gửi duyệt").
-- Everything else about publication belongs to the platform: Functional Spec
-- 2.1 requires content review before a product is publicly visible, and
-- ProductPublicationService is the only code that may set PUBLISHED, because
-- it is the only place the seven publication conditions are checked.
--
-- This lives in the database rather than in the service because a second write
-- path written later will not know the rule exists. Every UPDATE goes through
-- the trigger; not every UPDATE goes through one service method.
CREATE FUNCTION public.products_vendor_status_guard()
RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  -- Only the runtime role is held to this rule, the same role the four
  -- policies name in their TO clause. Migrations, seeds and test fixtures
  -- connect as the owner or the superuser, and a privileged session may still
  -- be carrying app.access_mode from an earlier statement on a pooled
  -- connection — guarding on the setting alone would block a data fix.
  IF current_user <> 'boilerplate_app'
     OR current_setting('app.access_mode', true) <> 'vendor' THEN
    RETURN NEW;
  END IF;

  IF NEW.status IS DISTINCT FROM OLD.status
     AND NOT (OLD.status = 'DRAFT' AND NEW.status = 'PENDING_REVIEW') THEN
    RAISE EXCEPTION 'a vendor may only move a product from DRAFT to PENDING_REVIEW (got % -> %)',
      OLD.status, NEW.status
      USING ERRCODE = 'insufficient_privilege';
  END IF;

  IF NEW.published_at IS DISTINCT FROM OLD.published_at THEN
    RAISE EXCEPTION 'a vendor may not change products.published_at'
      USING ERRCODE = 'insufficient_privilege';
  END IF;

  IF NEW.is_featured IS DISTINCT FROM OLD.is_featured
     OR NEW.featured_sort_order IS DISTINCT FROM OLD.featured_sort_order THEN
    RAISE EXCEPTION 'a vendor may not feature its own product'
      USING ERRCODE = 'insufficient_privilege';
  END IF;

  RETURN NEW;
END;
$$;
--> statement-breakpoint

REVOKE ALL ON FUNCTION public.products_vendor_status_guard() FROM PUBLIC;
--> statement-breakpoint

CREATE TRIGGER trg_products_vendor_status_guard
BEFORE UPDATE ON public.products
FOR EACH ROW
EXECUTE FUNCTION public.products_vendor_status_guard();
