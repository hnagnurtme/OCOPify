-- Wave four, lane `contract`: the four schema changes the vendor self-serve
-- surface stands on (plan/06 §2.2, plan/07 §2, §3.2, §4.2).
--
-- 1. `products_reviews` had no row-level security at all: the table was created
--    by 0011 with indexes and foreign keys and nothing else. That was benign
--    while the only reader was a public, read-only endpoint; it stops being
--    benign the moment a vendor may write `vendor_reply`, because the single
--    remaining isolation layer would be a WHERE clause in one repository.
-- 2. `media_assets` gains `vendor_id` so a shop can own an asset (DR-0025 Q26).
-- 3. `vendor_certifications` — the ATTP/organic papers of a production site,
--    which belong to the organisation and not to one product (plan/07 §3.1).
-- 4. `support_tickets` + `support_ticket_messages` — after-sales, modelled
--    without `orders`, which does not exist yet (plan/07 §4.1).
--
-- Column-level rules are enforced by BEFORE UPDATE triggers rather than by
-- `WITH CHECK`, following the precedent DR-0012 Q12 set with
-- `trg_products_vendor_status_guard`: `WITH CHECK` sees only the row after the
-- change, so it cannot tell "was already VERIFIED" from "just promoted itself
-- to VERIFIED".

-- ───────────────────────────── 1. products_reviews ──────────────────────────

ALTER TABLE public.products_reviews ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE public.products_reviews FORCE ROW LEVEL SECURITY;
--> statement-breakpoint

-- The vendor branch is derived through `product_id`, the way `product_images`
-- does it in 0019: the review table carries no `vendor_id` of its own, and
-- adding one would be a second copy of a fact `products` already states.
CREATE POLICY products_reviews_access_policy
ON public.products_reviews
FOR ALL
TO boilerplate_app
USING (
  CASE WHEN current_user = 'boilerplate_owner' THEN true ELSE
    current_setting('app.access_mode', true) = 'admin'
    OR (
      current_setting('app.access_mode', true) = 'vendor'
      AND EXISTS (
        SELECT 1
        FROM public.products p
        WHERE p.id = products_reviews.product_id
          AND p.vendor_id = NULLIF(current_setting('app.vendor_id', true), '')::uuid
      )
    )
    OR (
      current_setting('app.access_mode', true) = 'public'
      AND status = 'APPROVED'
      AND deleted_at IS NULL
      AND public.catalog_product_is_public(product_id)
    )
  END
)
WITH CHECK (
  CASE WHEN current_user = 'boilerplate_owner' THEN true ELSE
    current_setting('app.access_mode', true) = 'admin'
    OR (
      current_setting('app.access_mode', true) = 'vendor'
      AND EXISTS (
        SELECT 1
        FROM public.products p
        WHERE p.id = products_reviews.product_id
          AND p.vendor_id = NULLIF(current_setting('app.vendor_id', true), '')::uuid
      )
    )
  END
);
--> statement-breakpoint

-- RLS answers "whose row is this"; it cannot answer "which column may change".
-- Replying to a review must never be a way to edit the rating or the text a
-- customer wrote, so the two writable columns are named here and everything
-- else is frozen for the runtime role in vendor mode.
CREATE FUNCTION public.product_reviews_vendor_reply_guard()
RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF current_user <> 'boilerplate_app'
     OR current_setting('app.access_mode', true) <> 'vendor' THEN
    RETURN NEW;
  END IF;

  IF NEW.id IS DISTINCT FROM OLD.id
     OR NEW.product_id IS DISTINCT FROM OLD.product_id
     OR NEW.variant_id IS DISTINCT FROM OLD.variant_id
     OR NEW.user_id IS DISTINCT FROM OLD.user_id
     OR NEW.reviewer_name IS DISTINCT FROM OLD.reviewer_name
     OR NEW.reviewer_avatar_url IS DISTINCT FROM OLD.reviewer_avatar_url
     OR NEW.rating IS DISTINCT FROM OLD.rating
     OR NEW.content IS DISTINCT FROM OLD.content
     OR NEW.media IS DISTINCT FROM OLD.media
     OR NEW.is_verified_purchase IS DISTINCT FROM OLD.is_verified_purchase
     OR NEW.helpful_count IS DISTINCT FROM OLD.helpful_count
     OR NEW.status IS DISTINCT FROM OLD.status
     OR NEW.created_at IS DISTINCT FROM OLD.created_at
     OR NEW.deleted_at IS DISTINCT FROM OLD.deleted_at THEN
    RAISE EXCEPTION 'a vendor may only change vendor_reply and vendor_reply_at on a review'
      USING ERRCODE = 'insufficient_privilege';
  END IF;

  RETURN NEW;
