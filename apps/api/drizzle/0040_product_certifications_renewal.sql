-- plan/10 step 3b, Q49, DR-0047. OCOP renewal is reviewed on
-- `product_certifications` (the star rating belongs to a product, Figma
-- 504:50694); the vendor-level renewal flow of `vendor_certifications` stays as
-- it is.
--
--   renews_certification_id  the certificate this row renews. Same product
--                            only: a composite FK onto (id, product_id), which
--                            needs the unique index added below. At most one
--                            renewal open (PENDING or NEED_INFO) per old
--                            certificate.
--   status NEED_INFO         the reviewer sent the file back ("Yêu cầu bổ
--                            sung"). Not a verification, so verified_by/_at
--                            stay NULL as for PENDING; the vendor resubmits by
--                            moving it back to PENDING.
--   review_note              the reviewer's reason; required on NEED_INFO.
--
-- The vendor already writes this table in vendor mode (0019 policy); no policy
-- change: the new columns ride on the existing row-level rule.
--
-- Down (by hand): ALTER TABLE product_certifications
--   DROP CONSTRAINT fk_product_certifications_renews,
--   DROP CONSTRAINT ck_product_certifications_need_info_note,
--   DROP CONSTRAINT ck_product_certifications_renews_self,
--   DROP COLUMN renews_certification_id, DROP COLUMN review_note;
--   DROP INDEX uq_product_certifications_id_product,
--     uq_product_certifications_open_renewal;
--   then restore the 0004 bodies of ck_product_certifications_status and
--   ck_product_certifications_verification (no NEED_INFO rows may remain).

ALTER TABLE "product_certifications" ADD COLUMN IF NOT EXISTS "renews_certification_id" uuid;--> statement-breakpoint
ALTER TABLE "product_certifications" ADD COLUMN IF NOT EXISTS "review_note" text;--> statement-breakpoint

CREATE UNIQUE INDEX IF NOT EXISTS "uq_product_certifications_id_product" ON "product_certifications" ("id", "product_id");--> statement-breakpoint

ALTER TABLE "product_certifications" ADD CONSTRAINT "fk_product_certifications_renews"
  FOREIGN KEY ("renews_certification_id", "product_id")
  REFERENCES "product_certifications" ("id", "product_id") ON DELETE RESTRICT;--> statement-breakpoint

ALTER TABLE "product_certifications" ADD CONSTRAINT "ck_product_certifications_renews_self" CHECK (
  "renews_certification_id" IS NULL OR "renews_certification_id" <> "id"
);--> statement-breakpoint

ALTER TABLE "product_certifications" DROP CONSTRAINT IF EXISTS "ck_product_certifications_status";--> statement-breakpoint
ALTER TABLE "product_certifications" ADD CONSTRAINT "ck_product_certifications_status" CHECK (
  "status" IN ('PENDING', 'NEED_INFO', 'VERIFIED', 'REVOKED')
);--> statement-breakpoint

ALTER TABLE "product_certifications" DROP CONSTRAINT IF EXISTS "ck_product_certifications_verification";--> statement-breakpoint
ALTER TABLE "product_certifications" ADD CONSTRAINT "ck_product_certifications_verification" CHECK (
  (
    "status" IN ('PENDING', 'NEED_INFO')
    AND "verified_by_user_id" IS NULL
    AND "verified_at" IS NULL
  )
  OR (
    "status" IN ('VERIFIED', 'REVOKED')
    AND "verified_by_user_id" IS NOT NULL
    AND "verified_at" IS NOT NULL
  )
);--> statement-breakpoint

ALTER TABLE "product_certifications" ADD CONSTRAINT "ck_product_certifications_need_info_note" CHECK (
  "status" <> 'NEED_INFO' OR length(btrim(coalesce("review_note", ''))) > 0
);--> statement-breakpoint

CREATE UNIQUE INDEX IF NOT EXISTS "uq_product_certifications_open_renewal" ON "product_certifications" ("renews_certification_id")
  WHERE "renews_certification_id" IS NOT NULL AND "status" IN ('PENDING', 'NEED_INFO') AND "deleted_at" IS NULL;
