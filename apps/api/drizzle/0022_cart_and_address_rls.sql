-- The cart engine arrived from origin/main with four tables and policies for
-- two of them. `carts`, `platform_vouchers` and `user_addresses` had RLS
-- neither enabled nor forced, which in Postgres means no restriction at all:
-- any runtime transaction, in any access mode, could read and write every row.
--
-- `user_addresses` is the one that matters most — it holds a buyer's recipient
-- name, phone number and street address (docs/rules/07-security.md E2).
--
-- The two cart child tables had policies, but only `admin` and `vendor`
-- branches, so the customer who owns a cart could not read their own items.
-- That is corrected here too.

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

-- A cart belongs either to a signed-in user or to a browsing session, and
-- `ck_carts_owner_present` guarantees one of the two. Each mode is matched
-- against its own setting, so a visitor cannot claim a member's cart by
-- guessing an id.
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

ALTER TABLE public.platform_vouchers ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE public.platform_vouchers FORCE ROW LEVEL SECURITY;
--> statement-breakpoint

-- Read-only for shoppers, and only a voucher they could actually use right
-- now: an expired code on a cart page is a support ticket. Writing stays with
-- the platform, like every other promotion surface.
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

-- The owner of a cart must be able to read and change its lines. The vendor
-- branch stays: a gian hàng reads the lines that point at its own products,
-- which is how a vendor-side order view works later.
ALTER POLICY "cart_items_access_policy" ON public.cart_items
USING (
  CASE WHEN current_user = 'boilerplate_owner' THEN true ELSE
    current_setting('app.access_mode', true) = 'admin'
    OR (
      current_setting('app.access_mode', true) = 'vendor'
      AND vendor_id = NULLIF(current_setting('app.vendor_id', true), '')::uuid
    )
    OR EXISTS (
      SELECT 1 FROM public.carts c WHERE c.id = cart_items.cart_id
    )
  END
)
WITH CHECK (
  CASE WHEN current_user = 'boilerplate_owner' THEN true ELSE
    current_setting('app.access_mode', true) = 'admin'
    OR EXISTS (
      SELECT 1 FROM public.carts c WHERE c.id = cart_items.cart_id
    )
  END
);
--> statement-breakpoint

ALTER POLICY "cart_vendor_vouchers_access_policy" ON public.cart_vendor_vouchers
USING (
  CASE WHEN current_user = 'boilerplate_owner' THEN true ELSE
    current_setting('app.access_mode', true) = 'admin'
    OR (
      current_setting('app.access_mode', true) = 'vendor'
      AND vendor_id = NULLIF(current_setting('app.vendor_id', true), '')::uuid
    )
    OR EXISTS (
      SELECT 1 FROM public.carts c WHERE c.id = cart_vendor_vouchers.cart_id
    )
  END
)
WITH CHECK (
  CASE WHEN current_user = 'boilerplate_owner' THEN true ELSE
    current_setting('app.access_mode', true) = 'admin'
    OR EXISTS (
      SELECT 1 FROM public.carts c WHERE c.id = cart_vendor_vouchers.cart_id
    )
  END
);