END;
$$;
--> statement-breakpoint

REVOKE ALL ON FUNCTION public.product_reviews_vendor_reply_guard() FROM PUBLIC;
--> statement-breakpoint

CREATE TRIGGER trg_product_reviews_vendor_reply_guard
BEFORE UPDATE ON public.products_reviews
FOR EACH ROW
EXECUTE FUNCTION public.product_reviews_vendor_reply_guard();
--> statement-breakpoint

-- A vendor answers reviews; it never writes or removes one.
CREATE FUNCTION public.product_reviews_vendor_write_guard()
RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF current_user <> 'boilerplate_app'
     OR current_setting('app.access_mode', true) <> 'vendor' THEN
    RETURN NEW;
  END IF;

  RAISE EXCEPTION 'a vendor may not insert or delete a product review'
    USING ERRCODE = 'insufficient_privilege';
END;
$$;
--> statement-breakpoint

REVOKE ALL ON FUNCTION public.product_reviews_vendor_write_guard() FROM PUBLIC;
--> statement-breakpoint

CREATE TRIGGER trg_product_reviews_vendor_write_guard
BEFORE INSERT OR DELETE ON public.products_reviews
FOR EACH ROW
EXECUTE FUNCTION public.product_reviews_vendor_write_guard();
--> statement-breakpoint

-- ───────────────────────────── 2. media_assets ──────────────────────────────

ALTER TABLE public.media_assets
  ADD COLUMN IF NOT EXISTS "vendor_id" uuid REFERENCES public.vendors("id") ON DELETE RESTRICT;
--> statement-breakpoint

CREATE INDEX IF NOT EXISTS "idx_media_assets_vendor_id"
  ON public.media_assets ("vendor_id")
  WHERE "vendor_id" IS NOT NULL;
--> statement-breakpoint

-- Platform assets keep `vendor_id = NULL` and stay invisible to vendor mode.
-- The write branch repeats the ownership test so a shop cannot insert a row
-- carrying another shop's id, or move one of its own rows to another shop.
ALTER POLICY media_assets_access_policy ON public.media_assets
USING (
  CASE WHEN current_user = 'boilerplate_owner' THEN true ELSE
    current_setting('app.access_mode', true) = 'admin'
    OR (
      current_setting('app.access_mode', true) = 'vendor'
      AND (
        vendor_id = NULLIF(current_setting('app.vendor_id', true), '')::uuid
        -- Also whatever the storefront already shows to anyone. Without this a
        -- shop could not see its own logo on its own settings screen when the
        -- platform uploaded it, since those rows carry `vendor_id IS NULL`.
        OR (visibility = 'PUBLIC' AND status = 'PUBLISHED' AND deleted_at IS NULL)
      )
    )
    OR (
      current_setting('app.access_mode', true) = 'public'
      AND visibility = 'PUBLIC'
      AND status = 'PUBLISHED'
      AND deleted_at IS NULL
    )
  END
)
WITH CHECK (
  CASE WHEN current_user = 'boilerplate_owner' THEN true ELSE
    current_setting('app.access_mode', true) = 'admin'
    OR (
      current_setting('app.access_mode', true) = 'vendor'
      AND vendor_id = NULLIF(current_setting('app.vendor_id', true), '')::uuid
      -- A shop never publishes its own asset and never marks one public: the
      -- mapping from `purpose` to visibility and status is the server's
      -- (DR-0025 Q27), and the finalize step runs in admin mode.
      AND status = 'PENDING'
      AND visibility = 'PRIVATE'
    )
  END
);
--> statement-breakpoint

