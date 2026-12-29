-- Units sold on the storefront card (plan/17 step 1, DR-0070). `order_items` is
-- closed to public mode and must stay closed: a row carries the buyer. The
-- function runs as the owner and gives back one total, nothing else.
--
-- Counts sub-orders that reached the buyer and were not refunded.
--
-- Down (by hand): DROP FUNCTION public.catalog_product_sold_count(uuid);
--   DROP INDEX public.idx_order_items_product_id;
CREATE INDEX "idx_order_items_product_id" ON "order_items" USING btree ("product_id");
--> statement-breakpoint

CREATE FUNCTION public.catalog_product_sold_count(target_product_id uuid)
RETURNS integer LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = pg_catalog, public AS $$
  SELECT COALESCE(SUM(oi.quantity), 0)::integer
  FROM public.order_items oi
  JOIN public.sub_orders so ON so.id = oi.sub_order_id
  WHERE oi.product_id = target_product_id
    AND so.status IN ('DELIVERED', 'COMPLETED')
    AND so.escrow_status <> 'REFUNDED'
$$;
--> statement-breakpoint
REVOKE ALL ON FUNCTION public.catalog_product_sold_count(uuid) FROM PUBLIC;
--> statement-breakpoint
GRANT EXECUTE ON FUNCTION public.catalog_product_sold_count(uuid) TO boilerplate_app;
