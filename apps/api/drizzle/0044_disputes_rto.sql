-- plan/10 step 3f, Q51–Q53, DR-0047. "Giải quyết tranh chấp" (Figma 395:16902)
-- and "Thẩm định chuyển hoàn" (Figma 395:17071).
--
-- 1. disputes — one customer complaint about one sub-order, with a real FK
--    (support_tickets.order_ref is free text; plan/10 §2.3). Composite FKs pin
--    vendor and buyer to the sub-order's own, which needs (id, buyer_id)
--    unique on `sub_orders` (added here; (id, vendor_id) came with 0040).
--    Status: PENDING -> APPROVED_NO_RETURN | APPROVED_WITH_RETURN | REJECTED;
--    APPROVED_WITH_RETURN -> RETRIEVING once the return waybill exists.
--      - A decision stamps decided_at and its actor: a staff member (USER) or
--        the Q51 auto-refund job (SYSTEM_CRON, no user). TODO(Q51): the job and
--        the 150k threshold live in the service; `is_fast_track` and
--        `auto_resolve_at` only record that a case qualified and when.
--      - REJECTED needs a note; an approval needs the approved amount, never
--        above the claim; RETRIEVING needs the return shipment, which must be
--        a shipment of the same vendor.
--      - One open dispute (PENDING, APPROVED_WITH_RETURN, RETRIEVING) per
--        sub-order. (buyer_id, created_at) is indexed for the Q52 rolling
--        12-month quota (TODO(Q52), counted by the service; Q52 says
--        customer_user_id, which is `buyer_id` here as in orders/refunds).
-- 2. dispute_evidence — evidence with a kind (photo of product, packaging,
--    expiry label, unboxing video, chat screenshot, other) and the side that
--    sent it. Either an uploaded media asset or an external URL (the current
--    refund DTO takes URLs), exactly one.
-- 3. rto_assessments — one per failed-delivery shipment: PENDING ->
--    CUSTOMER_FAULT (round-trip fees deducted from the refund) | CARRIER_FAULT
--    (carrier compensation) | CLOSED. Each fault needs its amount.
-- 4. carrier_call_logs — Q53: the courier's calls to the customer, written by
--    the mock carrier (source MOCK_CARRIER) until a real API exists
--    (TODO(Q53)). No phone numbers are stored.
--
-- RLS, one policy each, writes in admin mode only:
--   disputes          admin; vendor and buyer read their own.
--   dispute_evidence  admin; vendor and buyer read the evidence of a dispute
--                     they can read.
--   rto_assessments   admin; vendor reads its own.
--   carrier_call_logs admin only (staff tool).
-- deny_non_admin_delete() (0040) closes the FOR ALL delete path where a
-- non-admin mode can see rows.
--
-- Down (by hand): DROP TABLE carrier_call_logs, rto_assessments,
--   dispute_evidence, disputes; DROP INDEX uq_sub_orders_id_buyer;

CREATE UNIQUE INDEX IF NOT EXISTS "uq_sub_orders_id_buyer" ON "sub_orders" ("id", "buyer_id");--> statement-breakpoint