CREATE FUNCTION public.media_assets_vendor_guard()
RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF current_user <> 'boilerplate_app'
     OR current_setting('app.access_mode', true) <> 'vendor' THEN
    RETURN NEW;
  END IF;

  IF NEW.status IS DISTINCT FROM OLD.status
     OR NEW.visibility IS DISTINCT FROM OLD.visibility
     OR NEW.vendor_id IS DISTINCT FROM OLD.vendor_id
     OR NEW.storage_key IS DISTINCT FROM OLD.storage_key THEN
    RAISE EXCEPTION 'a vendor may not change status, visibility, vendor_id or storage_key of a media asset'
      USING ERRCODE = 'insufficient_privilege';
  END IF;

  RETURN NEW;
END;
$$;
--> statement-breakpoint

REVOKE ALL ON FUNCTION public.media_assets_vendor_guard() FROM PUBLIC;
--> statement-breakpoint

CREATE TRIGGER trg_media_assets_vendor_guard
BEFORE UPDATE ON public.media_assets
FOR EACH ROW
EXECUTE FUNCTION public.media_assets_vendor_guard();
--> statement-breakpoint

-- A signed-in shopper opening a support ticket has to be able to see the shop
-- they are writing to, and `customer` mode saw no vendor row at all: the
-- policy had `admin`, `vendor` and `public` branches only. The branch added
-- here shows exactly what `public` already shows — an active, undeleted shop —
-- and no write branch is added, so customer mode stays read-only on this table.
ALTER POLICY vendors_access_policy ON public.vendors
USING (
  CASE WHEN current_user = 'boilerplate_owner' THEN true ELSE
    current_setting('app.access_mode', true) = 'admin'
    OR (
      current_setting('app.access_mode', true) = 'vendor'
      AND id = NULLIF(current_setting('app.vendor_id', true), '')::uuid
    )
    OR (
      current_setting('app.access_mode', true) IN ('public', 'customer')
      AND is_active = true
      AND deleted_at IS NULL
    )
  END
)
WITH CHECK (
  CASE WHEN current_user = 'boilerplate_owner' THEN true ELSE
    current_setting('app.access_mode', true) = 'admin'
    OR (
      current_setting('app.access_mode', true) = 'vendor'
      AND id = NULLIF(current_setting('app.vendor_id', true), '')::uuid
    )
  END
);
--> statement-breakpoint

-- ──────────────────────── 3. vendor_certifications ──────────────────────────

CREATE TABLE IF NOT EXISTS "vendor_certifications" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"vendor_id" uuid NOT NULL REFERENCES "vendors"("id") ON DELETE CASCADE,
	"certification_type" text NOT NULL,
	"certificate_number" text NOT NULL,
	"issuing_authority" text NOT NULL,
	"issued_at" timestamp with time zone NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"document_asset_id" uuid NOT NULL REFERENCES "media_assets"("id") ON DELETE RESTRICT,
	"status" text DEFAULT 'DRAFT' NOT NULL,
	"is_current" boolean DEFAULT false NOT NULL,
	"verified_by_user_id" uuid REFERENCES "users"("id") ON DELETE SET NULL,
	"verified_at" timestamp with time zone,
	"rejection_reason" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone,
	CONSTRAINT "ck_vendor_certifications_type" CHECK ("certification_type" IN ('FOOD_SAFETY', 'ORGANIC', 'VIETGAP', 'HACCP', 'ISO', 'OTHER')),
	CONSTRAINT "ck_vendor_certifications_status" CHECK ("status" IN ('DRAFT', 'PENDING', 'VERIFIED', 'REJECTED', 'REVOKED')),
	CONSTRAINT "ck_vendor_certifications_validity_window" CHECK ("expires_at" > "issued_at"),
	CONSTRAINT "ck_vendor_certifications_number" CHECK (length(btrim("certificate_number")) > 0),
	CONSTRAINT "ck_vendor_certifications_authority" CHECK (length(btrim("issuing_authority")) > 0)
);
--> statement-breakpoint

