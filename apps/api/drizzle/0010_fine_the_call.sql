CREATE TABLE "browsing_sessions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"token_hash" text NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"revoked_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "uq_browsing_sessions_token_hash" UNIQUE("token_hash"),
	CONSTRAINT "ck_browsing_sessions_token_hash" CHECK ("browsing_sessions"."token_hash" ~ '^[0-9a-f]{64}$'),
	CONSTRAINT "ck_browsing_sessions_expiry_after_created" CHECK ("browsing_sessions"."expires_at" > "browsing_sessions"."created_at"),
	CONSTRAINT "ck_browsing_sessions_ttl_max" CHECK ("browsing_sessions"."expires_at" <= "browsing_sessions"."created_at" + interval '30 days'),
	CONSTRAINT "ck_browsing_sessions_revoked_after_created" CHECK ("browsing_sessions"."revoked_at" IS NULL OR "browsing_sessions"."revoked_at" >= "browsing_sessions"."created_at")
);
--> statement-breakpoint
CREATE TABLE "product_interactions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"client_event_id" uuid NOT NULL,
	"user_id" uuid,
	"browsing_session_id" uuid,
	"product_id" uuid NOT NULL,
	"event_type" text NOT NULL,
	"source" text NOT NULL,
	"occurred_at" timestamp with time zone NOT NULL,
	"received_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "ck_product_interactions_subject" CHECK (("product_interactions"."user_id" IS NULL) <> ("product_interactions"."browsing_session_id" IS NULL)),
	CONSTRAINT "ck_product_interactions_event_type" CHECK ("product_interactions"."event_type" IN ('PRODUCT_CLICK', 'PRODUCT_VIEW')),
	CONSTRAINT "ck_product_interactions_source" CHECK ("product_interactions"."source" IN (
        'HOME_RECOMMENDATIONS', 'HOME_FLASH_SALE', 'HOME_FEATURED', 'PRODUCT_DETAIL'
      )),
	CONSTRAINT "ck_product_interactions_occurred_at_skew" CHECK ("product_interactions"."occurred_at" >= "product_interactions"."received_at" - interval '7 days'
          AND "product_interactions"."occurred_at" <= "product_interactions"."received_at" + interval '5 minutes')
);
--> statement-breakpoint
ALTER TABLE "product_interactions" ADD CONSTRAINT "product_interactions_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "product_interactions" ADD CONSTRAINT "product_interactions_browsing_session_id_browsing_sessions_id_fk" FOREIGN KEY ("browsing_session_id") REFERENCES "public"."browsing_sessions"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "product_interactions" ADD CONSTRAINT "product_interactions_product_id_products_id_fk" FOREIGN KEY ("product_id") REFERENCES "public"."products"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "idx_browsing_sessions_expires_at" ON "browsing_sessions" USING btree ("expires_at");--> statement-breakpoint
CREATE INDEX "idx_browsing_sessions_revoked_at" ON "browsing_sessions" USING btree ("revoked_at") WHERE "browsing_sessions"."revoked_at" IS NOT NULL;--> statement-breakpoint
CREATE UNIQUE INDEX "uq_product_interactions_user_event" ON "product_interactions" USING btree ("user_id","client_event_id") WHERE "product_interactions"."user_id" IS NOT NULL;--> statement-breakpoint
CREATE UNIQUE INDEX "uq_product_interactions_session_event" ON "product_interactions" USING btree ("browsing_session_id","client_event_id") WHERE "product_interactions"."browsing_session_id" IS NOT NULL;--> statement-breakpoint
CREATE INDEX "idx_product_interactions_user_occurred" ON "product_interactions" USING btree ("user_id","occurred_at" DESC NULLS LAST,"id" DESC NULLS LAST) WHERE "product_interactions"."user_id" IS NOT NULL;--> statement-breakpoint
CREATE INDEX "idx_product_interactions_session_occurred" ON "product_interactions" USING btree ("browsing_session_id","occurred_at" DESC NULLS LAST,"id" DESC NULLS LAST) WHERE "product_interactions"."browsing_session_id" IS NOT NULL;--> statement-breakpoint
CREATE INDEX "idx_product_interactions_product_occurred" ON "product_interactions" USING btree ("product_id","occurred_at");--> statement-breakpoint
CREATE INDEX "idx_product_interactions_received_at" ON "product_interactions" USING btree ("received_at");