CREATE TABLE IF NOT EXISTS "disputes" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"dispute_code" text NOT NULL,
	"sub_order_id" uuid NOT NULL,
	"vendor_id" uuid NOT NULL REFERENCES "vendors"("id") ON DELETE RESTRICT,
	"buyer_id" uuid NOT NULL REFERENCES "users"("id") ON DELETE RESTRICT,
	"refund_id" uuid REFERENCES "refunds"("id") ON DELETE RESTRICT,
	"status" text DEFAULT 'PENDING' NOT NULL,
	"reason_code" text NOT NULL,
	"description" text,
	"claimed_amount_minor" bigint NOT NULL,
	"approved_amount_minor" bigint,
	"currency_code" char(3) DEFAULT 'VND' NOT NULL,
	"is_fast_track" boolean DEFAULT false NOT NULL,
	"is_near_expiry_exception" boolean DEFAULT false NOT NULL,
	"auto_resolve_at" timestamp with time zone,
	"return_shipment_id" uuid,
	"decided_at" timestamp with time zone,
	"decided_by_actor" text,
	"decided_by_user_id" uuid REFERENCES "users"("id") ON DELETE RESTRICT,
	"decision_note" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "fk_disputes_sub_order_vendor" FOREIGN KEY ("sub_order_id", "vendor_id")
		REFERENCES "sub_orders" ("id", "vendor_id") ON DELETE RESTRICT,
	CONSTRAINT "fk_disputes_sub_order_buyer" FOREIGN KEY ("sub_order_id", "buyer_id")
		REFERENCES "sub_orders" ("id", "buyer_id") ON DELETE RESTRICT,
	CONSTRAINT "fk_disputes_return_shipment_vendor" FOREIGN KEY ("return_shipment_id", "vendor_id")
		REFERENCES "shipments" ("id", "vendor_id") ON DELETE RESTRICT,
	CONSTRAINT "ck_disputes_code" CHECK (length(btrim("dispute_code")) > 0),
	CONSTRAINT "ck_disputes_status" CHECK ("status" IN ('PENDING', 'APPROVED_NO_RETURN', 'APPROVED_WITH_RETURN', 'RETRIEVING', 'REJECTED')),
	CONSTRAINT "ck_disputes_reason_code" CHECK ("reason_code" IN ('QUALITY_ISSUE', 'DAMAGED', 'WRONG_ITEM', 'MISSING_ITEM', 'NEAR_EXPIRY', 'OTHER')),
	CONSTRAINT "ck_disputes_amounts" CHECK (
		"claimed_amount_minor" > 0
		AND ("approved_amount_minor" IS NULL OR ("approved_amount_minor" >= 0 AND "approved_amount_minor" <= "claimed_amount_minor"))
	),
	CONSTRAINT "ck_disputes_fast_track" CHECK (NOT "is_fast_track" OR "auto_resolve_at" IS NOT NULL),
	CONSTRAINT "ck_disputes_decision" CHECK (
		(("status" = 'PENDING') = ("decided_at" IS NULL))
		AND (("decided_at" IS NULL) = ("decided_by_actor" IS NULL))
		AND ("decided_by_actor" IS NULL OR "decided_by_actor" IN ('USER', 'SYSTEM_CRON'))
		AND (("decided_by_actor" IS NOT DISTINCT FROM 'USER') = ("decided_by_user_id" IS NOT NULL))
	),
	CONSTRAINT "ck_disputes_rejection_note" CHECK (
		"status" <> 'REJECTED' OR length(btrim(coalesce("decision_note", ''))) > 0
	),
	CONSTRAINT "ck_disputes_approved_amount" CHECK (
		"status" NOT IN ('APPROVED_NO_RETURN', 'APPROVED_WITH_RETURN', 'RETRIEVING') OR "approved_amount_minor" IS NOT NULL
	),
	CONSTRAINT "ck_disputes_retrieving_shipment" CHECK ("status" <> 'RETRIEVING' OR "return_shipment_id" IS NOT NULL)
);--> statement-breakpoint

CREATE UNIQUE INDEX IF NOT EXISTS "uq_disputes_code" ON "disputes" ("dispute_code");--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "uq_disputes_refund" ON "disputes" ("refund_id") WHERE "refund_id" IS NOT NULL;--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "uq_disputes_open_sub_order" ON "disputes" ("sub_order_id") WHERE "status" IN ('PENDING', 'APPROVED_WITH_RETURN', 'RETRIEVING');--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_disputes_status_created" ON "disputes" ("status", "created_at");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_disputes_auto_resolve" ON "disputes" ("auto_resolve_at") WHERE "status" = 'PENDING' AND "is_fast_track";--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_disputes_buyer_created" ON "disputes" ("buyer_id", "created_at");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_disputes_vendor" ON "disputes" ("vendor_id", "created_at");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_disputes_return_shipment" ON "disputes" ("return_shipment_id") WHERE "return_shipment_id" IS NOT NULL;--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_disputes_decided_by" ON "disputes" ("decided_by_user_id") WHERE "decided_by_user_id" IS NOT NULL;--> statement-breakpoint