-- One paper of each kind may be in force at a time. Approving a renewal has to
-- demote the previous one inside the same transaction, or this index rejects
-- the write (plan/07 §3.3, endpoint 7).
CREATE UNIQUE INDEX IF NOT EXISTS "uq_vendor_certifications_current"
  ON "vendor_certifications" ("vendor_id", "certification_type")
  WHERE "is_current" = true AND "deleted_at" IS NULL;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_vendor_certifications_vendor_status"
  ON "vendor_certifications" ("vendor_id", "status");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_vendor_certifications_expires_at"
  ON "vendor_certifications" ("expires_at");
--> statement-breakpoint

GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE "vendor_certifications" TO boilerplate_app;
--> statement-breakpoint

ALTER TABLE public.vendor_certifications ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE public.vendor_certifications FORCE ROW LEVEL SECURITY;
--> statement-breakpoint

-- The storefront branch is what the "Đã xác minh" badge reads, so an expired
-- certificate leaves the storefront on its own, with no job to run.
CREATE POLICY vendor_certifications_access_policy
ON public.vendor_certifications
FOR ALL
TO boilerplate_app
USING (
  CASE WHEN current_user = 'boilerplate_owner' THEN true ELSE
    current_setting('app.access_mode', true) = 'admin'
    OR (
      current_setting('app.access_mode', true) = 'vendor'
      AND vendor_id = NULLIF(current_setting('app.vendor_id', true), '')::uuid
    )
    OR (
      current_setting('app.access_mode', true) = 'public'
      AND status = 'VERIFIED'
      AND is_current
      AND deleted_at IS NULL
      AND expires_at > now()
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
  END
);
--> statement-breakpoint

CREATE FUNCTION public.vendor_certifications_vendor_guard()
RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF current_user <> 'boilerplate_app'
     OR current_setting('app.access_mode', true) <> 'vendor' THEN
    RETURN NEW;
  END IF;

  -- The one transition a shop owns is "Nộp hồ sơ": DRAFT -> PENDING.
  IF NEW.status IS DISTINCT FROM OLD.status
     AND NOT (OLD.status = 'DRAFT' AND NEW.status = 'PENDING') THEN
    RAISE EXCEPTION 'a vendor may only move a certification from DRAFT to PENDING (got % -> %)',
      OLD.status, NEW.status
      USING ERRCODE = 'insufficient_privilege';
  END IF;

  IF NEW.is_current IS DISTINCT FROM OLD.is_current
     OR NEW.verified_by_user_id IS DISTINCT FROM OLD.verified_by_user_id
     OR NEW.verified_at IS DISTINCT FROM OLD.verified_at THEN
    RAISE EXCEPTION 'a vendor may not verify its own certification'
      USING ERRCODE = 'insufficient_privilege';
  END IF;

  RETURN NEW;
END;
$$;
--> statement-breakpoint

REVOKE ALL ON FUNCTION public.vendor_certifications_vendor_guard() FROM PUBLIC;
--> statement-breakpoint

CREATE TRIGGER trg_vendor_certifications_vendor_guard
BEFORE UPDATE ON public.vendor_certifications
FOR EACH ROW
EXECUTE FUNCTION public.vendor_certifications_vendor_guard();
--> statement-breakpoint

-- A fresh row always starts as a draft owned by the shop that opened it, never
-- as something already verified and in force.
CREATE FUNCTION public.vendor_certifications_vendor_insert_guard()
RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF current_user <> 'boilerplate_app'
     OR current_setting('app.access_mode', true) <> 'vendor' THEN
    RETURN NEW;
  END IF;

  IF NEW.status <> 'DRAFT'
     OR NEW.is_current
     OR NEW.verified_by_user_id IS NOT NULL
     OR NEW.verified_at IS NOT NULL THEN
    RAISE EXCEPTION 'a vendor may only create a certification in DRAFT'
      USING ERRCODE = 'insufficient_privilege';
  END IF;

  RETURN NEW;
END;
$$;
--> statement-breakpoint

REVOKE ALL ON FUNCTION public.vendor_certifications_vendor_insert_guard() FROM PUBLIC;
--> statement-breakpoint

CREATE TRIGGER trg_vendor_certifications_vendor_insert_guard
BEFORE INSERT ON public.vendor_certifications
FOR EACH ROW
EXECUTE FUNCTION public.vendor_certifications_vendor_insert_guard();
--> statement-breakpoint

-- ────────────────────────────── 4. support_tickets ──────────────────────────

CREATE TABLE IF NOT EXISTS "support_tickets" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"vendor_id" uuid NOT NULL REFERENCES "vendors"("id") ON DELETE CASCADE,
	"customer_user_id" uuid NOT NULL REFERENCES "users"("id") ON DELETE RESTRICT,
	"order_ref" text,
	"product_id" uuid REFERENCES "products"("id") ON DELETE SET NULL,
	"category" text NOT NULL,
	"subject" text NOT NULL,
	"description" text NOT NULL,
	"status" text DEFAULT 'OPEN' NOT NULL,
	"resolution_note" text,
	"resolved_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone,
	CONSTRAINT "ck_support_tickets_category" CHECK ("category" IN ('COMPLAINT', 'RETURN', 'RTO', 'INQUIRY')),
	CONSTRAINT "ck_support_tickets_status" CHECK ("status" IN ('OPEN', 'IN_PROGRESS', 'RESOLVED', 'CLOSED', 'ESCALATED')),
	CONSTRAINT "ck_support_tickets_subject" CHECK (length(btrim("subject")) > 0),
	CONSTRAINT "ck_support_tickets_description" CHECK (length(btrim("description")) > 0)
);
--> statement-breakpoint