--> statement-breakpoint

-- ============================================================================
-- Phase 2D — RLS, helper functions, triggers for browsing sessions/interactions
-- ============================================================================

ALTER TABLE public.browsing_sessions ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE public.browsing_sessions FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE public.product_interactions ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE public.product_interactions FORCE ROW LEVEL SECURITY;
--> statement-breakpoint

-- Narrow predicate: lets a visitor-mode policy ask "is MY session still valid?"
-- without any right to read browsing_sessions. SECURITY DEFINER runs as the
-- table owner, which is why the policies below carry an owner branch.
CREATE FUNCTION public.browsing_session_is_active(session_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = pg_catalog, public AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.browsing_sessions s
    WHERE s.id = session_id
      AND s.revoked_at IS NULL
      AND s.expires_at > statement_timestamp()
  );
$$;
--> statement-breakpoint

REVOKE ALL ON FUNCTION public.browsing_session_is_active(uuid) FROM PUBLIC;
--> statement-breakpoint

GRANT EXECUTE ON FUNCTION public.browsing_session_is_active(uuid) TO boilerplate_app;
--> statement-breakpoint

-- Admin only. Public, visitor and customer modes have no branch at all, so
-- they see zero rows and cannot write. The owner branch exists solely for the
-- SECURITY DEFINER functions in this migration.
CREATE POLICY browsing_sessions_access_policy
ON public.browsing_sessions
FOR ALL TO boilerplate_app, boilerplate_owner
USING (CASE WHEN current_user = 'boilerplate_owner' THEN true ELSE
  current_setting('app.access_mode', true) = 'admin' END)
WITH CHECK (CASE WHEN current_user = 'boilerplate_owner' THEN true ELSE
  current_setting('app.access_mode', true) = 'admin' END);
--> statement-breakpoint

-- One policy per table (ADR-0003). Subjects only reach their own rows; the
-- visitor branch additionally requires a live session on both read and write.
-- The public branch is absent entirely.
CREATE POLICY product_interactions_access_policy
ON public.product_interactions
FOR ALL TO boilerplate_app, boilerplate_owner
USING (CASE WHEN current_user = 'boilerplate_owner' THEN true ELSE
  current_setting('app.access_mode', true) = 'admin'
  OR (current_setting('app.access_mode', true) = 'customer'
      AND user_id = NULLIF(current_setting('app.user_id', true), '')::uuid)
  OR (current_setting('app.access_mode', true) = 'visitor'
      AND browsing_session_id = NULLIF(current_setting('app.visitor_id', true), '')::uuid
      AND public.browsing_session_is_active(browsing_session_id))
END)
WITH CHECK (CASE WHEN current_user = 'boilerplate_owner' THEN true ELSE
  current_setting('app.access_mode', true) = 'admin'
  OR (current_setting('app.access_mode', true) = 'customer'
      AND user_id = NULLIF(current_setting('app.user_id', true), '')::uuid)
  OR (current_setting('app.access_mode', true) = 'visitor'
      AND browsing_session_id = NULLIF(current_setting('app.visitor_id', true), '')::uuid
      AND public.browsing_session_is_active(browsing_session_id))
END);
--> statement-breakpoint

CREATE TRIGGER trg_browsing_sessions_updated_at
BEFORE UPDATE ON public.browsing_sessions
FOR EACH ROW
EXECUTE FUNCTION public.set_homepage_updated_at();
--> statement-breakpoint

-- Bounded, lock-protected retention purge. Runtime UPDATE/DELETE on
-- product_interactions is revoked, so this is the only deletion path.
--   * interactions older than 90 days (by server received_at)
--   * sessions that are expired or revoked AND no longer referenced
CREATE FUNCTION public.purge_browsing_data(batch_size integer)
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
--> statement-breakpoint

REVOKE ALL ON FUNCTION public.purge_browsing_data(integer) FROM PUBLIC;
--> statement-breakpoint

GRANT EXECUTE ON FUNCTION public.purge_browsing_data(integer) TO boilerplate_app;