CREATE TABLE IF NOT EXISTS "dispute_evidence" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"dispute_id" uuid NOT NULL REFERENCES "disputes"("id") ON DELETE RESTRICT,
	"kind" text NOT NULL,
	"submitted_by_side" text NOT NULL,
	"submitted_by_user_id" uuid REFERENCES "users"("id") ON DELETE SET NULL,
	"media_asset_id" uuid REFERENCES "media_assets"("id") ON DELETE RESTRICT,
	"external_url" text,
	"caption" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "ck_dispute_evidence_kind" CHECK ("kind" IN ('PRODUCT_PHOTO', 'PACKAGING_PHOTO', 'EXPIRY_LABEL', 'UNBOXING_VIDEO', 'CHAT_SCREENSHOT', 'OTHER')),
	CONSTRAINT "ck_dispute_evidence_side" CHECK ("submitted_by_side" IN ('BUYER', 'VENDOR', 'PLATFORM')),
	CONSTRAINT "ck_dispute_evidence_source" CHECK (("media_asset_id" IS NULL) <> ("external_url" IS NULL)),
	CONSTRAINT "ck_dispute_evidence_url" CHECK ("external_url" IS NULL OR "external_url" ~ '^https://')
);--> statement-breakpoint

CREATE INDEX IF NOT EXISTS "idx_dispute_evidence_dispute" ON "dispute_evidence" ("dispute_id", "created_at");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_dispute_evidence_media_asset" ON "dispute_evidence" ("media_asset_id") WHERE "media_asset_id" IS NOT NULL;--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_dispute_evidence_submitted_by" ON "dispute_evidence" ("submitted_by_user_id") WHERE "submitted_by_user_id" IS NOT NULL;--> statement-breakpoint

CREATE TABLE IF NOT EXISTS "rto_assessments" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"shipment_id" uuid NOT NULL,
	"sub_order_id" uuid NOT NULL,
	"vendor_id" uuid NOT NULL REFERENCES "vendors"("id") ON DELETE RESTRICT,
	"status" text DEFAULT 'PENDING' NOT NULL,
	"delivery_attempts" integer DEFAULT 0 NOT NULL,
	"outbound_fee_minor" bigint DEFAULT 0 NOT NULL,
	"return_fee_minor" bigint DEFAULT 0 NOT NULL,
	"customer_charge_minor" bigint,
	"carrier_compensation_minor" bigint,
	"currency_code" char(3) DEFAULT 'VND' NOT NULL,
	"note" text,
	"assessed_at" timestamp with time zone,
	"assessed_by_user_id" uuid REFERENCES "users"("id") ON DELETE RESTRICT,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "fk_rto_assessments_shipment_vendor" FOREIGN KEY ("shipment_id", "vendor_id")
		REFERENCES "shipments" ("id", "vendor_id") ON DELETE RESTRICT,
	CONSTRAINT "fk_rto_assessments_sub_order_vendor" FOREIGN KEY ("sub_order_id", "vendor_id")
		REFERENCES "sub_orders" ("id", "vendor_id") ON DELETE RESTRICT,
	CONSTRAINT "ck_rto_assessments_status" CHECK ("status" IN ('PENDING', 'CUSTOMER_FAULT', 'CARRIER_FAULT', 'CLOSED')),
	CONSTRAINT "ck_rto_assessments_amounts" CHECK (
		"delivery_attempts" >= 0
		AND "outbound_fee_minor" >= 0
		AND "return_fee_minor" >= 0
		AND coalesce("customer_charge_minor", 0) >= 0
		AND coalesce("carrier_compensation_minor", 0) >= 0
	),
	CONSTRAINT "ck_rto_assessments_assessment" CHECK (
		("assessed_at" IS NULL) = ("assessed_by_user_id" IS NULL)
		AND (("status" = 'PENDING') = ("assessed_at" IS NULL))
	),
	CONSTRAINT "ck_rto_assessments_customer_fault" CHECK ("status" <> 'CUSTOMER_FAULT' OR "customer_charge_minor" IS NOT NULL),
	CONSTRAINT "ck_rto_assessments_carrier_fault" CHECK ("status" <> 'CARRIER_FAULT' OR "carrier_compensation_minor" IS NOT NULL)
);--> statement-breakpoint

