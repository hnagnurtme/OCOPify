-- Q33 (plan/09 §7.1): "who cancelled this sub-order" as data, so the
-- cancellation rate counts only what the vendor (or the SLA the vendor missed)
-- caused. Counting `order_state_history.actor_type = 'VENDOR'` would also
-- punish a shop for agreeing to a buyer's own cancellation request.
--
--   BUYER           the buyer cancelled, including a cancellation the vendor
--                   approved on the buyer's request
--   VENDOR          the vendor refused or cancelled the order
--   SYSTEM_SLA      auto-cancelled for missing the 24h confirmation SLA
--                   (US-5.2; not implemented yet, the value is reserved)
--   SYSTEM_PAYMENT  auto-cancelled because the payment window expired
--   ADMIN           a platform admin cancelled it
--
-- NULL means "not cancelled" or "cancelled before this column existed with no
-- history to read it from", and also a shipment returned by the carrier, which
-- is nobody's cancellation decision. The rate never counts NULL.
--
-- Backfill reads the newest `-> CANCELLED` row of `order_state_history`,
-- preferring the sub-order's own row over the master order's. The vendor's
-- approval of a buyer request is told apart by the exact reason string
-- `mock-carrier.service.ts` has always written for it.
--
-- Down (by hand): ALTER TABLE sub_orders DROP CONSTRAINT ck_sub_orders_cancel_initiator;
--                 ALTER TABLE sub_orders DROP COLUMN cancel_initiator;

ALTER TABLE "sub_orders" ADD COLUMN IF NOT EXISTS "cancel_initiator" text;--> statement-breakpoint

ALTER TABLE "sub_orders" DROP CONSTRAINT IF EXISTS "ck_sub_orders_cancel_initiator";--> statement-breakpoint
ALTER TABLE "sub_orders" ADD CONSTRAINT "ck_sub_orders_cancel_initiator" CHECK ("cancel_initiator" IS NULL OR "cancel_initiator" IN ('BUYER', 'VENDOR', 'SYSTEM_SLA', 'SYSTEM_PAYMENT', 'ADMIN'));--> statement-breakpoint

UPDATE "sub_orders" AS so
SET "cancel_initiator" = derived.initiator
FROM (
  SELECT
    s.id AS sub_order_id,
    (
      SELECT CASE
        WHEN h.actor_type = 'BUYER' THEN 'BUYER'
        WHEN h.actor_type = 'ADMIN' THEN 'ADMIN'
        WHEN h.actor_type IN ('SYSTEM_CRON', 'SYSTEM_WEBHOOK') THEN 'SYSTEM_PAYMENT'
        WHEN h.actor_type = 'VENDOR'
          AND h.reason = 'Người bán đã đồng ý yêu cầu hủy đơn hàng' THEN 'BUYER'
        WHEN h.actor_type = 'VENDOR' THEN 'VENDOR'
      END
      FROM "order_state_history" h
      WHERE h.to_status = 'CANCELLED'
        AND (
          h.sub_order_id = s.id
          OR (h.sub_order_id IS NULL AND h.entity_type = 'MASTER_ORDER' AND h.order_id = s.order_id)
        )
      ORDER BY (h.sub_order_id IS NOT NULL) DESC, h.created_at DESC
      LIMIT 1
    ) AS initiator
  FROM "sub_orders" s
  WHERE s.status = 'CANCELLED'
) AS derived
WHERE so.id = derived.sub_order_id
  AND derived.initiator IS NOT NULL;
