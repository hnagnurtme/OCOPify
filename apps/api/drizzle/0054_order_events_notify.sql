-- plan/16 phase 1, DR-0069. Every order status write raises a signal on the
-- `order_events` channel; Postgres delivers it on commit and drops it on
-- rollback, so no writer has to remember to publish.
--
-- The function runs under the writer's RLS context. It reads nothing but NEW,
-- so it cannot fail an order write. The payload is ids only; the API resolves
-- whatever a table does not carry (disputes.order_id, shipments.buyer_id).
-- `to_jsonb(NEW)` yields NULL for a column the table does not have.
--
-- Down (by hand): DROP TRIGGER trg_orders_notify_update ON public.orders;
--   DROP TRIGGER trg_sub_orders_notify_insert / _update ON public.sub_orders;
--   the same pair on public.shipments and public.disputes;
--   DROP FUNCTION public.notify_order_event().

CREATE FUNCTION public.notify_order_event()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog
AS $$
DECLARE
  changed jsonb := to_jsonb(NEW);
BEGIN
  PERFORM pg_notify(
    'order_events',
    json_build_object(
      'table', TG_TABLE_NAME,
      'orderId', CASE WHEN TG_TABLE_NAME = 'orders' THEN changed ->> 'id'
                      ELSE changed ->> 'order_id' END,
      'subOrderId', CASE WHEN TG_TABLE_NAME = 'sub_orders' THEN changed ->> 'id'
                         ELSE changed ->> 'sub_order_id' END,
      'buyerId', changed ->> 'buyer_id',
      'vendorId', changed ->> 'vendor_id'
    )::text
  );
  RETURN NULL;
END;
$$;
--> statement-breakpoint

REVOKE ALL ON FUNCTION public.notify_order_event() FROM PUBLIC;
--> statement-breakpoint

CREATE TRIGGER trg_orders_notify_update
AFTER UPDATE ON public.orders
FOR EACH ROW
WHEN (OLD.status IS DISTINCT FROM NEW.status)
EXECUTE FUNCTION public.notify_order_event();
--> statement-breakpoint

CREATE TRIGGER trg_sub_orders_notify_insert
AFTER INSERT ON public.sub_orders
FOR EACH ROW
EXECUTE FUNCTION public.notify_order_event();
--> statement-breakpoint

CREATE TRIGGER trg_sub_orders_notify_update
AFTER UPDATE ON public.sub_orders
FOR EACH ROW
WHEN (OLD.status IS DISTINCT FROM NEW.status
      OR OLD.escrow_status IS DISTINCT FROM NEW.escrow_status)
EXECUTE FUNCTION public.notify_order_event();
--> statement-breakpoint

CREATE TRIGGER trg_shipments_notify_insert
AFTER INSERT ON public.shipments
FOR EACH ROW
EXECUTE FUNCTION public.notify_order_event();
--> statement-breakpoint

CREATE TRIGGER trg_shipments_notify_update
AFTER UPDATE ON public.shipments
FOR EACH ROW
WHEN (OLD.shipping_status IS DISTINCT FROM NEW.shipping_status)
EXECUTE FUNCTION public.notify_order_event();
--> statement-breakpoint

CREATE TRIGGER trg_disputes_notify_insert
AFTER INSERT ON public.disputes
FOR EACH ROW
EXECUTE FUNCTION public.notify_order_event();
--> statement-breakpoint

CREATE TRIGGER trg_disputes_notify_update
AFTER UPDATE ON public.disputes
FOR EACH ROW
WHEN (OLD.status IS DISTINCT FROM NEW.status)
EXECUTE FUNCTION public.notify_order_event();
