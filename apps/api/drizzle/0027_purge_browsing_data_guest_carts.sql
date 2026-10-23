-- Two fixes, in the order they have to land: the sixteen policies that never
-- applied to `boilerplate_owner`, then the purge that those policies were
-- silently breaking.
--
-- 1. Sixteen tables carry `CASE WHEN CURRENT_USER = 'boilerplate_owner' THEN
--    true` inside their USING expression, so the owner was meant to see
--    everything, while their `TO` clause lists only `boilerplate_app`. Every one
--    of them also has FORCE ROW LEVEL SECURITY, which strips the table owner's
--    exemption — and a table with RLS enabled and no policy applicable to the
--    current role denies every row rather than erroring. `boilerplate_owner`
--    therefore reads zero rows from all sixteen, silently.
--
--      * the cart and address tables of 0021 and 0023: `carts`, `cart_items`,
--        `cart_vendor_vouchers`, `platform_vouchers`, `user_addresses`
--      * the order and payment tables of 0026: `orders`, `sub_orders`,
--        `order_items`, `order_state_history`, `payments`, `refunds`,
--        `stock_reservations`, `outbox_events`, `webhook_events`,
--        `financial_ledger_entries`, `vendor_ledger_entries`
--
--    `products` and `browsing_sessions`, written earlier, list both roles. The
--    omission reads as an oversight repeated from one migration to the next
--    rather than a decision: the branch that names the owner is already in every
--    one of these expressions.
--
--    This is what broke the purge. `purge_browsing_data` is SECURITY DEFINER
--    owned by `boilerplate_owner`, so inside it `carts` looked empty. The order
--    and ledger tables have no such function yet, which is the only reason the
--    same gap has not surfaced there — a background worker or a maintenance
--    query run as the owner would read an empty ledger.
--
-- 2. Fixes `purge_browsing_data` against the carts added after it was written.
--
-- Migration 0010 wrote the purge when `browsing_sessions` was referenced only by
-- `product_interactions`. Migration 0021 then gave `carts` a `browsing_session_id`
-- with `ON DELETE set null`, plus
-- `ck_carts_owner_present CHECK (user_id IS NOT NULL OR browsing_session_id IS NOT NULL)`.
--
-- Deleting a session whose guest cart has no `user_id` therefore fires the foreign
-- key action, blanks the cart's only owner column and trips the check:
--
--   new row for relation "carts" violates check constraint "ck_carts_owner_present"
--
-- The purge aborts, and every expired session behind that cart stays forever.
--
-- A cart owned by nothing but an expired or revoked session is unreachable: the
-- session it hangs off is the only way back to it, and a guest cannot be handed a
-- new one. So the purge deletes those carts first rather than skipping the
-- sessions, which would leak both rows instead of one. `cart_items` and
-- `cart_vendor_vouchers` cascade from `carts` and need no separate statement.
--
-- Carts that also carry a `user_id` are left alone: the foreign key blanks their
-- session reference and the check still holds, which is the intended behaviour.
ALTER POLICY carts_access_policy ON public.carts TO boilerplate_app, boilerplate_owner;
--> statement-breakpoint

ALTER POLICY cart_items_access_policy ON public.cart_items TO boilerplate_app, boilerplate_owner;
--> statement-breakpoint

ALTER POLICY cart_vendor_vouchers_access_policy ON public.cart_vendor_vouchers
TO boilerplate_app, boilerplate_owner;
--> statement-breakpoint

ALTER POLICY platform_vouchers_access_policy ON public.platform_vouchers
TO boilerplate_app, boilerplate_owner;
--> statement-breakpoint

ALTER POLICY user_addresses_access_policy ON public.user_addresses
TO boilerplate_app, boilerplate_owner;
--> statement-breakpoint

ALTER POLICY orders_access_policy ON public.orders TO boilerplate_app, boilerplate_owner;
--> statement-breakpoint

ALTER POLICY sub_orders_access_policy ON public.sub_orders TO boilerplate_app, boilerplate_owner;
--> statement-breakpoint