CREATE INDEX IF NOT EXISTS "idx_support_tickets_vendor_status"
  ON "support_tickets" ("vendor_id", "status", "created_at");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_support_tickets_customer"
  ON "support_tickets" ("customer_user_id", "created_at");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_support_tickets_category"
  ON "support_tickets" ("vendor_id", "category");
--> statement-breakpoint

CREATE TABLE IF NOT EXISTS "support_ticket_messages" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"ticket_id" uuid NOT NULL REFERENCES "support_tickets"("id") ON DELETE CASCADE,
	"author_user_id" uuid REFERENCES "users"("id") ON DELETE SET NULL,
	"author_side" text NOT NULL,
	"body" text NOT NULL,
	"media" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "ck_support_ticket_messages_side" CHECK ("author_side" IN ('CUSTOMER', 'VENDOR', 'PLATFORM')),
	CONSTRAINT "ck_support_ticket_messages_body" CHECK (length(btrim("body")) > 0)
);
--> statement-breakpoint

CREATE INDEX IF NOT EXISTS "idx_support_ticket_messages_ticket"
  ON "support_ticket_messages" ("ticket_id", "created_at");
--> statement-breakpoint

GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE "support_tickets" TO boilerplate_app;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE "support_ticket_messages" TO boilerplate_app;
--> statement-breakpoint

ALTER TABLE public.support_tickets ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE public.support_tickets FORCE ROW LEVEL SECURITY;
--> statement-breakpoint

