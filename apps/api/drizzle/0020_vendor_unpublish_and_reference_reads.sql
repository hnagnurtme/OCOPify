-- Two gaps that only showed up once the vendor surface was written against
-- migration 0019. Both are fixes to 0019's own reasoning, not new policy.
--
-- 1. `Tạm ẩn` was impossible. DR-0012 Q9 says a vendor must unpublish a product
--    before editing its name, category or packaging, and plan/02 §5.4 puts the
--    button in the vendor's own panel — but 0019's guard refused every status
--    change except DRAFT -> PENDING_REVIEW and refused every write to
--    published_at, so the endpoint could only ever return 403. The guard now
--    names both transitions a vendor owns, and allows published_at to be
--    cleared, never set.
--
-- 2. `categories`, `provinces` and `regions` had no `vendor` branch at all, so
--    `validateReferences` reported every category as missing when a vendor
--    created a product, and a product detail rendered its category as 'N/A'.
--    These three tables are the administrative map: a vendor reads the same
--    active rows a shopper reads, and writes none of them.

CREATE OR REPLACE FUNCTION public.products_vendor_status_guard()
RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF current_user <> 'boilerplate_app'
     OR current_setting('app.access_mode', true) <> 'vendor' THEN
    RETURN NEW;
  END IF;

  -- The two transitions a vendor owns: submit for review, and withdraw from
  -- sale. PUBLISHED is the platform's to grant (Functional Spec 2.1) and
  -- ARCHIVED is a soft delete the platform performs, so neither is reachable
  -- from here.
  IF NEW.status IS DISTINCT FROM OLD.status
     AND NOT (OLD.status = 'DRAFT' AND NEW.status = 'PENDING_REVIEW')
     AND NOT (OLD.status = 'PUBLISHED' AND NEW.status = 'DRAFT') THEN
    RAISE EXCEPTION
      'a vendor may only move a product DRAFT -> PENDING_REVIEW or PUBLISHED -> DRAFT (got % -> %)',
      OLD.status, NEW.status
      USING ERRCODE = 'insufficient_privilege';
  END IF;

  -- Clearing it is withdrawing from sale; setting it is claiming a publication
  -- date, which only the platform's publication service may do.
  IF NEW.published_at IS DISTINCT FROM OLD.published_at
     AND NEW.published_at IS NOT NULL THEN
    RAISE EXCEPTION 'a vendor may only clear products.published_at'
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

-- Read-only for vendor mode on the three reference tables. WITH CHECK is left
-- untouched, so `admin` remains the only mode that writes them.
ALTER POLICY regions_access_policy ON public.regions
USING (CASE WHEN current_user = 'boilerplate_owner' THEN true ELSE
  current_setting('app.access_mode', true) = 'admin' OR
  (current_setting('app.access_mode', true) IN ('public', 'vendor') AND is_active = true) END);
--> statement-breakpoint

ALTER POLICY provinces_access_policy ON public.provinces
USING (CASE WHEN current_user = 'boilerplate_owner' THEN true ELSE
  current_setting('app.access_mode', true) = 'admin' OR
  (current_setting('app.access_mode', true) IN ('public', 'vendor')
   AND is_active = true
   AND EXISTS (SELECT 1 FROM public.regions r
               WHERE r.id = provinces.region_id AND r.is_active = true)) END);
--> statement-breakpoint

-- Categories keep the public branch exactly as 0006 left it — the helper also
-- checks the parent chain — and gain a vendor branch beside it.
ALTER POLICY categories_access_policy ON public.categories
USING (CASE WHEN current_user = 'boilerplate_owner' THEN true ELSE
  current_setting('app.access_mode', true) = 'admin' OR
  (current_setting('app.access_mode', true) = 'public' AND public.catalog_category_is_public(id)) OR
  (current_setting('app.access_mode', true) = 'vendor'
   AND is_active = true AND deleted_at IS NULL) END);