ALTER POLICY order_items_access_policy ON public.order_items TO boilerplate_app, boilerplate_owner;
--> statement-breakpoint

ALTER POLICY order_state_history_access_policy ON public.order_state_history
TO boilerplate_app, boilerplate_owner;
--> statement-breakpoint

ALTER POLICY payments_access_policy ON public.payments TO boilerplate_app, boilerplate_owner;
--> statement-breakpoint

ALTER POLICY refunds_access_policy ON public.refunds TO boilerplate_app, boilerplate_owner;
--> statement-breakpoint

ALTER POLICY stock_reservations_access_policy ON public.stock_reservations
TO boilerplate_app, boilerplate_owner;
--> statement-breakpoint

ALTER POLICY outbox_events_access_policy ON public.outbox_events
TO boilerplate_app, boilerplate_owner;
--> statement-breakpoint

ALTER POLICY webhook_events_access_policy ON public.webhook_events
TO boilerplate_app, boilerplate_owner;
--> statement-breakpoint

ALTER POLICY financial_ledger_entries_access_policy ON public.financial_ledger_entries
TO boilerplate_app, boilerplate_owner;
--> statement-breakpoint

ALTER POLICY vendor_ledger_entries_access_policy ON public.vendor_ledger_entries
TO boilerplate_app, boilerplate_owner;
--> statement-breakpoint

CREATE OR REPLACE FUNCTION public.purge_browsing_data(batch_size integer)
RETURNS TABLE (deleted_interactions integer, deleted_sessions integer)
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = pg_catalog, public AS $$
DECLARE
  v_interactions integer := 0;
  v_sessions integer := 0;
BEGIN
  IF current_setting('app.access_mode', true) IS DISTINCT FROM 'admin' THEN
    RAISE EXCEPTION 'purge_browsing_data requires admin access mode'
      USING ERRCODE = '42501';
  END IF;

  IF batch_size IS NULL OR batch_size < 1 OR batch_size > 10000 THEN
    RAISE EXCEPTION 'batch_size must be between 1 and 10000'
      USING ERRCODE = '22023';
  END IF;

  -- A concurrent run returns zeros instead of competing for the same rows.
  IF NOT pg_try_advisory_xact_lock(hashtextextended('purge_browsing_data', 0)) THEN
    RETURN QUERY SELECT 0, 0;
    RETURN;
  END IF;

  WITH doomed AS (
    SELECT pi.id
    FROM public.product_interactions pi
    WHERE pi.received_at < statement_timestamp() - interval '90 days'
    ORDER BY pi.received_at, pi.id
    LIMIT batch_size
    FOR UPDATE SKIP LOCKED
  )
  DELETE FROM public.product_interactions t USING doomed WHERE t.id = doomed.id;
  GET DIAGNOSTICS v_interactions = ROW_COUNT;

  -- Same predicate as the session delete below, so the two cannot disagree about
  -- which sessions are dead. Unbounded by batch_size on purpose: a cart left
  -- behind here would block its session from ever being purged.
  DELETE FROM public.carts c
  USING public.browsing_sessions s
  WHERE c.browsing_session_id = s.id
    AND c.user_id IS NULL
    AND (s.expires_at < statement_timestamp() OR s.revoked_at IS NOT NULL)
    AND NOT EXISTS (
      SELECT 1 FROM public.product_interactions pi
      WHERE pi.browsing_session_id = s.id
    );

  WITH doomed AS (
    SELECT s.id
    FROM public.browsing_sessions s
    WHERE (s.expires_at < statement_timestamp() OR s.revoked_at IS NOT NULL)
      AND NOT EXISTS (
        SELECT 1 FROM public.product_interactions pi
        WHERE pi.browsing_session_id = s.id
      )
    ORDER BY s.created_at, s.id
    LIMIT batch_size
    FOR UPDATE OF s SKIP LOCKED
  )
  DELETE FROM public.browsing_sessions t USING doomed WHERE t.id = doomed.id;
  GET DIAGNOSTICS v_sessions = ROW_COUNT;

  RETURN QUERY SELECT v_interactions, v_sessions;
END;
$$;
