-- Custom SQL migration file: Content (Banners & Stories) public access policies
-- Cấp quyền cho boilerplate_owner đọc bảng để các hàm SECURITY DEFINER kiểm tra an toàn
ALTER POLICY banners_access_policy ON public.banners
TO boilerplate_app, boilerplate_owner;
--> statement-breakpoint

ALTER POLICY stories_access_policy ON public.stories
TO boilerplate_app, boilerplate_owner;
--> statement-breakpoint

-- Hàm kiểm tra câu chuyện OCOP có đủ điều kiện hiển thị công khai không
CREATE FUNCTION public.story_is_public(story_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = pg_catalog, public AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.stories s
    JOIN public.media_assets m ON m.id = s.cover_asset_id
    LEFT JOIN public.vendors v ON v.id = s.vendor_id
    LEFT JOIN public.provinces p ON p.id = s.province_id
    WHERE s.id = story_id
      AND s.status = 'PUBLISHED'
      AND s.deleted_at IS NULL
      AND m.visibility = 'PUBLIC'
      AND m.status = 'PUBLISHED'
      AND m.deleted_at IS NULL
      AND (s.vendor_id IS NULL OR (v.is_active = true AND v.operational_status = 'READY_FOR_SALE' AND v.deleted_at IS NULL))
      AND (s.province_id IS NULL OR (p.is_active = true))
  );
$$;
--> statement-breakpoint

REVOKE ALL ON FUNCTION public.story_is_public(uuid) FROM PUBLIC;
--> statement-breakpoint

GRANT EXECUTE ON FUNCTION public.story_is_public(uuid) TO boilerplate_app;
--> statement-breakpoint

-- Mở quyền truy cập công khai cho câu chuyện OCOP
ALTER POLICY stories_access_policy ON public.stories
USING (CASE WHEN current_user = 'boilerplate_owner' THEN true ELSE
  current_setting('app.access_mode', true) = 'admin' OR
  (current_setting('app.access_mode', true) = 'public' AND public.story_is_public(id)) END);
--> statement-breakpoint

-- Hàm kiểm tra banner có đủ điều kiện hiển thị công khai không
CREATE FUNCTION public.banner_is_public(banner_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = pg_catalog, public AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.banners b
    JOIN public.media_assets dm ON dm.id = b.desktop_asset_id
    LEFT JOIN public.media_assets mm ON mm.id = b.mobile_asset_id
    WHERE b.id = banner_id
      AND b.status = 'PUBLISHED'
      AND b.deleted_at IS NULL
      AND b.starts_at <= statement_timestamp()
      AND (b.ends_at IS NULL OR b.ends_at > statement_timestamp())
      AND dm.visibility = 'PUBLIC' AND dm.status = 'PUBLISHED' AND dm.deleted_at IS NULL
      AND (b.mobile_asset_id IS NULL OR (mm.visibility = 'PUBLIC' AND mm.status = 'PUBLISHED' AND mm.deleted_at IS NULL))
      AND (
        b.target_type IS NULL OR b.target_value IS NULL OR b.target_type = 'CATALOG'
        OR (b.target_type = 'PRODUCT' AND EXISTS (
             SELECT 1 FROM public.products p WHERE p.slug = (b.target_value->>'productSlug') AND public.catalog_product_is_public(p.id)
           ))
        OR (b.target_type = 'VENDOR' AND EXISTS (
             SELECT 1 FROM public.vendors v WHERE v.slug = (b.target_value->>'vendorSlug') AND v.is_active = true AND v.operational_status = 'READY_FOR_SALE' AND v.deleted_at IS NULL
           ))
        OR (b.target_type = 'STORY' AND EXISTS (
             SELECT 1 FROM public.stories s WHERE s.slug = (b.target_value->>'storySlug') AND public.story_is_public(s.id)
           ))
        OR (b.target_type = 'CATEGORY' AND EXISTS (
             SELECT 1 FROM public.categories c WHERE c.slug = (b.target_value->>'categorySlug') AND public.catalog_category_is_public(c.id)
           ))
      )
  );
$$;
--> statement-breakpoint

REVOKE ALL ON FUNCTION public.banner_is_public(uuid) FROM PUBLIC;
--> statement-breakpoint

GRANT EXECUTE ON FUNCTION public.banner_is_public(uuid) TO boilerplate_app;
--> statement-breakpoint

-- Mở quyền truy cập công khai cho banner
ALTER POLICY banners_access_policy ON public.banners
USING (CASE WHEN current_user = 'boilerplate_owner' THEN true ELSE
  current_setting('app.access_mode', true) = 'admin' OR
  (current_setting('app.access_mode', true) = 'public' AND public.banner_is_public(id)) END);
