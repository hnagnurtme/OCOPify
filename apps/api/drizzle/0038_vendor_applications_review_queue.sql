-- plan/10 step 3a, DR-0047. Columns the compliance desk needs for the reject
-- dropdown (Figma 226:13721) and the SLA backlog (Figma 504:50363).
--
--   rejection_reason_code  the dropdown "Lý do từ chối". Figma shows only the
--                          placeholder, so the six codes are ours
--                          (TODO(plan10-3a-reason-codes)); the free text keeps
--                          going to `rejection_reason`. Only on REJECTED rows.
--   assigned_reviewer_id   column "Chuyên viên". ON DELETE SET NULL: removing a
--                          staff account puts the file back in the pool.
--   severity               column "Mức độ": "Cao", "Nghiêm trọng" in the frame,
--                          plus NORMAL for the rest.
--   review_hold_status     the two sub-states of the "Trạng thái" column that
--                          `status` cannot express: "Tạm giữ", "Chờ đối chiếu".
--                          NULL means plain in-review ("Mới tiếp nhận" /
--                          "Đang thẩm định" are told apart by the reviewer).
--   escalated_at/_to       column "Leo thang" ("Đã gửi TP" / "Chưa gửi"). Q48:
--                          the head of department is a full platform admin
--                          (platform_desk IS NULL); a CHECK cannot read
--                          `users`, so the service enforces that.
--
-- The applicant writes this table in `customer` mode (own row, 0002 policy).
-- None of these columns are theirs, so a guard trigger refuses any change to
-- them outside `admin` mode — the same approach 0033 took for products.
--
-- Down (by hand): DROP TRIGGER trg_vendor_applications_review_guard ON
--   vendor_applications; DROP FUNCTION vendor_applications_review_guard();
--   ALTER TABLE vendor_applications DROP COLUMN rejection_reason_code,
--     DROP COLUMN assigned_reviewer_id, DROP COLUMN severity,
--     DROP COLUMN review_hold_status, DROP COLUMN escalated_at,
--     DROP COLUMN escalated_to;

ALTER TABLE "vendor_applications" ADD COLUMN IF NOT EXISTS "rejection_reason_code" text;--> statement-breakpoint
ALTER TABLE "vendor_applications" ADD COLUMN IF NOT EXISTS "assigned_reviewer_id" uuid REFERENCES "users"("id") ON DELETE SET NULL;--> statement-breakpoint
ALTER TABLE "vendor_applications" ADD COLUMN IF NOT EXISTS "severity" text DEFAULT 'NORMAL' NOT NULL;--> statement-breakpoint
ALTER TABLE "vendor_applications" ADD COLUMN IF NOT EXISTS "review_hold_status" text;--> statement-breakpoint
ALTER TABLE "vendor_applications" ADD COLUMN IF NOT EXISTS "escalated_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "vendor_applications" ADD COLUMN IF NOT EXISTS "escalated_to" uuid REFERENCES "users"("id") ON DELETE RESTRICT;--> statement-breakpoint

ALTER TABLE "vendor_applications" ADD CONSTRAINT "ck_vendor_applications_rejection_reason_code" CHECK (
  "rejection_reason_code" IS NULL
  OR (
    "status" = 'REJECTED'
    AND "rejection_reason_code" IN ('INVALID_DOCUMENTS', 'INFORMATION_MISMATCH', 'INELIGIBLE_PRODUCTS', 'CERTIFICATION_INVALID', 'DUPLICATE_APPLICATION', 'OTHER')
  )
);--> statement-breakpoint
ALTER TABLE "vendor_applications" ADD CONSTRAINT "ck_vendor_applications_severity" CHECK ("severity" IN ('NORMAL', 'HIGH', 'CRITICAL'));--> statement-breakpoint
ALTER TABLE "vendor_applications" ADD CONSTRAINT "ck_vendor_applications_review_hold_status" CHECK (
  "review_hold_status" IS NULL OR "review_hold_status" IN ('ON_HOLD', 'AWAITING_CROSSCHECK')
);--> statement-breakpoint
ALTER TABLE "vendor_applications" ADD CONSTRAINT "ck_vendor_applications_escalation" CHECK (
  ("escalated_at" IS NULL) = ("escalated_to" IS NULL)
);--> statement-breakpoint

CREATE INDEX IF NOT EXISTS "idx_vendor_applications_assigned_reviewer" ON "vendor_applications" ("assigned_reviewer_id") WHERE "assigned_reviewer_id" IS NOT NULL;--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_vendor_applications_escalated_to" ON "vendor_applications" ("escalated_to") WHERE "escalated_to" IS NOT NULL;--> statement-breakpoint

CREATE OR REPLACE FUNCTION public.vendor_applications_review_guard()
RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF current_user <> 'boilerplate_app'
     OR current_setting('app.access_mode', true) = 'admin' THEN
    RETURN NEW;
  END IF;

  IF TG_OP = 'INSERT' THEN
    IF NEW.rejection_reason_code IS NOT NULL
       OR NEW.assigned_reviewer_id IS NOT NULL
       OR NEW.severity IS DISTINCT FROM 'NORMAL'
       OR NEW.review_hold_status IS NOT NULL
       OR NEW.escalated_at IS NOT NULL
       OR NEW.escalated_to IS NOT NULL THEN
      RAISE EXCEPTION 'review columns of vendor_applications are written by the platform only'
        USING ERRCODE = 'insufficient_privilege';
    END IF;
    RETURN NEW;
  END IF;

  IF NEW.rejection_reason_code IS DISTINCT FROM OLD.rejection_reason_code
     OR NEW.assigned_reviewer_id IS DISTINCT FROM OLD.assigned_reviewer_id
     OR NEW.severity IS DISTINCT FROM OLD.severity
     OR NEW.review_hold_status IS DISTINCT FROM OLD.review_hold_status
     OR NEW.escalated_at IS DISTINCT FROM OLD.escalated_at
     OR NEW.escalated_to IS DISTINCT FROM OLD.escalated_to THEN
    RAISE EXCEPTION 'review columns of vendor_applications are written by the platform only'
      USING ERRCODE = 'insufficient_privilege';
  END IF;

  RETURN NEW;
END;
$$;--> statement-breakpoint

DROP TRIGGER IF EXISTS trg_vendor_applications_review_guard ON public.vendor_applications;--> statement-breakpoint
CREATE TRIGGER trg_vendor_applications_review_guard
BEFORE INSERT OR UPDATE ON public.vendor_applications
FOR EACH ROW
EXECUTE FUNCTION public.vendor_applications_review_guard();
