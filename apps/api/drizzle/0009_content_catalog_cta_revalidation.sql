-- Custom SQL migration file: Content (Banners) CATALOG CTA revalidation
CREATE OR REPLACE FUNCTION public.banner_is_public(banner_id uuid)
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
        b.target_type IS NULL OR b.target_value IS NULL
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
        OR (b.target_type = 'CATALOG' AND (
             (b.target_value->>'categorySlug' IS NULL OR EXISTS (
               SELECT 1 FROM public.categories c WHERE c.slug = (b.target_value->>'categorySlug') AND public.catalog_category_is_public(c.id)
             ))
             AND
             (b.target_value->>'regionCode' IS NULL OR EXISTS (
               SELECT 1 FROM public.regions r WHERE r.code = (b.target_value->>'regionCode') AND r.is_active = true
             ))
             AND
             (b.target_value->>'provinceCode' IS NULL OR EXISTS (
               SELECT 1 FROM public.provinces pr WHERE pr.code = (b.target_value->>'provinceCode') AND pr.is_active = true
             ))
             AND
             (b.target_value->>'regionCode' IS NULL OR b.target_value->>'provinceCode' IS NULL OR EXISTS (
               SELECT 1 FROM public.provinces pr
               JOIN public.regions r ON r.id = pr.region_id
               WHERE pr.code = (b.target_value->>'provinceCode')
                 AND r.code = (b.target_value->>'regionCode')
                 AND pr.is_active = true
                 AND r.is_active = true
             ))
           ))
      )
  );
$$;
