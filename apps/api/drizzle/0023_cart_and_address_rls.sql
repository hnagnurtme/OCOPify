-- The cart engine arrived from `main` with three tables that have no row-level
-- security at all: `carts`, `platform_vouchers` and `user_addresses`. On a
-- table where RLS is never enabled, the runtime role reads and writes every
-- row, so today one signed-in shopper can read another shopper's saved
-- addresses — recipient name, phone number and street — and edit anyone's cart.
--
-- `cart_items` and `cart_vendor_vouchers` did get policies, but only `admin`
-- and `vendor` branches, so the customer who owns the cart cannot read it. The
-- two branches below fix that from the same ownership rule: the parent cart.
--
-- Ownership is whatever opened the transaction: `app.user_id` in `customer`
-- mode, `app.visitor_id` in `visitor` mode. A cart carries exactly one of the
-- two (`ck_carts_owner_present`), so the two branches never overlap.

ALTER TABLE public.user_addresses ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE public.user_addresses FORCE ROW LEVEL SECURITY;
--> statement-breakpoint

CREATE POLICY user_addresses_access_policy
ON public.user_addresses
FOR ALL
TO boilerplate_app
USING (
  CASE WHEN current_user = 'boilerplate_owner' THEN true ELSE
    current_setting('app.access_mode', true) = 'admin'
    OR (
      current_setting('app.access_mode', true) = 'customer'
      AND user_id = NULLIF(current_setting('app.user_id', true), '')::uuid
    )
  END
)
WITH CHECK (
  CASE WHEN current_user = 'boilerplate_owner' THEN true ELSE
    current_setting('app.access_mode', true) = 'admin'
    OR (
      current_setting('app.access_mode', true) = 'customer'
      AND user_id = NULLIF(current_setting('app.user_id', true), '')::uuid
    )
  END
);
--> statement-breakpoint

ALTER TABLE public.carts ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE public.carts FORCE ROW LEVEL SECURITY;
--> statement-breakpoint

CREATE POLICY carts_access_policy
ON public.carts
FOR ALL
TO boilerplate_app
USING (
  CASE WHEN current_user = 'boilerplate_owner' THEN true ELSE
    current_setting('app.access_mode', true) = 'admin'
    OR (
      current_setting('app.access_mode', true) = 'customer'
      AND user_id = NULLIF(current_setting('app.user_id', true), '')::uuid
    )
    OR (
      current_setting('app.access_mode', true) = 'visitor'
      AND user_id IS NULL
      AND browsing_session_id = NULLIF(current_setting('app.visitor_id', true), '')::uuid
    )
  END
)
WITH CHECK (
  CASE WHEN current_user = 'boilerplate_owner' THEN true ELSE
    current_setting('app.access_mode', true) = 'admin'
    OR (
      current_setting('app.access_mode', true) = 'customer'
      AND user_id = NULLIF(current_setting('app.user_id', true), '')::uuid
    )
    OR (
      current_setting('app.access_mode', true) = 'visitor'
      AND user_id IS NULL
      AND browsing_session_id = NULLIF(current_setting('app.visitor_id', true), '')::uuid
    )
  END
);
--> statement-breakpoint

-- A voucher the shopper may actually use: the storefront reads it, nobody but
-- an admin writes it. `public` is in the read branch too, because the campaign
-- banner on the home page is rendered for signed-out visitors.
ALTER TABLE public.platform_vouchers ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE public.platform_vouchers FORCE ROW LEVEL SECURITY;
--> statement-breakpoint

CREATE POLICY platform_vouchers_access_policy
ON public.platform_vouchers
FOR ALL
TO boilerplate_app
USING (
  CASE WHEN current_user = 'boilerplate_owner' THEN true ELSE
    current_setting('app.access_mode', true) = 'admin'
    OR (
      current_setting('app.access_mode', true) IN ('public', 'customer', 'visitor')
      AND is_active = true
      AND deleted_at IS NULL
      AND starts_at <= now()
      AND expires_at > now()
    )
  END
)
WITH CHECK (
  CASE WHEN current_user = 'boilerplate_owner' THEN true ELSE
    current_setting('app.access_mode', true) = 'admin'
  END
);
--> statement-breakpoint

