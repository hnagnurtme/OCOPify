-- Q38 (plan/09 §7.1): reviews are moderated after the fact. A review is
-- published at once (`APPROVED`) and a platform admin may hide it later
-- (`HIDDEN`), which requires a reason. No pre-moderation, no "PENDING", no
-- user-reported flag.
--
-- The existing values were counted before adding the CHECK: the only writers
-- (`reviews.service.ts`, the master seed through the column default) produce
-- `APPROVED`, and the seeded database held 231 rows, all `APPROVED`. The
-- migration still normalises anything else to `APPROVED` first, so a
-- hand-edited row cannot make the CHECK fail the deploy.
--
-- `product_reviews_vendor_reply_guard` (0025) names every column a vendor may
-- not change. It is rewritten here to name the three new columns too; without
-- that a vendor could rewrite who hid its review and why.
--
-- Down (by hand): restore the 0025 body of product_reviews_vendor_reply_guard();
--   DROP INDEX idx_product_reviews_status_created_at;
--   ALTER TABLE products_reviews DROP CONSTRAINT ck_product_reviews_status,
--     DROP CONSTRAINT ck_product_reviews_hidden_reason,
--     DROP COLUMN moderated_by_user_id, DROP COLUMN moderated_at,
--     DROP COLUMN moderation_reason;

UPDATE "products_reviews" SET "status" = 'APPROVED' WHERE "status" NOT IN ('APPROVED', 'HIDDEN');--> statement-breakpoint

ALTER TABLE "products_reviews" ADD COLUMN IF NOT EXISTS "moderated_by_user_id" uuid REFERENCES "users"("id") ON DELETE SET NULL;--> statement-breakpoint
ALTER TABLE "products_reviews" ADD COLUMN IF NOT EXISTS "moderated_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "products_reviews" ADD COLUMN IF NOT EXISTS "moderation_reason" text;--> statement-breakpoint

ALTER TABLE "products_reviews" DROP CONSTRAINT IF EXISTS "ck_product_reviews_status";--> statement-breakpoint
ALTER TABLE "products_reviews" ADD CONSTRAINT "ck_product_reviews_status" CHECK ("status" IN ('APPROVED', 'HIDDEN'));--> statement-breakpoint

-- Hiding needs a reason and a moment. Un-hiding ("Hiện lại") may leave the last
-- moderation on the row as history, so the rule only binds HIDDEN.
ALTER TABLE "products_reviews" DROP CONSTRAINT IF EXISTS "ck_product_reviews_hidden_reason";--> statement-breakpoint
ALTER TABLE "products_reviews" ADD CONSTRAINT "ck_product_reviews_hidden_reason" CHECK (
  "status" <> 'HIDDEN'
  OR ("moderation_reason" IS NOT NULL AND length(btrim("moderation_reason")) > 0 AND "moderated_at" IS NOT NULL)
);--> statement-breakpoint

-- The admin queue lists the whole table by status, newest first.
CREATE INDEX IF NOT EXISTS "idx_product_reviews_status_created_at" ON "products_reviews" ("status", "created_at");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_product_reviews_moderated_by" ON "products_reviews" ("moderated_by_user_id") WHERE "moderated_by_user_id" IS NOT NULL;--> statement-breakpoint

CREATE OR REPLACE FUNCTION public.product_reviews_vendor_reply_guard()
RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF current_user <> 'boilerplate_app'
     OR current_setting('app.access_mode', true) <> 'vendor' THEN
    RETURN NEW;
  END IF;

  IF NEW.id IS DISTINCT FROM OLD.id
     OR NEW.product_id IS DISTINCT FROM OLD.product_id
     OR NEW.variant_id IS DISTINCT FROM OLD.variant_id
     OR NEW.user_id IS DISTINCT FROM OLD.user_id
     OR NEW.reviewer_name IS DISTINCT FROM OLD.reviewer_name
     OR NEW.reviewer_avatar_url IS DISTINCT FROM OLD.reviewer_avatar_url
     OR NEW.rating IS DISTINCT FROM OLD.rating
     OR NEW.content IS DISTINCT FROM OLD.content
     OR NEW.media IS DISTINCT FROM OLD.media
     OR NEW.is_verified_purchase IS DISTINCT FROM OLD.is_verified_purchase
     OR NEW.helpful_count IS DISTINCT FROM OLD.helpful_count
     OR NEW.status IS DISTINCT FROM OLD.status
     OR NEW.moderated_by_user_id IS DISTINCT FROM OLD.moderated_by_user_id
     OR NEW.moderated_at IS DISTINCT FROM OLD.moderated_at
     OR NEW.moderation_reason IS DISTINCT FROM OLD.moderation_reason
     OR NEW.created_at IS DISTINCT FROM OLD.created_at
     OR NEW.deleted_at IS DISTINCT FROM OLD.deleted_at THEN
    RAISE EXCEPTION 'a vendor may only change vendor_reply and vendor_reply_at on a review'
      USING ERRCODE = 'insufficient_privilege';
  END IF;

  RETURN NEW;
END;
$$;