-- The third branch is `customer`, not `public`: `app.user_id` is only set in
-- customer mode (`transaction.manager.ts:52`), and public mode additionally
-- runs `SET TRANSACTION READ ONLY`, so a shopper opening a ticket must come
-- through `runAsCustomer` (DR-0025 Q30).
--
-- The vendor branch does not filter on `status`: an escalated ticket stays
-- readable and answerable by the shop; what escalation takes away is the right
-- to close it, and that lives in the service's transition table (Q31).
CREATE POLICY support_tickets_access_policy
ON public.support_tickets
FOR ALL
TO boilerplate_app
USING (
  CASE WHEN current_user = 'boilerplate_owner' THEN true ELSE
    current_setting('app.access_mode', true) = 'admin'
    OR (
      current_setting('app.access_mode', true) = 'vendor'
      AND vendor_id = NULLIF(current_setting('app.vendor_id', true), '')::uuid
    )
    OR (
      current_setting('app.access_mode', true) = 'customer'
      AND customer_user_id = NULLIF(current_setting('app.user_id', true), '')::uuid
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
    OR (
      current_setting('app.access_mode', true) = 'customer'
      AND customer_user_id = NULLIF(current_setting('app.user_id', true), '')::uuid
    )
  END
);
--> statement-breakpoint

ALTER TABLE public.support_ticket_messages ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE public.support_ticket_messages FORCE ROW LEVEL SECURITY;
--> statement-breakpoint

-- Messages inherit the ticket's visibility, the way `cart_items` inherit the
-- cart's in 0023: one ownership rule, stated once, on the parent.
CREATE POLICY support_ticket_messages_access_policy
ON public.support_ticket_messages
FOR ALL
TO boilerplate_app
USING (
  CASE WHEN current_user = 'boilerplate_owner' THEN true ELSE
    current_setting('app.access_mode', true) = 'admin'
    OR EXISTS (
      SELECT 1
      FROM public.support_tickets t
      WHERE t.id = support_ticket_messages.ticket_id
        AND (
          (
            current_setting('app.access_mode', true) = 'vendor'
            AND t.vendor_id = NULLIF(current_setting('app.vendor_id', true), '')::uuid
          )
          OR (
            current_setting('app.access_mode', true) = 'customer'
            AND t.customer_user_id = NULLIF(current_setting('app.user_id', true), '')::uuid
          )
        )
    )
  END
)
WITH CHECK (
  CASE WHEN current_user = 'boilerplate_owner' THEN true ELSE
    current_setting('app.access_mode', true) = 'admin'
    OR EXISTS (
      SELECT 1
      FROM public.support_tickets t
      WHERE t.id = support_ticket_messages.ticket_id
        AND (
          (
            current_setting('app.access_mode', true) = 'vendor'
            AND t.vendor_id = NULLIF(current_setting('app.vendor_id', true), '')::uuid
          )
          OR (
            current_setting('app.access_mode', true) = 'customer'
            AND t.customer_user_id = NULLIF(current_setting('app.user_id', true), '')::uuid
          )
        )
    )
  END
);
--> statement-breakpoint

-- Escalation is a request for the platform to arbitrate, so only the platform
-- may end it. Asserted in the database as well as in the service, because a
-- second write path added later will not know the rule exists (DR-0025 Q31).
CREATE FUNCTION public.support_tickets_escalation_guard()
RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF current_user <> 'boilerplate_app'
     OR current_setting('app.access_mode', true) = 'admin' THEN
    RETURN NEW;
  END IF;

  IF OLD.status = 'ESCALATED' AND NEW.status IS DISTINCT FROM OLD.status THEN
    RAISE EXCEPTION 'only the platform may move a ticket out of ESCALATED'
      USING ERRCODE = 'insufficient_privilege';
  END IF;

  IF OLD.status = 'CLOSED' AND NEW.status IS DISTINCT FROM OLD.status THEN
    RAISE EXCEPTION 'a closed ticket is a dead end'
      USING ERRCODE = 'insufficient_privilege';
  END IF;

  IF NEW.vendor_id IS DISTINCT FROM OLD.vendor_id
     OR NEW.customer_user_id IS DISTINCT FROM OLD.customer_user_id THEN
    RAISE EXCEPTION 'a ticket may not change hands'
      USING ERRCODE = 'insufficient_privilege';
  END IF;

  RETURN NEW;
END;
$$;
--> statement-breakpoint

REVOKE ALL ON FUNCTION public.support_tickets_escalation_guard() FROM PUBLIC;
--> statement-breakpoint

CREATE TRIGGER trg_support_tickets_escalation_guard
BEFORE UPDATE ON public.support_tickets
FOR EACH ROW
EXECUTE FUNCTION public.support_tickets_escalation_guard();