-- The cart lines and the vendor vouchers attached to a cart inherit the cart's
-- owner, the way vendor_collection_products inherits its collection in 0017.
ALTER POLICY cart_items_access_policy ON public.cart_items
USING (
  CASE WHEN current_user = 'boilerplate_owner' THEN true ELSE
    current_setting('app.access_mode', true) = 'admin'
    OR (
      current_setting('app.access_mode', true) = 'vendor'
      AND vendor_id = NULLIF(current_setting('app.vendor_id', true), '')::uuid
    )
    OR EXISTS (
      SELECT 1
      FROM public.carts c
      WHERE c.id = cart_items.cart_id
        AND (
          (
            current_setting('app.access_mode', true) = 'customer'
            AND c.user_id = NULLIF(current_setting('app.user_id', true), '')::uuid
          )
          OR (
            current_setting('app.access_mode', true) = 'visitor'
            AND c.user_id IS NULL
            AND c.browsing_session_id = NULLIF(current_setting('app.visitor_id', true), '')::uuid
          )
        )
    )
  END
)
WITH CHECK (
  CASE WHEN current_user = 'boilerplate_owner' THEN true ELSE
    current_setting('app.access_mode', true) = 'admin'
    OR (
      current_setting('app.access_mode', true) = 'vendor'
      AND vendor_id = NULLIF(current_setting('app.vendor_id', true), '')::uuid
    )
    OR EXISTS (
      SELECT 1
      FROM public.carts c
      WHERE c.id = cart_items.cart_id
        AND (
          (
            current_setting('app.access_mode', true) = 'customer'
            AND c.user_id = NULLIF(current_setting('app.user_id', true), '')::uuid
          )
          OR (
            current_setting('app.access_mode', true) = 'visitor'
            AND c.user_id IS NULL
            AND c.browsing_session_id = NULLIF(current_setting('app.visitor_id', true), '')::uuid
          )
        )
    )
  END
);
--> statement-breakpoint

ALTER POLICY cart_vendor_vouchers_access_policy ON public.cart_vendor_vouchers
USING (
  CASE WHEN current_user = 'boilerplate_owner' THEN true ELSE
    current_setting('app.access_mode', true) = 'admin'
    OR (
      current_setting('app.access_mode', true) = 'vendor'
      AND vendor_id = NULLIF(current_setting('app.vendor_id', true), '')::uuid
    )
    OR EXISTS (
      SELECT 1
      FROM public.carts c
      WHERE c.id = cart_vendor_vouchers.cart_id
        AND (
          (
            current_setting('app.access_mode', true) = 'customer'
            AND c.user_id = NULLIF(current_setting('app.user_id', true), '')::uuid
          )
          OR (
            current_setting('app.access_mode', true) = 'visitor'
            AND c.user_id IS NULL
            AND c.browsing_session_id = NULLIF(current_setting('app.visitor_id', true), '')::uuid
          )
        )
    )
  END
)
WITH CHECK (
  CASE WHEN current_user = 'boilerplate_owner' THEN true ELSE
    current_setting('app.access_mode', true) = 'admin'
    OR (
      current_setting('app.access_mode', true) = 'vendor'
      AND vendor_id = NULLIF(current_setting('app.vendor_id', true), '')::uuid
    )
    OR EXISTS (
      SELECT 1
      FROM public.carts c
      WHERE c.id = cart_vendor_vouchers.cart_id
        AND (
          (
            current_setting('app.access_mode', true) = 'customer'
            AND c.user_id = NULLIF(current_setting('app.user_id', true), '')::uuid
          )
          OR (
            current_setting('app.access_mode', true) = 'visitor'
            AND c.user_id IS NULL
            AND c.browsing_session_id = NULLIF(current_setting('app.visitor_id', true), '')::uuid
          )
        )
    )
  END
);
