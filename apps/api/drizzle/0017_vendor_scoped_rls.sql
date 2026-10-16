-- Row level security for the three tables added by 0013 without any.
--
-- vendor_collections, vendor_collection_products and vendor_vouchers were
-- created with neither ENABLE nor FORCE and no policy, so every query against
-- them ran unfiltered: a session in 'vendor' mode could read and write the
-- collections and vouchers of every other shop. The invariant this restores is
-- the one in AGENTS.md section 4 and ADR-0003 — a table carrying vendor_id is
-- isolated by app.vendor_id, and exactly one policy does it, because two
-- PERMISSIVE policies are OR-ed together.
--
-- FORCE as well as ENABLE: without FORCE the migration role, which owns every
-- table, bypasses its own policy.
--
-- There is no 'public' branch in any WITH CHECK below. Public access is
-- read-only, absolutely.

ALTER TABLE public.vendor_collections ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE public.vendor_collections FORCE ROW LEVEL SECURITY;
--> statement-breakpoint

CREATE POLICY vendor_collections_access_policy
ON public.vendor_collections
FOR ALL
TO boilerplate_app
USING (
  current_setting('app.access_mode', true) = 'admin'
  OR (
    current_setting('app.access_mode', true) = 'vendor'
    AND vendor_id = NULLIF(current_setting('app.vendor_id', true), '')::uuid
  )
  OR (
    -- Storefront: an active collection of an active, selling shop is public.
    -- The shop condition is not redundant — a shop switched offline must not
    -- keep its collections on the storefront.
    current_setting('app.access_mode', true) = 'public'
    AND is_active = true
    AND deleted_at IS NULL
    AND EXISTS (
      SELECT 1
      FROM public.vendors v
      WHERE v.id = vendor_collections.vendor_id
        AND v.is_active = true
        AND v.deleted_at IS NULL
        AND v.operational_status = 'READY_FOR_SALE'
    )
  )
)
WITH CHECK (
  current_setting('app.access_mode', true) = 'admin'
  OR (
    current_setting('app.access_mode', true) = 'vendor'
    AND vendor_id = NULLIF(current_setting('app.vendor_id', true), '')::uuid
  )
);

--> statement-breakpoint
ALTER TABLE public.vendor_collection_products ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE public.vendor_collection_products FORCE ROW LEVEL SECURITY;
--> statement-breakpoint

-- The join table carries no vendor_id of its own, so it inherits the decision
-- from its collection. Leaving it open while locking the parent would hand out
-- the membership rows of every shop's collections.
CREATE POLICY vendor_collection_products_access_policy
ON public.vendor_collection_products
FOR ALL
TO boilerplate_app
USING (
  current_setting('app.access_mode', true) = 'admin'
  OR EXISTS (
    SELECT 1
    FROM public.vendor_collections c
    WHERE c.id = vendor_collection_products.collection_id
  )
)
WITH CHECK (
  current_setting('app.access_mode', true) = 'admin'
  OR EXISTS (
    SELECT 1
    FROM public.vendor_collections c
    WHERE c.id = vendor_collection_products.collection_id
      AND current_setting('app.access_mode', true) = 'vendor'
      AND c.vendor_id = NULLIF(current_setting('app.vendor_id', true), '')::uuid
  )
);

--> statement-breakpoint
ALTER TABLE public.vendor_vouchers ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE public.vendor_vouchers FORCE ROW LEVEL SECURITY;
--> statement-breakpoint

CREATE POLICY vendor_vouchers_access_policy
ON public.vendor_vouchers
FOR ALL
TO boilerplate_app
USING (
  current_setting('app.access_mode', true) = 'admin'
  OR (
    current_setting('app.access_mode', true) = 'vendor'
    AND vendor_id = NULLIF(current_setting('app.vendor_id', true), '')::uuid
  )
  OR (
    -- Storefront: only a voucher a shopper could actually use right now. An
    -- expired or not-yet-started voucher on a product page is a support ticket.
    current_setting('app.access_mode', true) = 'public'
    AND is_active = true
    AND deleted_at IS NULL
    AND starts_at <= now()
    AND expires_at > now()
    AND EXISTS (
      SELECT 1
      FROM public.vendors v
      WHERE v.id = vendor_vouchers.vendor_id
        AND v.is_active = true
        AND v.deleted_at IS NULL
        AND v.operational_status = 'READY_FOR_SALE'
    )
  )
)
WITH CHECK (
  current_setting('app.access_mode', true) = 'admin'
  OR (
    current_setting('app.access_mode', true) = 'vendor'
    AND vendor_id = NULLIF(current_setting('app.vendor_id', true), '')::uuid
  )
);

--> statement-breakpoint

-- Collections and vouchers are soft-deleted, like every other runtime
-- resource: both carry deleted_at, and a hard DELETE would erase the voucher a
-- past order was priced with.
--
-- vendor_collection_products keeps its DELETE: it has no deleted_at, and taking
-- a product out of a collection is a real removal, not an archive.
REVOKE DELETE
ON TABLE
  public.vendor_collections,
  public.vendor_vouchers
FROM boilerplate_app;
