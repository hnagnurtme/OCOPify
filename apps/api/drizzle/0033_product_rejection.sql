-- Q37 (plan/09 §7.1): rejecting a product is PENDING_REVIEW -> DRAFT with the
-- reason kept. This reverses the note in DR-0018, which mapped "Khoá / Từ chối"
-- to a plain DRAFT with no reason. The six reasons are the checkboxes of the
-- Figma modal "Từ chối sản phẩm" (DR-0042 §2); the platform admin ticks one or
-- more and may add a free note.
--
--   PERISHABLE_NOT_MVP      fresh or cold-chain food, outside the MVP
--   PACKAGING_NOT_FIXED     packaging varies, no fixed specification
--   MISSING_DIMENSIONS      packing dimensions (L x W x H) missing
--   CERTIFICATION_INVALID   OCOP certificate expired or not valid
--   IMAGES_UNCLEAR          images unclear or not true to the product
--   DESCRIPTION_VIOLATION   description breaks the content rules
--
-- The four columns are NULL together (never rejected, or the rejection was
-- cleared on resubmission) or set together, with at least one code.
-- `rejected_by_user_id` is ON DELETE SET NULL so removing a user does not
-- block, and does not erase, the rejection itself; it is therefore not part of
-- the all-or-nothing rule.
--
-- `trg_products_vendor_status_guard` is taught that `vendor` mode may never set
-- or change these columns, only clear them, and only in the same statement that
-- resubmits the product (DRAFT -> PENDING_REVIEW) — the mirror of how 0020 lets
-- a vendor clear `published_at` but never set it. Everything else the function
-- did is unchanged from 0020.
--
-- Down (by hand): restore the 0020 body of products_vendor_status_guard();
--   ALTER TABLE products DROP CONSTRAINT ck_products_rejection_codes,
--     DROP CONSTRAINT ck_products_rejection_consistency,
--     DROP COLUMN rejection_reason_codes, DROP COLUMN rejection_note,
--     DROP COLUMN rejected_at, DROP COLUMN rejected_by_user_id;

ALTER TABLE "products" ADD COLUMN IF NOT EXISTS "rejection_reason_codes" text[];--> statement-breakpoint
ALTER TABLE "products" ADD COLUMN IF NOT EXISTS "rejection_note" text;--> statement-breakpoint
ALTER TABLE "products" ADD COLUMN IF NOT EXISTS "rejected_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "products" ADD COLUMN IF NOT EXISTS "rejected_by_user_id" uuid REFERENCES "users"("id") ON DELETE SET NULL;--> statement-breakpoint

ALTER TABLE "products" DROP CONSTRAINT IF EXISTS "ck_products_rejection_codes";--> statement-breakpoint
ALTER TABLE "products" ADD CONSTRAINT "ck_products_rejection_codes" CHECK (
  "rejection_reason_codes" IS NULL
  OR (
    cardinality("rejection_reason_codes") >= 1
    AND "rejection_reason_codes" <@ ARRAY['PERISHABLE_NOT_MVP', 'PACKAGING_NOT_FIXED', 'MISSING_DIMENSIONS', 'CERTIFICATION_INVALID', 'IMAGES_UNCLEAR', 'DESCRIPTION_VIOLATION']::text[]
  )
);--> statement-breakpoint

ALTER TABLE "products" DROP CONSTRAINT IF EXISTS "ck_products_rejection_consistency";--> statement-breakpoint
ALTER TABLE "products" ADD CONSTRAINT "ck_products_rejection_consistency" CHECK (
  ("rejection_reason_codes" IS NULL) = ("rejected_at" IS NULL)
  AND ("rejection_note" IS NULL OR "rejection_reason_codes" IS NOT NULL)
);--> statement-breakpoint

CREATE INDEX IF NOT EXISTS "idx_products_rejected_by_user_id" ON "products" ("rejected_by_user_id") WHERE "rejected_by_user_id" IS NOT NULL;--> statement-breakpoint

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

  -- The rejection belongs to the platform. A vendor never writes it, and may
  -- only wipe it as part of resubmitting the product for review.
  IF (NEW.rejection_reason_codes IS DISTINCT FROM OLD.rejection_reason_codes
      OR NEW.rejection_note IS DISTINCT FROM OLD.rejection_note
      OR NEW.rejected_at IS DISTINCT FROM OLD.rejected_at
      OR NEW.rejected_by_user_id IS DISTINCT FROM OLD.rejected_by_user_id)
     AND (NEW.rejection_reason_codes IS NOT NULL
          OR NEW.rejection_note IS NOT NULL
          OR NEW.rejected_at IS NOT NULL
          OR NEW.rejected_by_user_id IS NOT NULL
          OR NOT (OLD.status = 'DRAFT' AND NEW.status = 'PENDING_REVIEW')) THEN
    RAISE EXCEPTION
      'a vendor may not write the rejection of a product, only clear it when resubmitting for review'
      USING ERRCODE = 'insufficient_privilege';
  END IF;

  RETURN NEW;
END;
$$;
