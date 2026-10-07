-- Reapply runtime privileges after migrations.
GRANT SELECT, INSERT, UPDATE, DELETE
ON ALL TABLES IN SCHEMA public
TO boilerplate_app;

GRANT SELECT
ON ALL TABLES IN SCHEMA public
TO boilerplate_readonly;

GRANT USAGE, SELECT
ON ALL SEQUENCES IN SCHEMA public
TO boilerplate_app;

-- Runtime resources are archived/deactivated rather than hard-deleted.
REVOKE DELETE
ON TABLE
  public.vendors,
  public.media_assets,
  public.categories,
  public.regions,
  public.provinces,
  public.products,
  public.product_variants,
  public.product_images,
  public.product_certifications,
  public.flash_sales,
  public.flash_sale_products,
  public.banners,
  public.stories
FROM boilerplate_app;
