-- plan/12 step 0, DR-0055. Three things the new vendor write paths of this
-- batch (own images, own new certification) depend on being closed first.
--
--   1. categories "Chưa phân loại" (`chua-phan-loai`), is_active = false. A
--      product created from an application row sits here until the shop picks
--      a real category. is_active = false is on purpose:
--      catalog_category_is_public() returns false for it, so such a product
--      never reaches the storefront, and the vendor-mode categories policy
--      (0020: is_active = true) hides it from the shop, so the category picker
--      only offers real categories.
--   2. trg_product_certifications_vendor_guard. The 0019 policy only checks
--      vendor_id, so a shop could write status = 'VERIFIED' / is_current = true
--      on its own row. In vendor mode an INSERT must be a plain PENDING row; an
--      UPDATE may only move NEED_INFO -> PENDING with the review note cleared
--      (the DR-0054 resubmission path) and never touches is_current or
--      verified_*. Admin mode and the owner role are not guarded.
--   3. product_images_access_policy WITH CHECK, vendor branch: the asset must
--      belong to the shop (`vendor_id`) and not be soft-deleted. Checked
--      explicitly rather than through media_assets RLS, which lets a shop SEE
--      every PUBLIC + PUBLISHED asset of other shops (0025).
--
-- Down (by hand): DROP TRIGGER trg_product_certifications_vendor_guard ON
--   public.product_certifications; DROP FUNCTION
--   public.product_certifications_vendor_guard(); ALTER POLICY
--   product_images_access_policy ON public.product_images WITH CHECK ... as in
--   0019 (vendor branch without the media_assets EXISTS); DELETE FROM
--   public.categories WHERE slug = 'chua-phan-loai' (only while no product
--   references it).

-- categories_access_policy has no owner branch in its WITH CHECK (0006), so even
-- boilerplate_owner can only write the table in admin mode. Switch to it for
-- this one statement (transaction-local) and clear it straight after.
SELECT set_config('app.access_mode', 'admin', true);
--> statement-breakpoint

INSERT INTO public.categories (name, slug, is_active)
VALUES ('Chưa phân loại', 'chua-phan-loai', false)
ON CONFLICT (slug) DO NOTHING;
--> statement-breakpoint

SELECT set_config('app.access_mode', '', true);
--> statement-breakpoint

CREATE FUNCTION public.product_certifications_vendor_guard()
RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF current_user <> 'boilerplate_app'
     OR current_setting('app.access_mode', true) <> 'vendor' THEN
    RETURN NEW;
  END IF;

  IF TG_OP = 'INSERT' THEN
    IF NEW.status <> 'PENDING'
       OR NEW.is_current
       OR NEW.verified_by_user_id IS NOT NULL
       OR NEW.verified_at IS NOT NULL
       OR NEW.review_note IS NOT NULL THEN
      RAISE EXCEPTION 'a vendor may only declare a certification as a plain PENDING row'
        USING ERRCODE = 'insufficient_privilege';
    END IF;
    RETURN NEW;
  END IF;

  IF NEW.is_current IS DISTINCT FROM OLD.is_current
     OR NEW.verified_by_user_id IS DISTINCT FROM OLD.verified_by_user_id
     OR NEW.verified_at IS DISTINCT FROM OLD.verified_at THEN
    RAISE EXCEPTION 'a vendor may not verify its own certification'
      USING ERRCODE = 'insufficient_privilege';
  END IF;

  IF NEW.status IS DISTINCT FROM OLD.status THEN
    IF NOT (OLD.status = 'NEED_INFO' AND NEW.status = 'PENDING' AND NEW.review_note IS NULL) THEN
      RAISE EXCEPTION 'a vendor may only resubmit a certification from NEED_INFO to PENDING (got % -> %)',
        OLD.status, NEW.status
        USING ERRCODE = 'insufficient_privilege';
    END IF;
  ELSIF NEW.review_note IS DISTINCT FROM OLD.review_note THEN
    RAISE EXCEPTION 'a vendor may not edit the review note'
      USING ERRCODE = 'insufficient_privilege';
  END IF;

  RETURN NEW;
END;
$$;
--> statement-breakpoint

REVOKE ALL ON FUNCTION public.product_certifications_vendor_guard() FROM PUBLIC;
--> statement-breakpoint

CREATE TRIGGER trg_product_certifications_vendor_guard
BEFORE INSERT OR UPDATE ON public.product_certifications
FOR EACH ROW
EXECUTE FUNCTION public.product_certifications_vendor_guard();
--> statement-breakpoint

ALTER POLICY product_images_access_policy ON public.product_images
WITH CHECK (CASE WHEN current_user = 'boilerplate_owner' THEN true ELSE
  current_setting('app.access_mode', true) = 'admin' OR
  (current_setting('app.access_mode', true) = 'vendor'
   AND EXISTS (
     SELECT 1 FROM public.products p
     WHERE p.id = product_images.product_id
       AND p.vendor_id = NULLIF(current_setting('app.vendor_id', true), '')::uuid)
   AND EXISTS (
     SELECT 1 FROM public.media_assets m
     WHERE m.id = product_images.asset_id
       AND m.vendor_id = NULLIF(current_setting('app.vendor_id', true), '')::uuid
       AND m.deleted_at IS NULL)) END);
