-- The migration owner is trusted, never a runtime login/member. Give it a read
-- branch so SECURITY DEFINER boolean predicates can inspect FORCE-RLS tables
-- without policies recursively querying each other. Runtime WITH CHECK remains unchanged.
DO $$
DECLARE entry record;
BEGIN
  FOR entry IN
    SELECT tablename, policyname, qual FROM pg_policies
    WHERE schemaname = 'public' AND tablename IN (
      'vendors', 'categories', 'provinces', 'regions', 'media_assets',
      'products', 'product_variants', 'product_images', 'product_certifications'
    )
  LOOP
    EXECUTE format('ALTER POLICY %I ON public.%I TO boilerplate_app, boilerplate_owner USING (CASE WHEN current_user = ''boilerplate_owner'' THEN true ELSE (%s) END)',
      entry.policyname, entry.tablename, entry.qual);
  END LOOP;
END $$;
--> statement-breakpoint
CREATE FUNCTION public.catalog_category_is_public(category_id uuid)
RETURNS boolean LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path = pg_catalog, public AS $$
DECLARE cursor_id uuid := category_id; parent_id uuid; valid boolean; visited uuid[] := '{}';
BEGIN
  WHILE cursor_id IS NOT NULL LOOP
    IF cursor_id = ANY(visited) THEN RETURN false; END IF;
    visited := array_append(visited, cursor_id);
    SELECT c.parent_id, c.is_active AND c.deleted_at IS NULL INTO parent_id, valid
      FROM public.categories c WHERE c.id = cursor_id;
    IF NOT FOUND OR NOT valid THEN RETURN false; END IF;
    cursor_id := parent_id;
  END LOOP;
  RETURN category_id IS NOT NULL;
END $$;
--> statement-breakpoint
REVOKE ALL ON FUNCTION public.catalog_category_is_public(uuid) FROM PUBLIC;
--> statement-breakpoint
GRANT EXECUTE ON FUNCTION public.catalog_category_is_public(uuid) TO boilerplate_app;
--> statement-breakpoint
CREATE FUNCTION public.catalog_product_is_public(product_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = pg_catalog, public AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.products p
    JOIN public.vendors v ON v.id = p.vendor_id
    JOIN public.provinces province ON province.id = p.origin_province_id AND province.is_active
    JOIN public.regions region ON region.id = province.region_id AND region.is_active
    WHERE p.id = product_id AND p.status = 'PUBLISHED' AND p.deleted_at IS NULL
      AND v.is_active AND v.operational_status = 'READY_FOR_SALE' AND v.deleted_at IS NULL
      AND public.catalog_category_is_public(p.category_id)
      AND EXISTS (SELECT 1 FROM public.product_variants pv WHERE pv.product_id = p.id
        AND pv.is_default AND pv.is_active AND pv.deleted_at IS NULL AND pv.price_minor > 0)
      AND EXISTS (SELECT 1 FROM public.product_certifications pc WHERE pc.product_id = p.id
        AND pc.is_current AND pc.status = 'VERIFIED' AND pc.deleted_at IS NULL
        AND pc.issued_at <= statement_timestamp() AND pc.expires_at > statement_timestamp())
      AND EXISTS (SELECT 1 FROM public.product_images pi JOIN public.media_assets m ON m.id = pi.asset_id
        WHERE pi.product_id = p.id AND pi.deleted_at IS NULL
          AND m.visibility = 'PUBLIC' AND m.status = 'PUBLISHED' AND m.deleted_at IS NULL)
  );
$$;
--> statement-breakpoint
REVOKE ALL ON FUNCTION public.catalog_product_is_public(uuid) FROM PUBLIC;
--> statement-breakpoint
GRANT EXECUTE ON FUNCTION public.catalog_product_is_public(uuid) TO boilerplate_app;
--> statement-breakpoint
ALTER POLICY products_access_policy ON public.products
USING (CASE WHEN current_user = 'boilerplate_owner' THEN true ELSE
  current_setting('app.access_mode', true) = 'admin' OR
  (current_setting('app.access_mode', true) = 'public' AND public.catalog_product_is_public(id)) END);
--> statement-breakpoint
ALTER POLICY product_variants_access_policy ON public.product_variants
USING (CASE WHEN current_user = 'boilerplate_owner' THEN true ELSE
  current_setting('app.access_mode', true) = 'admin' OR
  (current_setting('app.access_mode', true) = 'public' AND is_active AND deleted_at IS NULL
   AND price_minor > 0 AND public.catalog_product_is_public(product_id)) END);
--> statement-breakpoint
ALTER POLICY product_images_access_policy ON public.product_images
USING (CASE WHEN current_user = 'boilerplate_owner' THEN true ELSE
  current_setting('app.access_mode', true) = 'admin' OR
  (current_setting('app.access_mode', true) = 'public' AND deleted_at IS NULL
   AND public.catalog_product_is_public(product_id)
   AND EXISTS (SELECT 1 FROM public.media_assets m WHERE m.id = asset_id)) END);
--> statement-breakpoint
ALTER POLICY product_certifications_access_policy ON public.product_certifications
USING (CASE WHEN current_user = 'boilerplate_owner' THEN true ELSE
  current_setting('app.access_mode', true) = 'admin' OR
  (current_setting('app.access_mode', true) = 'public' AND is_current AND status = 'VERIFIED'
   AND deleted_at IS NULL AND issued_at <= statement_timestamp() AND expires_at > statement_timestamp()
   AND public.catalog_product_is_public(product_id)) END);
--> statement-breakpoint
ALTER POLICY categories_access_policy ON public.categories
USING (CASE WHEN current_user = 'boilerplate_owner' THEN true ELSE
  current_setting('app.access_mode', true) = 'admin' OR
  (current_setting('app.access_mode', true) = 'public' AND public.catalog_category_is_public(id)) END);
