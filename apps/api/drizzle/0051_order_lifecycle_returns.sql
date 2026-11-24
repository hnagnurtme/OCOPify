-- 0051_order_lifecycle_returns.sql
-- DR-0057: hàng hoàn (RTO) và hàng thu hồi chỉ chốt tiền khi hàng về tới HTX.
--   * shipments.direction tách vận đơn giao đi (FORWARD) khỏi vận đơn thu hồi (RETURN);
--     vận đơn thu hồi cũ của bàn phân xử có mã "TH-…" (disputes.service.ts returnTrackingCode).
--   * shipments.returned_at / return_received_at / return_condition: mốc hãng trả hàng
--     về HTX và lúc HTX xác nhận đã nhận, kèm tình trạng hàng.
--   * refunds.reason thêm RTO_RETURNED.
--   * rto_assessments.decide_by_at: hạn 3 ngày để kết luận lỗi (A4); assessed_by_actor cho
--     phép hệ thống tự kết luận khi quá hạn (không có assessed_by_user_id).
--   * disputes.retrieval_pick_by_at / vendor_review_by_at / decide_by_at: các hạn B5, B6, B7.

-- shipments, disputes, rto_assessments đều FORCE ROW LEVEL SECURITY và policy chỉ
-- áp cho boilerplate_app, nên role owner chạy migration không thấy dòng nào. Tắt FORCE
-- trong transaction này để backfill, bật lại ở cuối file.
ALTER TABLE "shipments" NO FORCE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "disputes" NO FORCE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "rto_assessments" NO FORCE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "shipments" ADD COLUMN IF NOT EXISTS "direction" text DEFAULT 'FORWARD' NOT NULL;--> statement-breakpoint
ALTER TABLE "shipments" ADD COLUMN IF NOT EXISTS "returned_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "shipments" ADD COLUMN IF NOT EXISTS "return_received_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "shipments" ADD COLUMN IF NOT EXISTS "return_condition" text;--> statement-breakpoint
UPDATE "shipments" s SET "direction" = 'RETURN'
  WHERE s."tracking_code" LIKE 'TH-%'
     OR EXISTS (SELECT 1 FROM "disputes" d WHERE d."return_shipment_id" = s."id");--> statement-breakpoint
ALTER TABLE "shipments" ADD CONSTRAINT "ck_shipments_direction" CHECK ("direction" IN ('FORWARD', 'RETURN'));--> statement-breakpoint
ALTER TABLE "shipments" ADD CONSTRAINT "ck_shipments_return_condition" CHECK ("return_condition" IS NULL OR "return_condition" IN ('RESELLABLE', 'DISCARDED', 'MISMATCH'));--> statement-breakpoint
ALTER TABLE "shipments" ADD CONSTRAINT "ck_shipments_return_received" CHECK (("return_received_at" IS NULL) = ("return_condition" IS NULL));--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "uq_shipments_forward_sub_order" ON "shipments" USING btree ("sub_order_id") WHERE "direction" = 'FORWARD';--> statement-breakpoint

ALTER TABLE "refunds" DROP CONSTRAINT IF EXISTS "ck_refunds_reason";--> statement-breakpoint
ALTER TABLE "refunds" ADD CONSTRAINT "ck_refunds_reason" CHECK ("reason" IN ('USER_CANCEL', 'VENDOR_REJECT', 'SLA_TIMEOUT', 'LATE_IPN_NO_STOCK', 'DISPUTE_WON', 'PERISHABLE_DAMAGED', 'GOODS_RETURNED', 'QUALITY_DISPUTE', 'RTO_RETURNED'));--> statement-breakpoint

ALTER TABLE "rto_assessments" ADD COLUMN IF NOT EXISTS "decide_by_at" timestamp with time zone;--> statement-breakpoint
UPDATE "rto_assessments" SET "decide_by_at" = "created_at" + interval '3 days' WHERE "decide_by_at" IS NULL;--> statement-breakpoint
ALTER TABLE "rto_assessments" ADD COLUMN IF NOT EXISTS "assessed_by_actor" text;--> statement-breakpoint
UPDATE "rto_assessments" SET "assessed_by_actor" = 'USER' WHERE "assessed_at" IS NOT NULL;--> statement-breakpoint
ALTER TABLE "rto_assessments" DROP CONSTRAINT IF EXISTS "ck_rto_assessments_assessment";--> statement-breakpoint
ALTER TABLE "rto_assessments" ADD CONSTRAINT "ck_rto_assessments_assessment" CHECK (
	(("status" = 'PENDING') = ("assessed_at" IS NULL))
	AND (("assessed_at" IS NULL) = ("assessed_by_actor" IS NULL))
	AND ("assessed_by_actor" IS NULL OR "assessed_by_actor" IN ('USER', 'SYSTEM_CRON'))
	AND (("assessed_by_actor" IS NOT DISTINCT FROM 'USER') = ("assessed_by_user_id" IS NOT NULL))
);--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_rto_assessments_decide_by" ON "rto_assessments" USING btree ("decide_by_at") WHERE "status" = 'PENDING';--> statement-breakpoint

ALTER TABLE "disputes" ADD COLUMN IF NOT EXISTS "decide_by_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "disputes" ADD COLUMN IF NOT EXISTS "retrieval_pick_by_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "disputes" ADD COLUMN IF NOT EXISTS "vendor_review_by_at" timestamp with time zone;--> statement-breakpoint
UPDATE "disputes" SET "decide_by_at" = "created_at" + interval '7 days' WHERE "decide_by_at" IS NULL AND "status" = 'PENDING';--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_disputes_decide_by" ON "disputes" USING btree ("decide_by_at") WHERE "status" = 'PENDING';--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_disputes_retrieving_deadlines" ON "disputes" USING btree ("retrieval_pick_by_at", "vendor_review_by_at") WHERE "status" = 'RETRIEVING';--> statement-breakpoint
ALTER TABLE "shipments" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "disputes" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "rto_assessments" FORCE ROW LEVEL SECURITY;
