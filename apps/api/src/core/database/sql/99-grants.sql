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
  public.wards,
  public.banks,
  public.products,
  public.product_variants,
  public.product_images,
  public.product_certifications,
  public.flash_sales,
  public.flash_sale_products,
  public.banners,
  public.stories
FROM boilerplate_app;

-- Behaviour events are append-only for runtime roles. Retention goes through
-- public.purge_browsing_data (admin-mode only), never ad-hoc DELETE.
REVOKE UPDATE, DELETE
ON TABLE public.product_interactions
FROM boilerplate_app;

-- Sessions may be revoked (UPDATE, admin-only by policy) but are only deleted
-- by the purge function.
REVOKE DELETE
ON TABLE public.browsing_sessions
FROM boilerplate_app;