CREATE UNIQUE INDEX IF NOT EXISTS "uq_rto_assessments_shipment" ON "rto_assessments" ("shipment_id");--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "uq_rto_assessments_id_shipment" ON "rto_assessments" ("id", "shipment_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_rto_assessments_status_created" ON "rto_assessments" ("status", "created_at");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_rto_assessments_vendor" ON "rto_assessments" ("vendor_id", "status");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_rto_assessments_sub_order" ON "rto_assessments" ("sub_order_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_rto_assessments_assessed_by" ON "rto_assessments" ("assessed_by_user_id") WHERE "assessed_by_user_id" IS NOT NULL;--> statement-breakpoint

CREATE TABLE IF NOT EXISTS "carrier_call_logs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"shipment_id" uuid NOT NULL REFERENCES "shipments"("id") ON DELETE RESTRICT,
	"rto_assessment_id" uuid,
	"carrier_code" text NOT NULL,
	"source" text DEFAULT 'MOCK_CARRIER' NOT NULL,
	"called_at" timestamp with time zone NOT NULL,
	"outcome" text NOT NULL,
	"duration_seconds" integer DEFAULT 0 NOT NULL,
	"note" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "fk_carrier_call_logs_assessment_shipment" FOREIGN KEY ("rto_assessment_id", "shipment_id")
		REFERENCES "rto_assessments" ("id", "shipment_id") ON DELETE RESTRICT,
	CONSTRAINT "ck_carrier_call_logs_source" CHECK ("source" IN ('MOCK_CARRIER', 'CARRIER_API', 'MANUAL')),
	CONSTRAINT "ck_carrier_call_logs_outcome" CHECK ("outcome" IN ('ANSWERED', 'NO_ANSWER', 'CUSTOMER_REFUSED', 'WRONG_ADDRESS', 'RESCHEDULED', 'UNREACHABLE', 'OTHER')),
	CONSTRAINT "ck_carrier_call_logs_duration" CHECK ("duration_seconds" >= 0),
	CONSTRAINT "ck_carrier_call_logs_carrier_code" CHECK (length(btrim("carrier_code")) > 0)
);--> statement-breakpoint

CREATE INDEX IF NOT EXISTS "idx_carrier_call_logs_shipment_called" ON "carrier_call_logs" ("shipment_id", "called_at");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_carrier_call_logs_assessment" ON "carrier_call_logs" ("rto_assessment_id") WHERE "rto_assessment_id" IS NOT NULL;--> statement-breakpoint

CREATE TRIGGER trg_disputes_updated_at
BEFORE UPDATE ON public.disputes
FOR EACH ROW
EXECUTE FUNCTION public.set_homepage_updated_at();--> statement-breakpoint

CREATE TRIGGER trg_rto_assessments_updated_at
BEFORE UPDATE ON public.rto_assessments
FOR EACH ROW
EXECUTE FUNCTION public.set_homepage_updated_at();--> statement-breakpoint

CREATE TRIGGER trg_disputes_deny_non_admin_delete
BEFORE DELETE ON public.disputes
FOR EACH ROW
EXECUTE FUNCTION public.deny_non_admin_delete();--> statement-breakpoint

CREATE TRIGGER trg_dispute_evidence_deny_non_admin_delete
BEFORE DELETE ON public.dispute_evidence
FOR EACH ROW
EXECUTE FUNCTION public.deny_non_admin_delete();--> statement-breakpoint

CREATE TRIGGER trg_rto_assessments_deny_non_admin_delete
BEFORE DELETE ON public.rto_assessments
FOR EACH ROW
EXECUTE FUNCTION public.deny_non_admin_delete();--> statement-breakpoint

-- disputes: admin; vendor and buyer read their own.
ALTER TABLE public.disputes ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE public.disputes FORCE ROW LEVEL SECURITY;--> statement-breakpoint
DROP POLICY IF EXISTS disputes_access_policy ON public.disputes;--> statement-breakpoint
CREATE POLICY disputes_access_policy
ON public.disputes
FOR ALL
TO boilerplate_app, boilerplate_owner
USING (
  CASE WHEN current_user = 'boilerplate_owner' THEN true ELSE
    current_setting('app.access_mode', true) = 'admin'
    OR (
      current_setting('app.access_mode', true) = 'vendor'
      AND vendor_id = NULLIF(current_setting('app.vendor_id', true), '')::uuid
    )
    OR (
      current_setting('app.access_mode', true) = 'customer'
      AND buyer_id = NULLIF(current_setting('app.user_id', true), '')::uuid
    )
  END
)
WITH CHECK (
  CASE WHEN current_user = 'boilerplate_owner' THEN true ELSE
    current_setting('app.access_mode', true) = 'admin'
  END
);--> statement-breakpoint

-- dispute_evidence: admin; vendor and buyer read the evidence of their own disputes.
ALTER TABLE public.dispute_evidence ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE public.dispute_evidence FORCE ROW LEVEL SECURITY;--> statement-breakpoint
DROP POLICY IF EXISTS dispute_evidence_access_policy ON public.dispute_evidence;--> statement-breakpoint
CREATE POLICY dispute_evidence_access_policy
ON public.dispute_evidence
FOR ALL
TO boilerplate_app, boilerplate_owner
USING (
  CASE WHEN current_user = 'boilerplate_owner' THEN true ELSE
    current_setting('app.access_mode', true) = 'admin'
    OR (
      current_setting('app.access_mode', true) = 'vendor'
      AND EXISTS (
        SELECT 1 FROM public.disputes d
        WHERE d.id = public.dispute_evidence.dispute_id
          AND d.vendor_id = NULLIF(current_setting('app.vendor_id', true), '')::uuid
      )
    )
    OR (
      current_setting('app.access_mode', true) = 'customer'
      AND EXISTS (
        SELECT 1 FROM public.disputes d
        WHERE d.id = public.dispute_evidence.dispute_id
          AND d.buyer_id = NULLIF(current_setting('app.user_id', true), '')::uuid
      )
    )
  END
)
WITH CHECK (
  CASE WHEN current_user = 'boilerplate_owner' THEN true ELSE
    current_setting('app.access_mode', true) = 'admin'
  END
);--> statement-breakpoint

-- rto_assessments: admin; vendor reads its own.
ALTER TABLE public.rto_assessments ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE public.rto_assessments FORCE ROW LEVEL SECURITY;--> statement-breakpoint
DROP POLICY IF EXISTS rto_assessments_access_policy ON public.rto_assessments;--> statement-breakpoint
CREATE POLICY rto_assessments_access_policy
ON public.rto_assessments
FOR ALL
TO boilerplate_app, boilerplate_owner
USING (
  CASE WHEN current_user = 'boilerplate_owner' THEN true ELSE
    current_setting('app.access_mode', true) = 'admin'
    OR (
      current_setting('app.access_mode', true) = 'vendor'
      AND vendor_id = NULLIF(current_setting('app.vendor_id', true), '')::uuid
    )
  END
)
WITH CHECK (
  CASE WHEN current_user = 'boilerplate_owner' THEN true ELSE
    current_setting('app.access_mode', true) = 'admin'
  END
);--> statement-breakpoint

-- carrier_call_logs: platform staff only.
ALTER TABLE public.carrier_call_logs ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE public.carrier_call_logs FORCE ROW LEVEL SECURITY;--> statement-breakpoint
DROP POLICY IF EXISTS carrier_call_logs_access_policy ON public.carrier_call_logs;--> statement-breakpoint
CREATE POLICY carrier_call_logs_access_policy
ON public.carrier_call_logs
FOR ALL
TO boilerplate_app, boilerplate_owner
USING (
  CASE WHEN current_user = 'boilerplate_owner' THEN true ELSE
    current_setting('app.access_mode', true) = 'admin'
  END
)
WITH CHECK (
  CASE WHEN current_user = 'boilerplate_owner' THEN true ELSE
    current_setting('app.access_mode', true) = 'admin'
  END
);--> statement-breakpoint

GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.disputes, public.dispute_evidence, public.rto_assessments, public.carrier_call_logs TO boilerplate_app;--> statement-breakpoint
GRANT SELECT ON TABLE public.disputes, public.dispute_evidence, public.rto_assessments, public.carrier_call_logs TO boilerplate_readonly;
