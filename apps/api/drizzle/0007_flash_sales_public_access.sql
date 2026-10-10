-- Custom SQL migration file, put your code below! --
-- Cấp quyền cho boilerplate_owner đọc bảng để các hàm SECURITY DEFINER kiểm tra an toàn
ALTER POLICY flash_sales_access_policy ON public.flash_sales
TO boilerplate_app, boilerplate_owner;
--> statement-breakpoint

ALTER POLICY flash_sale_products_access_policy ON public.flash_sale_products
TO boilerplate_app, boilerplate_owner;
--> statement-breakpoint

-- Mở quyền truy cập công khai cho chiến dịch Flash Sale đang diễn ra
ALTER POLICY flash_sales_access_policy ON public.flash_sales
USING (CASE WHEN current_user = 'boilerplate_owner' THEN true ELSE
  current_setting('app.access_mode', true) = 'admin' OR
  (current_setting('app.access_mode', true) = 'public'
   AND status = 'PUBLISHED'
   AND deleted_at IS NULL
   AND starts_at <= statement_timestamp()
   AND ends_at > statement_timestamp()) END);
--> statement-breakpoint

-- Hàm kiểm tra một entry Flash Sale có đủ điều kiện hiển thị công khai không
CREATE FUNCTION public.flash_sale_product_is_public(entry_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = pg_catalog, public AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.flash_sale_products fsp
    JOIN public.flash_sales fs ON fs.id = fsp.flash_sale_id
    JOIN public.product_variants pv ON pv.id = fsp.variant_id
    WHERE fsp.id = entry_id
      AND fsp.deleted_at IS NULL
      AND fsp.price_minor > 0
      AND fs.status = 'PUBLISHED'
      AND fs.deleted_at IS NULL
      AND fs.starts_at <= statement_timestamp()
      AND fs.ends_at > statement_timestamp()
      AND pv.is_active
      AND pv.deleted_at IS NULL
      AND pv.price_minor > fsp.price_minor
      AND public.catalog_product_is_public(pv.product_id)
  );
$$;
--> statement-breakpoint

REVOKE ALL ON FUNCTION public.flash_sale_product_is_public(uuid) FROM PUBLIC;
--> statement-breakpoint

GRANT EXECUTE ON FUNCTION public.flash_sale_product_is_public(uuid) TO boilerplate_app;
--> statement-breakpoint

-- Mở quyền truy cập công khai cho các entry sản phẩm đạt chuẩn
ALTER POLICY flash_sale_products_access_policy ON public.flash_sale_products
USING (CASE WHEN current_user = 'boilerplate_owner' THEN true ELSE
  current_setting('app.access_mode', true) = 'admin' OR
  (current_setting('app.access_mode', true) = 'public'
   AND public.flash_sale_product_is_public(id)) END);
