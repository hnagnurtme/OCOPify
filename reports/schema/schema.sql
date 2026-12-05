--
-- PostgreSQL database dump
--

\restrict xgFhcwfcwiDNS3imUEQ2pJrvR3TniGJlMnIfJsLY66lC4Uk98wxw94Pq8tUhrqU

-- Dumped from database version 16.14
-- Dumped by pg_dump version 16.14

SET statement_timeout = 0;
SET lock_timeout = 0;
SET idle_in_transaction_session_timeout = 0;
SET client_encoding = 'UTF8';
SET standard_conforming_strings = on;
SELECT pg_catalog.set_config('search_path', '', false);
SET check_function_bodies = false;
SET xmloption = content;
SET client_min_messages = warning;
SET row_security = off;

--
-- Name: public; Type: SCHEMA; Schema: -; Owner: -
--

-- *not* creating schema, since initdb creates it


--
-- Name: unaccent; Type: EXTENSION; Schema: -; Owner: -
--

CREATE EXTENSION IF NOT EXISTS unaccent WITH SCHEMA public;


--
-- Name: EXTENSION unaccent; Type: COMMENT; Schema: -; Owner: -
--

COMMENT ON EXTENSION unaccent IS 'text search dictionary that removes accents';


--
-- Name: banner_is_public(uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.banner_is_public(banner_id uuid) RETURNS boolean
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO 'pg_catalog', 'public'
    AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.banners b
    JOIN public.media_assets dm ON dm.id = b.desktop_asset_id
    LEFT JOIN public.media_assets mm ON mm.id = b.mobile_asset_id
    WHERE b.id = banner_id
      AND b.status = 'PUBLISHED'
      AND b.deleted_at IS NULL
      AND b.starts_at <= statement_timestamp()
      AND (b.ends_at IS NULL OR b.ends_at > statement_timestamp())
      AND dm.visibility = 'PUBLIC' AND dm.status = 'PUBLISHED' AND dm.deleted_at IS NULL
      AND (b.mobile_asset_id IS NULL OR (mm.visibility = 'PUBLIC' AND mm.status = 'PUBLISHED' AND mm.deleted_at IS NULL))
      AND (
        b.target_type IS NULL OR b.target_value IS NULL
        OR (b.target_type = 'PRODUCT' AND EXISTS (
             SELECT 1 FROM public.products p WHERE p.slug = (b.target_value->>'productSlug') AND public.catalog_product_is_public(p.id)
           ))
        OR (b.target_type = 'VENDOR' AND EXISTS (
             SELECT 1 FROM public.vendors v WHERE v.slug = (b.target_value->>'vendorSlug') AND v.is_active = true AND v.operational_status = 'READY_FOR_SALE' AND v.deleted_at IS NULL
           ))
        OR (b.target_type = 'STORY' AND EXISTS (
             SELECT 1 FROM public.stories s WHERE s.slug = (b.target_value->>'storySlug') AND public.story_is_public(s.id)
           ))
        OR (b.target_type = 'CATEGORY' AND EXISTS (
             SELECT 1 FROM public.categories c WHERE c.slug = (b.target_value->>'categorySlug') AND public.catalog_category_is_public(c.id)
           ))
        OR (b.target_type = 'CATALOG' AND (
             (b.target_value->>'categorySlug' IS NULL OR EXISTS (
               SELECT 1 FROM public.categories c WHERE c.slug = (b.target_value->>'categorySlug') AND public.catalog_category_is_public(c.id)
             ))
             AND
             (b.target_value->>'regionCode' IS NULL OR EXISTS (
               SELECT 1 FROM public.regions r WHERE r.code = (b.target_value->>'regionCode') AND r.is_active = true
             ))
             AND
             (b.target_value->>'provinceCode' IS NULL OR EXISTS (
               SELECT 1 FROM public.provinces pr WHERE pr.code = (b.target_value->>'provinceCode') AND pr.is_active = true
             ))
             AND
             (b.target_value->>'regionCode' IS NULL OR b.target_value->>'provinceCode' IS NULL OR EXISTS (
               SELECT 1 FROM public.provinces pr
               JOIN public.regions r ON r.id = pr.region_id
               WHERE pr.code = (b.target_value->>'provinceCode')
                 AND r.code = (b.target_value->>'regionCode')
                 AND pr.is_active = true
                 AND r.is_active = true
             ))
           ))
      )
  );
$$;


--
-- Name: browsing_session_is_active(uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.browsing_session_is_active(session_id uuid) RETURNS boolean
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO 'pg_catalog', 'public'
    AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.browsing_sessions s
    WHERE s.id = session_id
      AND s.revoked_at IS NULL
      AND s.expires_at > statement_timestamp()
  );
$$;


--
-- Name: catalog_category_is_public(uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.catalog_category_is_public(category_id uuid) RETURNS boolean
    LANGUAGE plpgsql STABLE SECURITY DEFINER
    SET search_path TO 'pg_catalog', 'public'
    AS $$
DECLARE cursor_id uuid := category_id; parent_id uuid; valid boolean; visited uuid[] := '{}';
BEGIN
  WHILE cursor_id IS NOT NULL LOOP
    IF cursor_id = ANY(visited) THEN RETURN false; END IF;
    visited := array_append(visited, cursor_id);
    SELECT c.parent_id, c.is_active AND c.deleted_at IS NULL INTO parent_id, valid
      FROM public.categories c WHERE c.id = cursor_id;
    IF NOT FOUND OR NOT valid THEN RETURN false; END IF;
    cursor_id := parent_id;
  END LOOP;
  RETURN category_id IS NOT NULL;
END $$;


--
-- Name: catalog_product_is_public(uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.catalog_product_is_public(product_id uuid) RETURNS boolean
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO 'pg_catalog', 'public'
    AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.products p
    JOIN public.vendors v ON v.id = p.vendor_id
    JOIN public.provinces province ON province.id = p.origin_province_id AND province.is_active
    JOIN public.regions region ON region.id = province.region_id AND region.is_active
    WHERE p.id = product_id AND p.status = 'PUBLISHED' AND p.deleted_at IS NULL
      AND v.is_active AND v.operational_status = 'READY_FOR_SALE' AND v.deleted_at IS NULL
      AND public.catalog_category_is_public(p.category_id)
      AND EXISTS (SELECT 1 FROM public.product_variants pv WHERE pv.product_id = p.id
        AND pv.is_default AND pv.is_active AND pv.deleted_at IS NULL AND pv.price_minor > 0)
      AND EXISTS (SELECT 1 FROM public.product_certifications pc WHERE pc.product_id = p.id
        AND pc.is_current AND pc.status = 'VERIFIED' AND pc.deleted_at IS NULL
        AND pc.issued_at <= statement_timestamp() AND pc.expires_at > statement_timestamp())
      AND EXISTS (SELECT 1 FROM public.product_images pi JOIN public.media_assets m ON m.id = pi.asset_id
        WHERE pi.product_id = p.id AND pi.deleted_at IS NULL
          AND m.visibility = 'PUBLIC' AND m.status = 'PUBLISHED' AND m.deleted_at IS NULL)
  );
$$;


--
-- Name: deny_non_admin_delete(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.deny_non_admin_delete() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
BEGIN
  IF current_user = 'boilerplate_app'
     AND current_setting('app.access_mode', true) IS DISTINCT FROM 'admin' THEN
    RAISE EXCEPTION 'only admin mode may delete from %', TG_TABLE_NAME
      USING ERRCODE = 'insufficient_privilege';
  END IF;
  RETURN OLD;
END;
$$;


--
-- Name: flash_sale_product_is_public(uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.flash_sale_product_is_public(entry_id uuid) RETURNS boolean
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO 'pg_catalog', 'public'
    AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.flash_sale_products fsp
    JOIN public.flash_sales fs ON fs.id = fsp.flash_sale_id
    JOIN public.product_variants pv ON pv.id = fsp.variant_id
    WHERE fsp.id = entry_id
      AND fsp.deleted_at IS NULL
      AND fsp.price_minor > 0
      AND fs.status = 'PUBLISHED'
      AND fs.deleted_at IS NULL
      AND fs.starts_at <= statement_timestamp()
      AND fs.ends_at > statement_timestamp()
      AND pv.is_active
      AND pv.deleted_at IS NULL
      AND pv.price_minor > fsp.price_minor
      AND public.catalog_product_is_public(pv.product_id)
  );
$$;


--
-- Name: media_assets_vendor_guard(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.media_assets_vendor_guard() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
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


--
-- Name: product_certifications_vendor_guard(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.product_certifications_vendor_guard() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
BEGIN
  IF current_user <> 'boilerplate_app'
     OR current_setting('app.access_mode', true) <> 'vendor' THEN
    RETURN NEW;
  END IF;

  IF TG_OP = 'INSERT' THEN
    IF NEW.status <> 'PENDING'
       OR NEW.is_current
       OR NEW.verified_by_user_id IS NOT NULL
       OR NEW.verified_at IS NOT NULL
       OR NEW.review_note IS NOT NULL THEN
      RAISE EXCEPTION 'a vendor may only declare a certification as a plain PENDING row'
        USING ERRCODE = 'insufficient_privilege';
    END IF;
    RETURN NEW;
  END IF;

  IF NEW.is_current IS DISTINCT FROM OLD.is_current
     OR NEW.verified_by_user_id IS DISTINCT FROM OLD.verified_by_user_id
     OR NEW.verified_at IS DISTINCT FROM OLD.verified_at THEN
    RAISE EXCEPTION 'a vendor may not verify its own certification'
      USING ERRCODE = 'insufficient_privilege';
  END IF;

  IF NEW.status IS DISTINCT FROM OLD.status THEN
    IF NOT (OLD.status = 'NEED_INFO' AND NEW.status = 'PENDING' AND NEW.review_note IS NULL) THEN
      RAISE EXCEPTION 'a vendor may only resubmit a certification from NEED_INFO to PENDING (got % -> %)',
        OLD.status, NEW.status
        USING ERRCODE = 'insufficient_privilege';
    END IF;
  ELSIF NEW.review_note IS DISTINCT FROM OLD.review_note THEN
    RAISE EXCEPTION 'a vendor may not edit the review note'
      USING ERRCODE = 'insufficient_privilege';
  END IF;

  RETURN NEW;
END;
$$;


--
-- Name: product_reviews_vendor_reply_guard(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.product_reviews_vendor_reply_guard() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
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
     OR NEW.moderated_by_user_id IS DISTINCT FROM OLD.moderated_by_user_id
     OR NEW.moderated_at IS DISTINCT FROM OLD.moderated_at
     OR NEW.moderation_reason IS DISTINCT FROM OLD.moderation_reason
     OR NEW.created_at IS DISTINCT FROM OLD.created_at
     OR NEW.deleted_at IS DISTINCT FROM OLD.deleted_at THEN
    RAISE EXCEPTION 'a vendor may only change vendor_reply and vendor_reply_at on a review'
      USING ERRCODE = 'insufficient_privilege';
  END IF;

  RETURN NEW;
END;
$$;


--
-- Name: product_reviews_vendor_write_guard(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.product_reviews_vendor_write_guard() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
BEGIN
  IF current_user <> 'boilerplate_app'
     OR current_setting('app.access_mode', true) <> 'vendor' THEN
    RETURN NEW;
  END IF;

  RAISE EXCEPTION 'a vendor may not insert or delete a product review'
    USING ERRCODE = 'insufficient_privilege';
END;
$$;


--
-- Name: products_vendor_status_guard(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.products_vendor_status_guard() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
BEGIN
  IF current_user <> 'boilerplate_app'
     OR current_setting('app.access_mode', true) <> 'vendor' THEN
    RETURN NEW;
  END IF;

  -- The two transitions a vendor owns: submit for review, and withdraw from
  -- sale. PUBLISHED is the platform's to grant (Functional Spec 2.1) and
  -- ARCHIVED is a soft delete the platform performs, so neither is reachable
  -- from here.
  IF NEW.status IS DISTINCT FROM OLD.status
     AND NOT (OLD.status = 'DRAFT' AND NEW.status = 'PENDING_REVIEW')
     AND NOT (OLD.status = 'PUBLISHED' AND NEW.status = 'DRAFT') THEN
    RAISE EXCEPTION
      'a vendor may only move a product DRAFT -> PENDING_REVIEW or PUBLISHED -> DRAFT (got % -> %)',
      OLD.status, NEW.status
      USING ERRCODE = 'insufficient_privilege';
  END IF;

  -- Clearing it is withdrawing from sale; setting it is claiming a publication
  -- date, which only the platform's publication service may do.
  IF NEW.published_at IS DISTINCT FROM OLD.published_at
     AND NEW.published_at IS NOT NULL THEN
    RAISE EXCEPTION 'a vendor may only clear products.published_at'
      USING ERRCODE = 'insufficient_privilege';
  END IF;

  IF NEW.is_featured IS DISTINCT FROM OLD.is_featured
     OR NEW.featured_sort_order IS DISTINCT FROM OLD.featured_sort_order THEN
    RAISE EXCEPTION 'a vendor may not feature its own product'
      USING ERRCODE = 'insufficient_privilege';
  END IF;

  -- The rejection belongs to the platform. A vendor never writes it, and may
  -- only wipe it as part of resubmitting the product for review.
  IF (NEW.rejection_reason_codes IS DISTINCT FROM OLD.rejection_reason_codes
      OR NEW.rejection_note IS DISTINCT FROM OLD.rejection_note
      OR NEW.rejected_at IS DISTINCT FROM OLD.rejected_at
      OR NEW.rejected_by_user_id IS DISTINCT FROM OLD.rejected_by_user_id)
     AND (NEW.rejection_reason_codes IS NOT NULL
          OR NEW.rejection_note IS NOT NULL
          OR NEW.rejected_at IS NOT NULL
          OR NEW.rejected_by_user_id IS NOT NULL
          OR NOT (OLD.status = 'DRAFT' AND NEW.status = 'PENDING_REVIEW')) THEN
    RAISE EXCEPTION
      'a vendor may not write the rejection of a product, only clear it when resubmitting for review'
      USING ERRCODE = 'insufficient_privilege';
  END IF;

  RETURN NEW;
END;
$$;


--
-- Name: purge_browsing_data(integer); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.purge_browsing_data(batch_size integer) RETURNS TABLE(deleted_interactions integer, deleted_sessions integer)
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'pg_catalog', 'public'
    AS $$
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


--
-- Name: set_homepage_updated_at(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.set_homepage_updated_at() RETURNS trigger
    LANGUAGE plpgsql
    SET search_path TO 'pg_catalog'
    AS $$
BEGIN
  NEW.updated_at := statement_timestamp();
  RETURN NEW;
END;
$$;


--
-- Name: story_is_public(uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.story_is_public(story_id uuid) RETURNS boolean
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO 'pg_catalog', 'public'
    AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.stories s
    JOIN public.media_assets m ON m.id = s.cover_asset_id
    LEFT JOIN public.vendors v ON v.id = s.vendor_id
    LEFT JOIN public.provinces p ON p.id = s.province_id
    WHERE s.id = story_id
      AND s.status = 'PUBLISHED'
      AND s.deleted_at IS NULL
      AND m.visibility = 'PUBLIC'
      AND m.status = 'PUBLISHED'
      AND m.deleted_at IS NULL
      AND (s.vendor_id IS NULL OR (v.is_active = true AND v.operational_status = 'READY_FOR_SALE' AND v.deleted_at IS NULL))
      AND (s.province_id IS NULL OR (p.is_active = true))
  );
$$;


--
-- Name: support_tickets_escalation_guard(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.support_tickets_escalation_guard() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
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


--
-- Name: vendor_applications_review_guard(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.vendor_applications_review_guard() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
BEGIN
  IF current_user <> 'boilerplate_app'
     OR current_setting('app.access_mode', true) = 'admin' THEN
    RETURN NEW;
  END IF;

  IF TG_OP = 'INSERT' THEN
    IF NEW.rejection_reason_code IS NOT NULL
       OR NEW.assigned_reviewer_id IS NOT NULL
       OR NEW.severity IS DISTINCT FROM 'NORMAL'
       OR NEW.review_hold_status IS NOT NULL
       OR NEW.escalated_at IS NOT NULL
       OR NEW.escalated_to IS NOT NULL THEN
      RAISE EXCEPTION 'review columns of vendor_applications are written by the platform only'
        USING ERRCODE = 'insufficient_privilege';
    END IF;
    RETURN NEW;
  END IF;

  IF NEW.rejection_reason_code IS DISTINCT FROM OLD.rejection_reason_code
     OR NEW.assigned_reviewer_id IS DISTINCT FROM OLD.assigned_reviewer_id
     OR NEW.severity IS DISTINCT FROM OLD.severity
     OR NEW.review_hold_status IS DISTINCT FROM OLD.review_hold_status
     OR NEW.escalated_at IS DISTINCT FROM OLD.escalated_at
     OR NEW.escalated_to IS DISTINCT FROM OLD.escalated_to THEN
    RAISE EXCEPTION 'review columns of vendor_applications are written by the platform only'
      USING ERRCODE = 'insufficient_privilege';
  END IF;

  RETURN NEW;
END;
$$;


--
-- Name: vendor_certifications_vendor_guard(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.vendor_certifications_vendor_guard() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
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


--
-- Name: vendor_certifications_vendor_insert_guard(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.vendor_certifications_vendor_insert_guard() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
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


SET default_tablespace = '';

SET default_table_access_method = heap;

--
-- Name: audit_logs; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.audit_logs (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    actor_id uuid,
    vendor_id uuid,
    action text NOT NULL,
    resource_type text NOT NULL,
    resource_id text,
    ip_address text,
    before_state jsonb,
    after_state jsonb,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);

ALTER TABLE ONLY public.audit_logs FORCE ROW LEVEL SECURITY;


--
-- Name: banks; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.banks (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    code text NOT NULL,
    name text NOT NULL,
    short_name text NOT NULL,
    sort_order integer DEFAULT 0 NOT NULL,
    is_active boolean DEFAULT false NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT ck_banks_code CHECK ((length(btrim(code)) > 0)),
    CONSTRAINT ck_banks_name CHECK ((length(btrim(name)) > 0)),
    CONSTRAINT ck_banks_short_name CHECK ((length(btrim(short_name)) > 0)),
    CONSTRAINT ck_banks_sort_order CHECK ((sort_order >= 0))
);

ALTER TABLE ONLY public.banks FORCE ROW LEVEL SECURITY;


--
-- Name: banners; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.banners (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    title text NOT NULL,
    description text DEFAULT ''::text NOT NULL,
    desktop_asset_id uuid NOT NULL,
    mobile_asset_id uuid,
    cta_label text,
    target_type text,
    target_value jsonb,
    placement text DEFAULT 'HOME_HERO'::text NOT NULL,
    starts_at timestamp with time zone NOT NULL,
    ends_at timestamp with time zone,
    sort_order integer DEFAULT 0 NOT NULL,
    status text DEFAULT 'DRAFT'::text NOT NULL,
    published_at timestamp with time zone,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    deleted_at timestamp with time zone,
    CONSTRAINT ck_banners_cta CHECK ((((cta_label IS NULL) AND (target_type IS NULL) AND (target_value IS NULL)) OR ((cta_label IS NOT NULL) AND (length(btrim(cta_label)) > 0) AND (target_type IS NOT NULL) AND (target_type = ANY (ARRAY['PRODUCT'::text, 'VENDOR'::text, 'STORY'::text, 'CATEGORY'::text, 'CATALOG'::text])) AND (target_value IS NOT NULL) AND (jsonb_typeof(target_value) = 'object'::text)))),
    CONSTRAINT ck_banners_deleted_status CHECK (((deleted_at IS NULL) OR (status = 'ARCHIVED'::text))),
    CONSTRAINT ck_banners_placement CHECK ((placement = 'HOME_HERO'::text)),
    CONSTRAINT ck_banners_published_at CHECK (((status <> 'PUBLISHED'::text) OR (published_at IS NOT NULL))),
    CONSTRAINT ck_banners_schedule CHECK (((ends_at IS NULL) OR (ends_at > starts_at))),
    CONSTRAINT ck_banners_sort_order CHECK ((sort_order >= 0)),
    CONSTRAINT ck_banners_status CHECK ((status = ANY (ARRAY['DRAFT'::text, 'PUBLISHED'::text, 'ARCHIVED'::text]))),
    CONSTRAINT ck_banners_title CHECK ((length(btrim(title)) > 0))
);

ALTER TABLE ONLY public.banners FORCE ROW LEVEL SECURITY;


--
-- Name: browsing_sessions; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.browsing_sessions (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    token_hash text NOT NULL,
    expires_at timestamp with time zone NOT NULL,
    revoked_at timestamp with time zone,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT ck_browsing_sessions_expiry_after_created CHECK ((expires_at > created_at)),
    CONSTRAINT ck_browsing_sessions_revoked_after_created CHECK (((revoked_at IS NULL) OR (revoked_at >= created_at))),
    CONSTRAINT ck_browsing_sessions_token_hash CHECK ((token_hash ~ '^[0-9a-f]{64}$'::text)),
    CONSTRAINT ck_browsing_sessions_ttl_max CHECK ((expires_at <= (created_at + '30 days'::interval)))
);

ALTER TABLE ONLY public.browsing_sessions FORCE ROW LEVEL SECURITY;


--
-- Name: carrier_call_logs; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.carrier_call_logs (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    shipment_id uuid NOT NULL,
    rto_assessment_id uuid,
    carrier_code text NOT NULL,
    source text DEFAULT 'MOCK_CARRIER'::text NOT NULL,
    called_at timestamp with time zone NOT NULL,
    outcome text NOT NULL,
    duration_seconds integer DEFAULT 0 NOT NULL,
    note text,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT ck_carrier_call_logs_carrier_code CHECK ((length(btrim(carrier_code)) > 0)),
    CONSTRAINT ck_carrier_call_logs_duration CHECK ((duration_seconds >= 0)),
    CONSTRAINT ck_carrier_call_logs_outcome CHECK ((outcome = ANY (ARRAY['ANSWERED'::text, 'NO_ANSWER'::text, 'CUSTOMER_REFUSED'::text, 'WRONG_ADDRESS'::text, 'RESCHEDULED'::text, 'UNREACHABLE'::text, 'OTHER'::text]))),
    CONSTRAINT ck_carrier_call_logs_source CHECK ((source = ANY (ARRAY['MOCK_CARRIER'::text, 'CARRIER_API'::text, 'MANUAL'::text])))
);

ALTER TABLE ONLY public.carrier_call_logs FORCE ROW LEVEL SECURITY;


--
-- Name: carrier_reconciliations; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.carrier_reconciliations (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    reconciliation_code text NOT NULL,
    carrier_code text NOT NULL,
    total_shipments_count integer DEFAULT 0 NOT NULL,
    total_cod_collected_minor bigint DEFAULT 0 NOT NULL,
    total_shipping_fee_deducted_minor bigint DEFAULT 0 NOT NULL,
    net_expected_payout_minor bigint DEFAULT 0 NOT NULL,
    actual_received_amount_minor bigint DEFAULT 0 NOT NULL,
    discrepancy_amount_minor bigint DEFAULT 0 NOT NULL,
    status text DEFAULT 'DRAFT'::text NOT NULL,
    bank_transfer_reference text,
    settled_at timestamp with time zone,
    notes text,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT ck_carrier_reconciliations_code CHECK ((length(btrim(reconciliation_code)) > 0)),
    CONSTRAINT ck_carrier_reconciliations_status CHECK ((status = ANY (ARRAY['DRAFT'::text, 'MATCHED'::text, 'DISCREPANCY'::text, 'SETTLED'::text])))
);

ALTER TABLE ONLY public.carrier_reconciliations FORCE ROW LEVEL SECURITY;


--
-- Name: cart_items; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.cart_items (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    cart_id uuid NOT NULL,
    product_id uuid NOT NULL,
    variant_id uuid NOT NULL,
    vendor_id uuid NOT NULL,
    quantity integer DEFAULT 1 NOT NULL,
    is_selected boolean DEFAULT true NOT NULL,
    unit_price_snapshot_minor bigint NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT ck_cart_items_price_snapshot CHECK ((unit_price_snapshot_minor >= 0)),
    CONSTRAINT ck_cart_items_quantity CHECK (((quantity >= 1) AND (quantity <= 999)))
);

ALTER TABLE ONLY public.cart_items FORCE ROW LEVEL SECURITY;


--
-- Name: cart_vendor_vouchers; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.cart_vendor_vouchers (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    cart_id uuid NOT NULL,
    vendor_id uuid NOT NULL,
    vendor_voucher_id uuid NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);

ALTER TABLE ONLY public.cart_vendor_vouchers FORCE ROW LEVEL SECURITY;


--
-- Name: carts; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.carts (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    user_id uuid,
    browsing_session_id uuid,
    selected_address_id uuid,
    applied_platform_voucher_id uuid,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT ck_carts_owner_present CHECK (((user_id IS NOT NULL) OR (browsing_session_id IS NOT NULL)))
);

ALTER TABLE ONLY public.carts FORCE ROW LEVEL SECURITY;


--
-- Name: categories; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.categories (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    name text NOT NULL,
    slug text NOT NULL,
    parent_id uuid,
    image_asset_id uuid,
    sort_order integer DEFAULT 0 NOT NULL,
    is_active boolean DEFAULT false NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    deleted_at timestamp with time zone,
    CONSTRAINT ck_categories_name CHECK ((length(btrim(name)) > 0)),
    CONSTRAINT ck_categories_not_self_parent CHECK (((parent_id IS NULL) OR (parent_id <> id))),
    CONSTRAINT ck_categories_slug CHECK ((slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'::text)),
    CONSTRAINT ck_categories_sort_order CHECK ((sort_order >= 0))
);

ALTER TABLE ONLY public.categories FORCE ROW LEVEL SECURITY;


--
-- Name: chat_conversations; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.chat_conversations (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    customer_id uuid NOT NULL,
    vendor_id uuid NOT NULL,
    last_product_id uuid,
    last_message_preview text DEFAULT ''::text NOT NULL,
    last_message_at timestamp with time zone DEFAULT now() NOT NULL,
    customer_unread_count integer DEFAULT 0 NOT NULL,
    vendor_unread_count integer DEFAULT 0 NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT ck_chat_conversations_customer_unread CHECK ((customer_unread_count >= 0)),
    CONSTRAINT ck_chat_conversations_vendor_unread CHECK ((vendor_unread_count >= 0))
);

ALTER TABLE ONLY public.chat_conversations FORCE ROW LEVEL SECURITY;


--
-- Name: chat_messages; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.chat_messages (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    conversation_id uuid NOT NULL,
    sender_role text NOT NULL,
    sender_user_id uuid NOT NULL,
    message_type text DEFAULT 'TEXT'::text NOT NULL,
    content text,
    sticker_id text,
    media_urls jsonb DEFAULT '[]'::jsonb NOT NULL,
    product_payload jsonb,
    order_code_ref text,
    is_read boolean DEFAULT false NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    reactions jsonb DEFAULT '[]'::jsonb NOT NULL,
    CONSTRAINT ck_chat_messages_message_type CHECK ((message_type = ANY (ARRAY['TEXT'::text, 'IMAGE'::text, 'STICKER'::text, 'PRODUCT_CARD'::text]))),
    CONSTRAINT ck_chat_messages_sender_role CHECK ((sender_role = ANY (ARRAY['CUSTOMER'::text, 'VENDOR'::text])))
);

ALTER TABLE ONLY public.chat_messages FORCE ROW LEVEL SECURITY;


--
-- Name: dispute_evidence; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.dispute_evidence (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    dispute_id uuid NOT NULL,
    kind text NOT NULL,
    submitted_by_side text NOT NULL,
    submitted_by_user_id uuid,
    media_asset_id uuid,
    external_url text,
    caption text,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT ck_dispute_evidence_kind CHECK ((kind = ANY (ARRAY['PRODUCT_PHOTO'::text, 'PACKAGING_PHOTO'::text, 'EXPIRY_LABEL'::text, 'UNBOXING_VIDEO'::text, 'CHAT_SCREENSHOT'::text, 'OTHER'::text]))),
    CONSTRAINT ck_dispute_evidence_side CHECK ((submitted_by_side = ANY (ARRAY['BUYER'::text, 'VENDOR'::text, 'PLATFORM'::text]))),
    CONSTRAINT ck_dispute_evidence_source CHECK (((media_asset_id IS NULL) <> (external_url IS NULL))),
    CONSTRAINT ck_dispute_evidence_url CHECK (((external_url IS NULL) OR (external_url ~ '^https?://'::text)))
);

ALTER TABLE ONLY public.dispute_evidence FORCE ROW LEVEL SECURITY;


--
-- Name: disputes; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.disputes (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    dispute_code text NOT NULL,
    sub_order_id uuid NOT NULL,
    vendor_id uuid NOT NULL,
    buyer_id uuid NOT NULL,
    refund_id uuid,
    status text DEFAULT 'PENDING'::text NOT NULL,
    reason_code text NOT NULL,
    description text,
    claimed_amount_minor bigint NOT NULL,
    approved_amount_minor bigint,
    currency_code character(3) DEFAULT 'VND'::bpchar NOT NULL,
    is_fast_track boolean DEFAULT false NOT NULL,
    is_near_expiry_exception boolean DEFAULT false NOT NULL,
    auto_resolve_at timestamp with time zone,
    return_shipment_id uuid,
    decided_at timestamp with time zone,
    decided_by_actor text,
    decided_by_user_id uuid,
    decision_note text,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    decide_by_at timestamp with time zone,
    retrieval_pick_by_at timestamp with time zone,
    vendor_review_by_at timestamp with time zone,
    CONSTRAINT ck_disputes_amounts CHECK (((claimed_amount_minor > 0) AND ((approved_amount_minor IS NULL) OR ((approved_amount_minor >= 0) AND (approved_amount_minor <= claimed_amount_minor))))),
    CONSTRAINT ck_disputes_approved_amount CHECK (((status <> ALL (ARRAY['APPROVED_NO_RETURN'::text, 'APPROVED_WITH_RETURN'::text, 'RETRIEVING'::text])) OR (approved_amount_minor IS NOT NULL))),
    CONSTRAINT ck_disputes_code CHECK ((length(btrim(dispute_code)) > 0)),
    CONSTRAINT ck_disputes_decision CHECK ((((status = 'PENDING'::text) = (decided_at IS NULL)) AND ((decided_at IS NULL) = (decided_by_actor IS NULL)) AND ((decided_by_actor IS NULL) OR (decided_by_actor = ANY (ARRAY['USER'::text, 'SYSTEM_CRON'::text]))) AND ((NOT (decided_by_actor IS DISTINCT FROM 'USER'::text)) = (decided_by_user_id IS NOT NULL)))),
    CONSTRAINT ck_disputes_fast_track CHECK (((NOT is_fast_track) OR (auto_resolve_at IS NOT NULL))),
    CONSTRAINT ck_disputes_reason_code CHECK ((reason_code = ANY (ARRAY['QUALITY_ISSUE'::text, 'DAMAGED'::text, 'WRONG_ITEM'::text, 'MISSING_ITEM'::text, 'NEAR_EXPIRY'::text, 'OTHER'::text]))),
    CONSTRAINT ck_disputes_rejection_note CHECK (((status <> 'REJECTED'::text) OR (length(btrim(COALESCE(decision_note, ''::text))) > 0))),
    CONSTRAINT ck_disputes_retrieving_shipment CHECK (((status <> 'RETRIEVING'::text) OR (return_shipment_id IS NOT NULL))),
    CONSTRAINT ck_disputes_status CHECK ((status = ANY (ARRAY['PENDING'::text, 'APPROVED_NO_RETURN'::text, 'APPROVED_WITH_RETURN'::text, 'RETRIEVING'::text, 'REJECTED'::text])))
);

ALTER TABLE ONLY public.disputes FORCE ROW LEVEL SECURITY;


--
-- Name: financial_ledger_entries; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.financial_ledger_entries (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    sequence_no bigint NOT NULL,
    transaction_ref text NOT NULL,
    entry_type text NOT NULL,
    direction text NOT NULL,
    account_bucket text NOT NULL,
    amount_minor bigint NOT NULL,
    balance_before_minor bigint NOT NULL,
    balance_after_minor bigint NOT NULL,
    currency text DEFAULT 'VND'::text NOT NULL,
    order_id uuid,
    sub_order_id uuid,
    payment_id uuid,
    refund_id uuid,
    vendor_id uuid,
    buyer_id uuid,
    webhook_event_id uuid,
    provider text,
    provider_txn_id text,
    bank_reference_code text,
    counterparty_snapshot jsonb,
    description text NOT NULL,
    dedupe_key text NOT NULL,
    prev_entry_hash text NOT NULL,
    entry_hash text NOT NULL,
    occurred_at timestamp with time zone DEFAULT now() NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT ck_financial_ledger_amount_positive CHECK ((amount_minor > 0)),
    CONSTRAINT ck_financial_ledger_bucket CHECK ((account_bucket = ANY (ARRAY['PLATFORM_ESCROW'::text, 'VENDOR_PAYABLE'::text, 'PLATFORM_REVENUE'::text, 'PLATFORM_PROMOTION_EXPENSE'::text, 'PLATFORM_SHIPPING_CLEARING'::text, 'CUSTOMER_REFUND'::text, 'CARRIER_RECEIVABLE'::text, 'COD_CLEARING'::text, 'PLATFORM_BANK'::text]))),
    CONSTRAINT ck_financial_ledger_direction CHECK ((direction = ANY (ARRAY['CREDIT'::text, 'DEBIT'::text]))),
    CONSTRAINT ck_financial_ledger_entry_type CHECK ((entry_type = ANY (ARRAY['PAYMENT_IN_ESCROW'::text, 'ESCROW_RELEASE_TO_VENDOR'::text, 'PLATFORM_COMMISSION'::text, 'VOUCHER_SUBSIDY'::text, 'SHIPPING_CLEARING'::text, 'REFUND_OUT'::text, 'PAYOUT_OUT'::text, 'COD_COLLECTED_BY_CARRIER'::text, 'CARRIER_RECONCILIATION_SETTLED'::text, 'COD_ESCROW_ALLOCATED'::text])))
);

ALTER TABLE ONLY public.financial_ledger_entries FORCE ROW LEVEL SECURITY;


--
-- Name: financial_ledger_entries_sequence_no_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.financial_ledger_entries_sequence_no_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: financial_ledger_entries_sequence_no_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.financial_ledger_entries_sequence_no_seq OWNED BY public.financial_ledger_entries.sequence_no;


--
-- Name: flash_sale_products; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.flash_sale_products (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    flash_sale_id uuid NOT NULL,
    variant_id uuid NOT NULL,
    price_minor bigint NOT NULL,
    currency_code character(3) DEFAULT 'VND'::bpchar NOT NULL,
    sort_order integer DEFAULT 0 NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    deleted_at timestamp with time zone,
    CONSTRAINT ck_flash_sale_products_currency CHECK ((currency_code = 'VND'::bpchar)),
    CONSTRAINT ck_flash_sale_products_price CHECK (((price_minor > 0) AND (price_minor <= '9007199254740991'::bigint))),
    CONSTRAINT ck_flash_sale_products_sort_order CHECK ((sort_order >= 0))
);

ALTER TABLE ONLY public.flash_sale_products FORCE ROW LEVEL SECURITY;


--
-- Name: flash_sales; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.flash_sales (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    name text NOT NULL,
    slug text NOT NULL,
    starts_at timestamp with time zone NOT NULL,
    ends_at timestamp with time zone NOT NULL,
    status text DEFAULT 'DRAFT'::text NOT NULL,
    published_at timestamp with time zone,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    deleted_at timestamp with time zone,
    CONSTRAINT ck_flash_sales_deleted_status CHECK (((deleted_at IS NULL) OR (status = 'ARCHIVED'::text))),
    CONSTRAINT ck_flash_sales_name CHECK ((length(btrim(name)) > 0)),
    CONSTRAINT ck_flash_sales_published_at CHECK (((status <> 'PUBLISHED'::text) OR (published_at IS NOT NULL))),
    CONSTRAINT ck_flash_sales_schedule CHECK ((ends_at > starts_at)),
    CONSTRAINT ck_flash_sales_slug CHECK ((slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'::text)),
    CONSTRAINT ck_flash_sales_status CHECK ((status = ANY (ARRAY['DRAFT'::text, 'PUBLISHED'::text, 'ARCHIVED'::text])))
);

ALTER TABLE ONLY public.flash_sales FORCE ROW LEVEL SECURITY;


--
-- Name: home_section_products; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.home_section_products (
    section_id uuid NOT NULL,
    product_id uuid NOT NULL,
    sort_order integer DEFAULT 0 NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT ck_home_section_products_sort_order CHECK ((sort_order >= 0))
);

ALTER TABLE ONLY public.home_section_products FORCE ROW LEVEL SECURITY;


--
-- Name: home_sections; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.home_sections (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    title text NOT NULL,
    display_type text NOT NULL,
    max_items integer NOT NULL,
    selection_mode text DEFAULT 'MANUAL'::text NOT NULL,
    sort_order integer DEFAULT 0 NOT NULL,
    is_published boolean DEFAULT false NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT ck_home_sections_display_type CHECK ((display_type = ANY (ARRAY['CAROUSEL'::text, 'FLASH_SALE'::text, 'BRAND_LIST'::text]))),
    CONSTRAINT ck_home_sections_max_items CHECK (((max_items >= 1) AND (max_items <= 50))),
    CONSTRAINT ck_home_sections_selection_mode CHECK ((selection_mode = 'MANUAL'::text)),
    CONSTRAINT ck_home_sections_sort_order CHECK ((sort_order >= 0)),
    CONSTRAINT ck_home_sections_title CHECK ((length(btrim(title)) > 0))
);

ALTER TABLE ONLY public.home_sections FORCE ROW LEVEL SECURITY;


--
-- Name: media_assets; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.media_assets (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    storage_key text NOT NULL,
    original_file_name text NOT NULL,
    mime_type text NOT NULL,
    size_bytes bigint NOT NULL,
    width integer,
    height integer,
    visibility text DEFAULT 'PRIVATE'::text NOT NULL,
    status text DEFAULT 'PENDING'::text NOT NULL,
    created_by_user_id uuid NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    deleted_at timestamp with time zone,
    vendor_id uuid,
    CONSTRAINT ck_media_assets_dimensions CHECK ((((width IS NULL) AND (height IS NULL)) OR ((width IS NOT NULL) AND (height IS NOT NULL) AND (width > 0) AND (height > 0)))),
    CONSTRAINT ck_media_assets_published_image CHECK (((status <> 'PUBLISHED'::text) OR ((visibility = 'PUBLIC'::text) AND (mime_type ~~ 'image/%'::text) AND (width IS NOT NULL) AND (height IS NOT NULL)))),
    CONSTRAINT ck_media_assets_size_bytes CHECK (((size_bytes > 0) AND (size_bytes <= '9007199254740991'::bigint))),
    CONSTRAINT ck_media_assets_status CHECK ((status = ANY (ARRAY['PENDING'::text, 'VERIFIED'::text, 'PUBLISHED'::text, 'REJECTED'::text]))),
    CONSTRAINT ck_media_assets_storage_key CHECK ((length(btrim(storage_key)) > 0)),
    CONSTRAINT ck_media_assets_visibility CHECK ((visibility = ANY (ARRAY['PRIVATE'::text, 'PUBLIC'::text])))
);

ALTER TABLE ONLY public.media_assets FORCE ROW LEVEL SECURITY;


--
-- Name: order_items; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.order_items (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    order_id uuid NOT NULL,
    sub_order_id uuid NOT NULL,
    vendor_id uuid NOT NULL,
    buyer_id uuid NOT NULL,
    product_id uuid NOT NULL,
    variant_id uuid NOT NULL,
    product_name_snapshot text NOT NULL,
    product_slug_snapshot text NOT NULL,
    variant_name_snapshot text NOT NULL,
    sku_snapshot text NOT NULL,
    unit_label_snapshot text NOT NULL,
    thumbnail_url_snapshot text,
    ocop_star_rating_snapshot integer,
    ocop_certificate_no_snapshot text,
    weight_grams_snapshot integer DEFAULT 500 NOT NULL,
    unit_price_minor bigint NOT NULL,
    original_unit_price_minor bigint NOT NULL,
    is_flash_sale_applied boolean DEFAULT false NOT NULL,
    quantity integer NOT NULL,
    line_total_minor bigint NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT ck_order_items_prices_non_negative CHECK (((unit_price_minor >= 0) AND (original_unit_price_minor >= 0) AND (line_total_minor >= 0))),
    CONSTRAINT ck_order_items_quantity_positive CHECK ((quantity > 0))
);

ALTER TABLE ONLY public.order_items FORCE ROW LEVEL SECURITY;


--
-- Name: order_state_history; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.order_state_history (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    order_id uuid NOT NULL,
    sub_order_id uuid,
    vendor_id uuid,
    buyer_id uuid NOT NULL,
    entity_type text NOT NULL,
    from_status text,
    to_status text NOT NULL,
    actor_type text NOT NULL,
    actor_id uuid,
    ip_address text,
    user_agent text,
    reason text,
    metadata jsonb,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT ck_order_state_history_actor_type CHECK ((actor_type = ANY (ARRAY['BUYER'::text, 'VENDOR'::text, 'ADMIN'::text, 'SYSTEM_WEBHOOK'::text, 'SYSTEM_CRON'::text]))),
    CONSTRAINT ck_order_state_history_entity_type CHECK ((entity_type = ANY (ARRAY['MASTER_ORDER'::text, 'SUB_ORDER'::text, 'PAYMENT'::text, 'ESCROW'::text])))
);

ALTER TABLE ONLY public.order_state_history FORCE ROW LEVEL SECURITY;


--
-- Name: orders; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.orders (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    order_code text NOT NULL,
    numeric_order_code bigint NOT NULL,
    buyer_id uuid NOT NULL,
    cart_id uuid,
    idempotency_key text NOT NULL,
    status text DEFAULT 'PENDING_PAYMENT'::text NOT NULL,
    selected_payment_method text NOT NULL,
    merchandise_subtotal_minor bigint DEFAULT 0 NOT NULL,
    shipping_total_minor bigint DEFAULT 0 NOT NULL,
    vendor_discount_total_minor bigint DEFAULT 0 NOT NULL,
    platform_discount_total_minor bigint DEFAULT 0 NOT NULL,
    shipping_discount_total_minor bigint DEFAULT 0 NOT NULL,
    total_discount_minor bigint DEFAULT 0 NOT NULL,
    grand_total_minor bigint NOT NULL,
    currency text DEFAULT 'VND'::text NOT NULL,
    applied_platform_voucher_id uuid,
    applied_platform_voucher_code_snapshot text,
    delivery_address_snapshot jsonb NOT NULL,
    buyer_note text,
    expires_at timestamp with time zone NOT NULL,
    paid_at timestamp with time zone,
    cancelled_at timestamp with time zone,
    cancel_reason text,
    completed_at timestamp with time zone,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT ck_orders_amounts_non_negative CHECK (((merchandise_subtotal_minor >= 0) AND (shipping_total_minor >= 0) AND (total_discount_minor >= 0) AND (grand_total_minor >= 0))),
    CONSTRAINT ck_orders_currency_vnd CHECK ((currency = 'VND'::text)),
    CONSTRAINT ck_orders_payment_method CHECK ((selected_payment_method = ANY (ARRAY['VIETQR'::text, 'VNPAY'::text, 'MOMO'::text, 'ZALOPAY'::text, 'COD'::text]))),
    CONSTRAINT ck_orders_status CHECK ((status = ANY (ARRAY['PENDING_PAYMENT'::text, 'PAID'::text, 'PROCESSING'::text, 'PARTIALLY_COMPLETED'::text, 'COMPLETED'::text, 'CANCELLED'::text, 'REFUNDED'::text])))
);

ALTER TABLE ONLY public.orders FORCE ROW LEVEL SECURITY;


--
-- Name: outbox_events; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.outbox_events (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    event_type text NOT NULL,
    aggregate_type text NOT NULL,
    aggregate_id uuid NOT NULL,
    dedupe_key text NOT NULL,
    payload jsonb NOT NULL,
    status text DEFAULT 'PENDING'::text NOT NULL,
    attempts integer DEFAULT 0 NOT NULL,
    max_attempts integer DEFAULT 5 NOT NULL,
    next_retry_at timestamp with time zone DEFAULT now() NOT NULL,
    last_error text,
    processed_at timestamp with time zone,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT ck_outbox_events_attempts_non_negative CHECK (((attempts >= 0) AND (max_attempts > 0))),
    CONSTRAINT ck_outbox_events_status CHECK ((status = ANY (ARRAY['PENDING'::text, 'PROCESSING'::text, 'PROCESSED'::text, 'FAILED'::text])))
);

ALTER TABLE ONLY public.outbox_events FORCE ROW LEVEL SECURITY;


--
-- Name: payments; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.payments (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    order_id uuid NOT NULL,
    buyer_id uuid NOT NULL,
    numeric_payment_code bigint NOT NULL,
    method text NOT NULL,
    provider text NOT NULL,
    amount_minor bigint NOT NULL,
    currency text DEFAULT 'VND'::text NOT NULL,
    status text DEFAULT 'PENDING'::text NOT NULL,
    provider_txn_id text,
    qr_payload text,
    qr_image_url text,
    redirect_url text,
    bank_transfer_snapshot jsonb,
    statement_counterparty jsonb,
    raw_init_response jsonb,
    failure_reason text,
    expires_at timestamp with time zone NOT NULL,
    paid_at timestamp with time zone,
    cancelled_at timestamp with time zone,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT ck_payments_amount_positive CHECK ((amount_minor >= 0)),
    CONSTRAINT ck_payments_method CHECK ((method = ANY (ARRAY['VIETQR'::text, 'VNPAY'::text, 'MOMO'::text, 'ZALOPAY'::text]))),
    CONSTRAINT ck_payments_provider CHECK ((provider = ANY (ARRAY['PAYOS'::text, 'VNPAY'::text, 'MOMO'::text, 'ZALOPAY'::text]))),
    CONSTRAINT ck_payments_status CHECK ((status = ANY (ARRAY['PENDING'::text, 'SUCCEEDED'::text, 'FAILED'::text, 'EXPIRED'::text, 'CANCELLED'::text])))
);

ALTER TABLE ONLY public.payments FORCE ROW LEVEL SECURITY;


--
-- Name: payout_batches; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.payout_batches (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    batch_code text NOT NULL,
    period_start date NOT NULL,
    period_end date NOT NULL,
    status text DEFAULT 'DRAFT'::text NOT NULL,
    item_count integer DEFAULT 0 NOT NULL,
    total_net_minor bigint DEFAULT 0 NOT NULL,
    currency_code character(3) DEFAULT 'VND'::bpchar NOT NULL,
    locked_at timestamp with time zone,
    locked_by_user_id uuid,
    approved_at timestamp with time zone,
    approved_by_user_id uuid,
    paid_at timestamp with time zone,
    note text,
    created_by_user_id uuid NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT ck_payout_batches_approval_actor CHECK (((approved_at IS NULL) = (approved_by_user_id IS NULL))),
    CONSTRAINT ck_payout_batches_approved_locked CHECK (((status <> ALL (ARRAY['APPROVED'::text, 'PAID'::text])) OR ((approved_at IS NOT NULL) AND (locked_at IS NOT NULL)))),
    CONSTRAINT ck_payout_batches_code CHECK ((length(btrim(batch_code)) > 0)),
    CONSTRAINT ck_payout_batches_lock_actor CHECK (((locked_at IS NULL) = (locked_by_user_id IS NULL))),
    CONSTRAINT ck_payout_batches_paid CHECK (((status = 'PAID'::text) = (paid_at IS NOT NULL))),
    CONSTRAINT ck_payout_batches_period CHECK ((period_end >= period_start)),
    CONSTRAINT ck_payout_batches_status CHECK ((status = ANY (ARRAY['DRAFT'::text, 'PENDING_APPROVAL'::text, 'APPROVED'::text, 'PAID'::text, 'CANCELLED'::text]))),
    CONSTRAINT ck_payout_batches_totals CHECK (((item_count >= 0) AND (total_net_minor >= 0)))
);

ALTER TABLE ONLY public.payout_batches FORCE ROW LEVEL SECURITY;


--
-- Name: payout_item_sub_orders; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.payout_item_sub_orders (
    payout_item_id uuid NOT NULL,
    sub_order_id uuid NOT NULL,
    vendor_id uuid NOT NULL,
    net_amount_minor bigint NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT ck_payout_item_sub_orders_amount CHECK ((net_amount_minor >= 0))
);

ALTER TABLE ONLY public.payout_item_sub_orders FORCE ROW LEVEL SECURITY;


--
-- Name: payout_items; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.payout_items (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    batch_id uuid NOT NULL,
    vendor_id uuid NOT NULL,
    status text DEFAULT 'PENDING'::text NOT NULL,
    order_count integer DEFAULT 0 NOT NULL,
    gross_amount_minor bigint NOT NULL,
    commission_amount_minor bigint DEFAULT 0 NOT NULL,
    deduction_amount_minor bigint DEFAULT 0 NOT NULL,
    net_amount_minor bigint NOT NULL,
    currency_code character(3) DEFAULT 'VND'::bpchar NOT NULL,
    source_application_id uuid,
    beneficiary_bank_code text,
    beneficiary_bank_name text,
    beneficiary_account_number text,
    beneficiary_account_holder text,
    payment_order_code text,
    approved_at timestamp with time zone,
    approved_by_user_id uuid,
    paid_at timestamp with time zone,
    note text,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT ck_payout_items_amounts CHECK (((order_count >= 0) AND (gross_amount_minor >= 0) AND (commission_amount_minor >= 0) AND (deduction_amount_minor >= 0) AND (net_amount_minor >= 0) AND (net_amount_minor = ((gross_amount_minor - commission_amount_minor) - deduction_amount_minor)))),
    CONSTRAINT ck_payout_items_approval_actor CHECK (((approved_at IS NULL) = (approved_by_user_id IS NULL))),
    CONSTRAINT ck_payout_items_approved CHECK (((status <> ALL (ARRAY['APPROVED'::text, 'PAID'::text])) OR ((approved_at IS NOT NULL) AND (beneficiary_bank_code IS NOT NULL) AND (beneficiary_account_number IS NOT NULL) AND (beneficiary_account_holder IS NOT NULL)))),
    CONSTRAINT ck_payout_items_paid CHECK (((status = 'PAID'::text) = (paid_at IS NOT NULL))),
    CONSTRAINT ck_payout_items_paid_order CHECK (((status <> 'PAID'::text) OR (payment_order_code IS NOT NULL))),
    CONSTRAINT ck_payout_items_status CHECK ((status = ANY (ARRAY['PENDING'::text, 'APPROVED'::text, 'PAID'::text, 'FAILED'::text, 'ON_HOLD'::text])))
);

ALTER TABLE ONLY public.payout_items FORCE ROW LEVEL SECURITY;


--
-- Name: platform_promotion_budgets; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.platform_promotion_budgets (
    month date NOT NULL,
    amount_minor bigint NOT NULL,
    updated_by_user_id uuid NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT ck_platform_promotion_budgets_amount_non_negative CHECK ((amount_minor >= 0)),
    CONSTRAINT ck_platform_promotion_budgets_month_start CHECK ((month = (date_trunc('month'::text, (month)::timestamp with time zone))::date))
);

ALTER TABLE ONLY public.platform_promotion_budgets FORCE ROW LEVEL SECURITY;


--
-- Name: platform_vouchers; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.platform_vouchers (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    code text NOT NULL,
    title text NOT NULL,
    description text,
    voucher_scope text DEFAULT 'ORDER_DISCOUNT'::text NOT NULL,
    discount_type text DEFAULT 'FIXED_AMOUNT'::text NOT NULL,
    discount_value integer NOT NULL,
    min_order_value_minor bigint DEFAULT 0 NOT NULL,
    max_discount_minor bigint,
    usage_limit integer,
    used_count integer DEFAULT 0 NOT NULL,
    starts_at timestamp with time zone DEFAULT now() NOT NULL,
    expires_at timestamp with time zone NOT NULL,
    is_active boolean DEFAULT true NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    deleted_at timestamp with time zone,
    CONSTRAINT ck_platform_vouchers_discount_type CHECK ((discount_type = ANY (ARRAY['PERCENTAGE'::text, 'FIXED_AMOUNT'::text]))),
    CONSTRAINT ck_platform_vouchers_discount_value CHECK ((discount_value > 0)),
    CONSTRAINT ck_platform_vouchers_min_order CHECK ((min_order_value_minor >= 0)),
    CONSTRAINT ck_platform_vouchers_scope CHECK ((voucher_scope = ANY (ARRAY['ORDER_DISCOUNT'::text, 'SHIPPING_DISCOUNT'::text]))),
    CONSTRAINT ck_platform_vouchers_used_count CHECK ((used_count >= 0)),
    CONSTRAINT ck_platform_vouchers_validity_window CHECK ((expires_at > starts_at))
);

ALTER TABLE ONLY public.platform_vouchers FORCE ROW LEVEL SECURITY;


--
-- Name: product_certifications; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.product_certifications (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    product_id uuid NOT NULL,
    vendor_id uuid NOT NULL,
    star_rating integer NOT NULL,
    certificate_number text NOT NULL,
    issuing_authority text NOT NULL,
    issued_at timestamp with time zone NOT NULL,
    expires_at timestamp with time zone NOT NULL,
    document_asset_id uuid NOT NULL,
    status text DEFAULT 'PENDING'::text NOT NULL,
    is_current boolean DEFAULT false NOT NULL,
    verified_by_user_id uuid,
    verified_at timestamp with time zone,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    deleted_at timestamp with time zone,
    renews_certification_id uuid,
    review_note text,
    CONSTRAINT ck_product_certifications_authority CHECK ((length(btrim(issuing_authority)) > 0)),
    CONSTRAINT ck_product_certifications_current CHECK (((NOT is_current) OR ((status = 'VERIFIED'::text) AND (deleted_at IS NULL)))),
    CONSTRAINT ck_product_certifications_dates CHECK ((expires_at > issued_at)),
    CONSTRAINT ck_product_certifications_need_info_note CHECK (((status <> 'NEED_INFO'::text) OR (length(btrim(COALESCE(review_note, ''::text))) > 0))),
    CONSTRAINT ck_product_certifications_number CHECK ((length(btrim(certificate_number)) > 0)),
    CONSTRAINT ck_product_certifications_renews_self CHECK (((renews_certification_id IS NULL) OR (renews_certification_id <> id))),
    CONSTRAINT ck_product_certifications_star_rating CHECK ((star_rating = ANY (ARRAY[3, 4, 5]))),
    CONSTRAINT ck_product_certifications_status CHECK ((status = ANY (ARRAY['PENDING'::text, 'NEED_INFO'::text, 'VERIFIED'::text, 'REVOKED'::text]))),
    CONSTRAINT ck_product_certifications_verification CHECK ((((status = ANY (ARRAY['PENDING'::text, 'NEED_INFO'::text])) AND (verified_by_user_id IS NULL) AND (verified_at IS NULL)) OR ((status = ANY (ARRAY['VERIFIED'::text, 'REVOKED'::text])) AND (verified_by_user_id IS NOT NULL) AND (verified_at IS NOT NULL))))
);

ALTER TABLE ONLY public.product_certifications FORCE ROW LEVEL SECURITY;


--
-- Name: product_images; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.product_images (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    product_id uuid NOT NULL,
    asset_id uuid NOT NULL,
    alt_text text,
    sort_order integer DEFAULT 0 NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    deleted_at timestamp with time zone,
    CONSTRAINT ck_product_images_sort_order CHECK ((sort_order >= 0))
);

ALTER TABLE ONLY public.product_images FORCE ROW LEVEL SECURITY;


--
-- Name: product_interactions; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.product_interactions (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    client_event_id uuid NOT NULL,
    user_id uuid,
    browsing_session_id uuid,
    product_id uuid NOT NULL,
    event_type text NOT NULL,
    source text NOT NULL,
    occurred_at timestamp with time zone NOT NULL,
    received_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT ck_product_interactions_event_type CHECK ((event_type = ANY (ARRAY['PRODUCT_CLICK'::text, 'PRODUCT_VIEW'::text]))),
    CONSTRAINT ck_product_interactions_occurred_at_skew CHECK (((occurred_at >= (received_at - '7 days'::interval)) AND (occurred_at <= (received_at + '00:05:00'::interval)))),
    CONSTRAINT ck_product_interactions_source CHECK ((source = ANY (ARRAY['HOME_RECOMMENDATIONS'::text, 'HOME_FLASH_SALE'::text, 'HOME_FEATURED'::text, 'PRODUCT_DETAIL'::text]))),
    CONSTRAINT ck_product_interactions_subject CHECK (((user_id IS NULL) <> (browsing_session_id IS NULL)))
);

ALTER TABLE ONLY public.product_interactions FORCE ROW LEVEL SECURITY;


--
-- Name: product_variants; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.product_variants (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    product_id uuid NOT NULL,
    vendor_id uuid NOT NULL,
    sku text NOT NULL,
    name text NOT NULL,
    price_minor bigint NOT NULL,
    currency_code character(3) DEFAULT 'VND'::bpchar NOT NULL,
    is_default boolean DEFAULT false NOT NULL,
    is_active boolean DEFAULT false NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    deleted_at timestamp with time zone,
    stock_quantity integer DEFAULT 0 NOT NULL,
    net_weight_grams integer,
    gross_weight_grams integer,
    length_cm integer,
    width_cm integer,
    height_cm integer,
    shelf_life_days integer,
    packaging_spec text,
    attributes jsonb DEFAULT '{}'::jsonb NOT NULL,
    CONSTRAINT ck_product_variants_currency_code CHECK ((currency_code = 'VND'::bpchar)),
    CONSTRAINT ck_product_variants_default_active CHECK (((NOT is_default) OR is_active)),
    CONSTRAINT ck_product_variants_deleted_inactive CHECK (((deleted_at IS NULL) OR ((NOT is_active) AND (NOT is_default)))),
    CONSTRAINT ck_product_variants_gross_weight_grams CHECK (((gross_weight_grams IS NULL) OR (gross_weight_grams > 0))),
    CONSTRAINT ck_product_variants_height_cm CHECK (((height_cm IS NULL) OR (height_cm > 0))),
    CONSTRAINT ck_product_variants_length_cm CHECK (((length_cm IS NULL) OR (length_cm > 0))),
    CONSTRAINT ck_product_variants_name CHECK ((length(btrim(name)) > 0)),
    CONSTRAINT ck_product_variants_net_weight_grams CHECK (((net_weight_grams IS NULL) OR (net_weight_grams > 0))),
    CONSTRAINT ck_product_variants_packaging_spec CHECK (((packaging_spec IS NULL) OR (length(btrim(packaging_spec)) > 0))),
    CONSTRAINT ck_product_variants_price_minor CHECK (((price_minor >= 0) AND (price_minor <= '9007199254740991'::bigint))),
    CONSTRAINT ck_product_variants_shelf_life_days CHECK (((shelf_life_days IS NULL) OR (shelf_life_days > 0))),
    CONSTRAINT ck_product_variants_sku CHECK ((length(btrim(sku)) > 0)),
    CONSTRAINT ck_product_variants_stock_quantity CHECK ((stock_quantity >= 0)),
    CONSTRAINT ck_product_variants_weight_order CHECK (((net_weight_grams IS NULL) OR (gross_weight_grams IS NULL) OR (gross_weight_grams >= net_weight_grams))),
    CONSTRAINT ck_product_variants_width_cm CHECK (((width_cm IS NULL) OR (width_cm > 0)))
);

ALTER TABLE ONLY public.product_variants FORCE ROW LEVEL SECURITY;


--
-- Name: products; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.products (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    vendor_id uuid NOT NULL,
    category_id uuid NOT NULL,
    origin_province_id uuid NOT NULL,
    name text NOT NULL,
    slug text NOT NULL,
    summary text,
    description text,
    status text DEFAULT 'DRAFT'::text NOT NULL,
    published_at timestamp with time zone,
    is_featured boolean DEFAULT false NOT NULL,
    featured_sort_order integer DEFAULT 0 NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    deleted_at timestamp with time zone,
    specifications jsonb DEFAULT '[]'::jsonb NOT NULL,
    rejection_reason_codes text[],
    rejection_note text,
    rejected_at timestamp with time zone,
    rejected_by_user_id uuid,
    CONSTRAINT ck_products_deleted_status CHECK (((deleted_at IS NULL) OR (status = 'ARCHIVED'::text))),
    CONSTRAINT ck_products_featured_sort_order CHECK ((featured_sort_order >= 0)),
    CONSTRAINT ck_products_name CHECK ((length(btrim(name)) > 0)),
    CONSTRAINT ck_products_published_at CHECK (((status <> 'PUBLISHED'::text) OR (published_at IS NOT NULL))),
    CONSTRAINT ck_products_rejection_codes CHECK (((rejection_reason_codes IS NULL) OR ((cardinality(rejection_reason_codes) >= 1) AND (rejection_reason_codes <@ ARRAY['PERISHABLE_NOT_MVP'::text, 'PACKAGING_NOT_FIXED'::text, 'MISSING_DIMENSIONS'::text, 'CERTIFICATION_INVALID'::text, 'IMAGES_UNCLEAR'::text, 'DESCRIPTION_VIOLATION'::text])))),
    CONSTRAINT ck_products_rejection_consistency CHECK ((((rejection_reason_codes IS NULL) = (rejected_at IS NULL)) AND ((rejection_note IS NULL) OR (rejection_reason_codes IS NOT NULL)))),
    CONSTRAINT ck_products_slug CHECK ((slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'::text)),
    CONSTRAINT ck_products_status CHECK ((status = ANY (ARRAY['DRAFT'::text, 'PENDING_REVIEW'::text, 'PUBLISHED'::text, 'ARCHIVED'::text])))
);

ALTER TABLE ONLY public.products FORCE ROW LEVEL SECURITY;


--
-- Name: products_reviews; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.products_reviews (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    product_id uuid NOT NULL,
    variant_id uuid,
    user_id uuid,
    reviewer_name text NOT NULL,
    reviewer_avatar_url text,
    rating integer NOT NULL,
    content text NOT NULL,
    media jsonb DEFAULT '[]'::jsonb NOT NULL,
    is_verified_purchase boolean DEFAULT true NOT NULL,
    helpful_count integer DEFAULT 0 NOT NULL,
    vendor_reply text,
    vendor_reply_at timestamp with time zone,
    status text DEFAULT 'APPROVED'::text NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    deleted_at timestamp with time zone,
    moderated_by_user_id uuid,
    moderated_at timestamp with time zone,
    moderation_reason text,
    CONSTRAINT ck_product_reviews_content CHECK ((length(btrim(content)) > 0)),
    CONSTRAINT ck_product_reviews_hidden_reason CHECK (((status <> 'HIDDEN'::text) OR ((moderation_reason IS NOT NULL) AND (length(btrim(moderation_reason)) > 0) AND (moderated_at IS NOT NULL)))),
    CONSTRAINT ck_product_reviews_rating CHECK (((rating >= 1) AND (rating <= 5))),
    CONSTRAINT ck_product_reviews_status CHECK ((status = ANY (ARRAY['APPROVED'::text, 'HIDDEN'::text])))
);

ALTER TABLE ONLY public.products_reviews FORCE ROW LEVEL SECURITY;


--
-- Name: provinces; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.provinces (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    code text NOT NULL,
    name text NOT NULL,
    region_id uuid NOT NULL,
    is_active boolean DEFAULT false NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT ck_provinces_code CHECK ((length(btrim(code)) > 0)),
    CONSTRAINT ck_provinces_name CHECK ((length(btrim(name)) > 0))
);

ALTER TABLE ONLY public.provinces FORCE ROW LEVEL SECURITY;


--
-- Name: refunds; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.refunds (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    refund_code text NOT NULL,
    order_id uuid NOT NULL,
    sub_order_id uuid,
    payment_id uuid,
    buyer_id uuid NOT NULL,
    vendor_id uuid,
    amount_minor bigint NOT NULL,
    reason text NOT NULL,
    status text DEFAULT 'PENDING'::text NOT NULL,
    provider text,
    provider_refund_id text,
    refund_bank_snapshot jsonb,
    notes text,
    processed_at timestamp with time zone,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    is_return_required boolean DEFAULT false NOT NULL,
    refund_destination_type text DEFAULT 'ORIGINAL_PAYMENT'::text NOT NULL,
    voucher_id uuid,
    refund_scope text DEFAULT 'FULL'::text NOT NULL,
    prorata_basis_minor bigint,
    vendor_borne_minor bigint,
    platform_borne_minor bigint,
    CONSTRAINT ck_refunds_allocation CHECK ((((vendor_borne_minor IS NULL) = (platform_borne_minor IS NULL)) AND ((vendor_borne_minor IS NULL) OR ((vendor_borne_minor >= 0) AND (platform_borne_minor >= 0) AND ((vendor_borne_minor + platform_borne_minor) = amount_minor))) AND ((prorata_basis_minor IS NULL) OR (prorata_basis_minor >= amount_minor)))),
    CONSTRAINT ck_refunds_amount_positive CHECK ((amount_minor > 0)),
    CONSTRAINT ck_refunds_destination_type CHECK ((refund_destination_type = ANY (ARRAY['ORIGINAL_PAYMENT'::text, 'BANK_ACCOUNT'::text, 'PLATFORM_VOUCHER'::text]))),
    CONSTRAINT ck_refunds_partial_allocation CHECK (((refund_scope <> 'PARTIAL'::text) OR ((vendor_borne_minor IS NOT NULL) AND (prorata_basis_minor IS NOT NULL)))),
    CONSTRAINT ck_refunds_partial_sub_order CHECK (((refund_scope <> 'PARTIAL'::text) OR (sub_order_id IS NOT NULL))),
    CONSTRAINT ck_refunds_reason CHECK ((reason = ANY (ARRAY['USER_CANCEL'::text, 'VENDOR_REJECT'::text, 'SLA_TIMEOUT'::text, 'LATE_IPN_NO_STOCK'::text, 'DISPUTE_WON'::text, 'PERISHABLE_DAMAGED'::text, 'GOODS_RETURNED'::text, 'QUALITY_DISPUTE'::text, 'RTO_RETURNED'::text]))),
    CONSTRAINT ck_refunds_scope CHECK ((refund_scope = ANY (ARRAY['FULL'::text, 'PARTIAL'::text]))),
    CONSTRAINT ck_refunds_status CHECK ((status = ANY (ARRAY['PENDING'::text, 'PROCESSING'::text, 'SUCCEEDED'::text, 'FAILED'::text])))
);

ALTER TABLE ONLY public.refunds FORCE ROW LEVEL SECURITY;


--
-- Name: regions; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.regions (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    code text NOT NULL,
    slug text NOT NULL,
    name text NOT NULL,
    sort_order integer DEFAULT 0 NOT NULL,
    is_active boolean DEFAULT false NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT ck_regions_code CHECK ((length(btrim(code)) > 0)),
    CONSTRAINT ck_regions_name CHECK ((length(btrim(name)) > 0)),
    CONSTRAINT ck_regions_slug CHECK ((slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'::text)),
    CONSTRAINT ck_regions_sort_order CHECK ((sort_order >= 0))
);

ALTER TABLE ONLY public.regions FORCE ROW LEVEL SECURITY;


--
-- Name: rto_assessments; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.rto_assessments (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    shipment_id uuid NOT NULL,
    sub_order_id uuid NOT NULL,
    vendor_id uuid NOT NULL,
    status text DEFAULT 'PENDING'::text NOT NULL,
    delivery_attempts integer DEFAULT 0 NOT NULL,
    outbound_fee_minor bigint DEFAULT 0 NOT NULL,
    return_fee_minor bigint DEFAULT 0 NOT NULL,
    customer_charge_minor bigint,
    carrier_compensation_minor bigint,
    currency_code character(3) DEFAULT 'VND'::bpchar NOT NULL,
    note text,
    assessed_at timestamp with time zone,
    assessed_by_user_id uuid,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    decide_by_at timestamp with time zone,
    assessed_by_actor text,
    CONSTRAINT ck_rto_assessments_amounts CHECK (((delivery_attempts >= 0) AND (outbound_fee_minor >= 0) AND (return_fee_minor >= 0) AND (COALESCE(customer_charge_minor, (0)::bigint) >= 0) AND (COALESCE(carrier_compensation_minor, (0)::bigint) >= 0))),
    CONSTRAINT ck_rto_assessments_assessment CHECK ((((status = 'PENDING'::text) = (assessed_at IS NULL)) AND ((assessed_at IS NULL) = (assessed_by_actor IS NULL)) AND ((assessed_by_actor IS NULL) OR (assessed_by_actor = ANY (ARRAY['USER'::text, 'SYSTEM_CRON'::text]))) AND ((NOT (assessed_by_actor IS DISTINCT FROM 'USER'::text)) = (assessed_by_user_id IS NOT NULL)))),
    CONSTRAINT ck_rto_assessments_carrier_fault CHECK (((status <> 'CARRIER_FAULT'::text) OR (carrier_compensation_minor IS NOT NULL))),
    CONSTRAINT ck_rto_assessments_customer_fault CHECK (((status <> 'CUSTOMER_FAULT'::text) OR (customer_charge_minor IS NOT NULL))),
    CONSTRAINT ck_rto_assessments_status CHECK ((status = ANY (ARRAY['PENDING'::text, 'CUSTOMER_FAULT'::text, 'CARRIER_FAULT'::text, 'CLOSED'::text])))
);

ALTER TABLE ONLY public.rto_assessments FORCE ROW LEVEL SECURITY;


--
-- Name: sessions; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.sessions (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    user_id uuid NOT NULL,
    family_id uuid NOT NULL,
    token_hash text NOT NULL,
    parent_id uuid,
    used_at timestamp with time zone,
    revoked_at timestamp with time zone,
    expires_at timestamp with time zone NOT NULL,
    user_agent text,
    ip_address text,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL
);

ALTER TABLE ONLY public.sessions FORCE ROW LEVEL SECURITY;


--
-- Name: shipments; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.shipments (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    sub_order_id uuid NOT NULL,
    order_id uuid NOT NULL,
    vendor_id uuid NOT NULL,
    carrier_code text NOT NULL,
    tracking_code text NOT NULL,
    shipping_status text DEFAULT 'READY_TO_PICK'::text NOT NULL,
    cod_status text DEFAULT 'UNCOLLECTED'::text NOT NULL,
    cod_amount_minor bigint DEFAULT 0 NOT NULL,
    shipping_fee_minor bigint DEFAULT 0 NOT NULL,
    weight_grams integer DEFAULT 500 NOT NULL,
    reconciliation_id uuid,
    cod_collected_at timestamp with time zone,
    delivered_at timestamp with time zone,
    sender_address_snapshot jsonb NOT NULL,
    recipient_address_snapshot jsonb NOT NULL,
    carrier_notes text,
    delivery_attempts jsonb DEFAULT '[]'::jsonb,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    direction text DEFAULT 'FORWARD'::text NOT NULL,
    returned_at timestamp with time zone,
    return_received_at timestamp with time zone,
    return_condition text,
    CONSTRAINT ck_shipments_amounts_non_negative CHECK (((cod_amount_minor >= 0) AND (shipping_fee_minor >= 0) AND (weight_grams >= 0))),
    CONSTRAINT ck_shipments_cod_status CHECK ((cod_status = ANY (ARRAY['UNCOLLECTED'::text, 'COLLECTED'::text, 'FAILED'::text]))),
    CONSTRAINT ck_shipments_direction CHECK ((direction = ANY (ARRAY['FORWARD'::text, 'RETURN'::text]))),
    CONSTRAINT ck_shipments_return_condition CHECK (((return_condition IS NULL) OR (return_condition = ANY (ARRAY['RESELLABLE'::text, 'DISCARDED'::text, 'MISMATCH'::text])))),
    CONSTRAINT ck_shipments_return_received CHECK (((return_received_at IS NULL) = (return_condition IS NULL))),
    CONSTRAINT ck_shipments_shipping_status CHECK ((shipping_status = ANY (ARRAY['READY_TO_PICK'::text, 'PICKED'::text, 'IN_TRANSIT'::text, 'OUT_FOR_DELIVERY'::text, 'DELIVERED'::text, 'DELIVERY_FAILED'::text, 'RETURNING'::text, 'RETURNED'::text, 'CANCELLED'::text])))
);

ALTER TABLE ONLY public.shipments FORCE ROW LEVEL SECURITY;


--
-- Name: shipping_adjustments; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.shipping_adjustments (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    shipment_id uuid NOT NULL,
    sub_order_id uuid NOT NULL,
    vendor_id uuid NOT NULL,
    declared_weight_grams integer NOT NULL,
    actual_weight_grams integer NOT NULL,
    declared_length_mm integer,
    declared_width_mm integer,
    declared_height_mm integer,
    actual_length_mm integer,
    actual_width_mm integer,
    actual_height_mm integer,
    declared_fee_minor bigint NOT NULL,
    actual_fee_minor bigint NOT NULL,
    adjustment_minor bigint NOT NULL,
    currency_code character(3) DEFAULT 'VND'::bpchar NOT NULL,
    status text DEFAULT 'PENDING'::text NOT NULL,
    dispute_note text,
    resolved_at timestamp with time zone,
    resolved_by_user_id uuid,
    created_by_user_id uuid NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT ck_shipping_adjustments_dispute_note CHECK (((status <> 'DISPUTED'::text) OR (length(btrim(COALESCE(dispute_note, ''::text))) > 0))),
    CONSTRAINT ck_shipping_adjustments_fees CHECK (((declared_fee_minor >= 0) AND (actual_fee_minor >= 0) AND (adjustment_minor = (actual_fee_minor - declared_fee_minor)))),
    CONSTRAINT ck_shipping_adjustments_measures CHECK (((declared_weight_grams >= 0) AND (actual_weight_grams >= 0) AND (COALESCE(declared_length_mm, 0) >= 0) AND (COALESCE(declared_width_mm, 0) >= 0) AND (COALESCE(declared_height_mm, 0) >= 0) AND (COALESCE(actual_length_mm, 0) >= 0) AND (COALESCE(actual_width_mm, 0) >= 0) AND (COALESCE(actual_height_mm, 0) >= 0))),
    CONSTRAINT ck_shipping_adjustments_resolution CHECK ((((resolved_at IS NULL) = (resolved_by_user_id IS NULL)) AND ((status = ANY (ARRAY['DEDUCTED'::text, 'WAIVED'::text])) = (resolved_at IS NOT NULL)))),
    CONSTRAINT ck_shipping_adjustments_status CHECK ((status = ANY (ARRAY['PENDING'::text, 'DEDUCTED'::text, 'DISPUTED'::text, 'WAIVED'::text])))
);

ALTER TABLE ONLY public.shipping_adjustments FORCE ROW LEVEL SECURITY;


--
-- Name: stock_reservations; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.stock_reservations (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    order_id uuid NOT NULL,
    sub_order_id uuid NOT NULL,
    vendor_id uuid NOT NULL,
    buyer_id uuid NOT NULL,
    variant_id uuid NOT NULL,
    quantity integer NOT NULL,
    status text DEFAULT 'ACTIVE'::text NOT NULL,
    expires_at timestamp with time zone NOT NULL,
    consumed_at timestamp with time zone,
    released_at timestamp with time zone,
    release_reason text,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT ck_stock_reservations_quantity_positive CHECK ((quantity > 0)),
    CONSTRAINT ck_stock_reservations_status CHECK ((status = ANY (ARRAY['ACTIVE'::text, 'CONSUMED'::text, 'RELEASED'::text])))
);

ALTER TABLE ONLY public.stock_reservations FORCE ROW LEVEL SECURITY;


--
-- Name: stories; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.stories (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    title text NOT NULL,
    slug text NOT NULL,
    excerpt text NOT NULL,
    body text NOT NULL,
    cover_asset_id uuid NOT NULL,
    vendor_id uuid,
    province_id uuid,
    is_featured boolean DEFAULT false NOT NULL,
    featured_sort_order integer DEFAULT 0 NOT NULL,
    status text DEFAULT 'DRAFT'::text NOT NULL,
    published_at timestamp with time zone,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    deleted_at timestamp with time zone,
    CONSTRAINT ck_stories_body CHECK ((length(btrim(body)) > 0)),
    CONSTRAINT ck_stories_deleted_status CHECK (((deleted_at IS NULL) OR (status = 'ARCHIVED'::text))),
    CONSTRAINT ck_stories_excerpt CHECK ((length(btrim(excerpt)) > 0)),
    CONSTRAINT ck_stories_featured_sort_order CHECK ((featured_sort_order >= 0)),
    CONSTRAINT ck_stories_published_at CHECK (((status <> 'PUBLISHED'::text) OR (published_at IS NOT NULL))),
    CONSTRAINT ck_stories_slug CHECK ((slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'::text)),
    CONSTRAINT ck_stories_status CHECK ((status = ANY (ARRAY['DRAFT'::text, 'PUBLISHED'::text, 'ARCHIVED'::text]))),
    CONSTRAINT ck_stories_title CHECK ((length(btrim(title)) > 0))
);

ALTER TABLE ONLY public.stories FORCE ROW LEVEL SECURITY;


--
-- Name: sub_orders; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.sub_orders (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    sub_order_code text NOT NULL,
    order_id uuid NOT NULL,
    vendor_id uuid NOT NULL,
    buyer_id uuid NOT NULL,
    package_index integer DEFAULT 1 NOT NULL,
    status text DEFAULT 'PENDING_PAYMENT'::text NOT NULL,
    escrow_status text DEFAULT 'HOLDING'::text NOT NULL,
    raw_subtotal_minor bigint NOT NULL,
    vendor_voucher_id uuid,
    vendor_voucher_code_snapshot text,
    vendor_discount_minor bigint DEFAULT 0 NOT NULL,
    sub_order_value_minor bigint NOT NULL,
    platform_discount_allocated_minor bigint DEFAULT 0 NOT NULL,
    shipping_fee_minor bigint DEFAULT 0 NOT NULL,
    shipping_discount_allocated_minor bigint DEFAULT 0 NOT NULL,
    payable_minor bigint NOT NULL,
    commission_rate_bps integer DEFAULT 800 NOT NULL,
    commission_amount_minor bigint DEFAULT 0 NOT NULL,
    vendor_net_earning_minor bigint DEFAULT 0 NOT NULL,
    total_weight_grams integer DEFAULT 0 NOT NULL,
    confirm_by_at timestamp with time zone,
    confirmed_at timestamp with time zone,
    shipped_at timestamp with time zone,
    delivered_at timestamp with time zone,
    escrow_release_at timestamp with time zone,
    completed_at timestamp with time zone,
    cancelled_at timestamp with time zone,
    cancel_reason text,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    payout_status text DEFAULT 'HOLDING'::text NOT NULL,
    cancel_initiator text,
    CONSTRAINT ck_sub_orders_amounts_non_negative CHECK (((raw_subtotal_minor >= 0) AND (vendor_discount_minor >= 0) AND (sub_order_value_minor >= 0) AND (payable_minor >= 0) AND (commission_amount_minor >= 0) AND (vendor_net_earning_minor >= 0))),
    CONSTRAINT ck_sub_orders_cancel_initiator CHECK (((cancel_initiator IS NULL) OR (cancel_initiator = ANY (ARRAY['BUYER'::text, 'VENDOR'::text, 'SYSTEM_SLA'::text, 'SYSTEM_PAYMENT'::text, 'ADMIN'::text])))),
    CONSTRAINT ck_sub_orders_escrow_status CHECK ((escrow_status = ANY (ARRAY['HOLDING'::text, 'FROZEN'::text, 'RELEASED'::text, 'REFUNDED'::text]))),
    CONSTRAINT ck_sub_orders_payout_status CHECK ((payout_status = ANY (ARRAY['HOLDING'::text, 'ELIGIBLE'::text, 'PROCESSING'::text, 'PAID'::text, 'ON_HOLD'::text]))),
    CONSTRAINT ck_sub_orders_status CHECK ((status = ANY (ARRAY['PENDING_PAYMENT'::text, 'AWAITING_CONFIRMATION'::text, 'CONFIRMED'::text, 'PACKING'::text, 'SHIPPING'::text, 'DELIVERED'::text, 'COMPLETED'::text, 'CANCELLED'::text, 'DISPUTED'::text, 'RETURNED'::text])))
);

ALTER TABLE ONLY public.sub_orders FORCE ROW LEVEL SECURITY;


--
-- Name: support_ticket_messages; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.support_ticket_messages (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    ticket_id uuid NOT NULL,
    author_user_id uuid,
    author_side text NOT NULL,
    body text NOT NULL,
    media jsonb DEFAULT '[]'::jsonb NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT ck_support_ticket_messages_body CHECK ((length(btrim(body)) > 0)),
    CONSTRAINT ck_support_ticket_messages_side CHECK ((author_side = ANY (ARRAY['CUSTOMER'::text, 'VENDOR'::text, 'PLATFORM'::text])))
);

ALTER TABLE ONLY public.support_ticket_messages FORCE ROW LEVEL SECURITY;


--
-- Name: support_tickets; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.support_tickets (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    vendor_id uuid NOT NULL,
    customer_user_id uuid NOT NULL,
    order_ref text,
    product_id uuid,
    category text NOT NULL,
    subject text NOT NULL,
    description text NOT NULL,
    status text DEFAULT 'OPEN'::text NOT NULL,
    resolution_note text,
    resolved_at timestamp with time zone,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    deleted_at timestamp with time zone,
    CONSTRAINT ck_support_tickets_category CHECK ((category = ANY (ARRAY['COMPLAINT'::text, 'RETURN'::text, 'RTO'::text, 'INQUIRY'::text]))),
    CONSTRAINT ck_support_tickets_description CHECK ((length(btrim(description)) > 0)),
    CONSTRAINT ck_support_tickets_status CHECK ((status = ANY (ARRAY['OPEN'::text, 'IN_PROGRESS'::text, 'RESOLVED'::text, 'CLOSED'::text, 'ESCALATED'::text]))),
    CONSTRAINT ck_support_tickets_subject CHECK ((length(btrim(subject)) > 0))
);

ALTER TABLE ONLY public.support_tickets FORCE ROW LEVEL SECURITY;


--
-- Name: tax_exports; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.tax_exports (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    period_quarter text NOT NULL,
    format text DEFAULT 'EXCEL'::text NOT NULL,
    status text DEFAULT 'PENDING'::text NOT NULL,
    vendor_count integer DEFAULT 0 NOT NULL,
    storage_key text,
    file_name text,
    error_message text,
    requested_by_user_id uuid NOT NULL,
    completed_at timestamp with time zone,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT ck_tax_exports_completed CHECK ((((status = 'PENDING'::text) AND (completed_at IS NULL)) OR ((status = 'COMPLETED'::text) AND (completed_at IS NOT NULL) AND (storage_key IS NOT NULL)) OR ((status = 'FAILED'::text) AND (completed_at IS NOT NULL) AND (length(btrim(COALESCE(error_message, ''::text))) > 0)))),
    CONSTRAINT ck_tax_exports_format CHECK ((format = 'EXCEL'::text)),
    CONSTRAINT ck_tax_exports_period_quarter CHECK ((period_quarter ~ '^[0-9]{4}-Q[1-4]$'::text)),
    CONSTRAINT ck_tax_exports_status CHECK ((status = ANY (ARRAY['PENDING'::text, 'COMPLETED'::text, 'FAILED'::text]))),
    CONSTRAINT ck_tax_exports_vendor_count CHECK ((vendor_count >= 0))
);

ALTER TABLE ONLY public.tax_exports FORCE ROW LEVEL SECURITY;


--
-- Name: tax_validation_issues; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.tax_validation_issues (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    period_quarter text NOT NULL,
    vendor_id uuid NOT NULL,
    field text NOT NULL,
    issue_code text NOT NULL,
    severity text DEFAULT 'ERROR'::text NOT NULL,
    status text DEFAULT 'OPEN'::text NOT NULL,
    detail text,
    resolution_note text,
    resolved_at timestamp with time zone,
    resolved_by_user_id uuid,
    detected_at timestamp with time zone DEFAULT now() NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT ck_tax_validation_issues_code CHECK ((issue_code ~ '^[A-Z][A-Z0-9_]*$'::text)),
    CONSTRAINT ck_tax_validation_issues_field CHECK ((field = ANY (ARRAY['TAX_ID'::text, 'CCCD'::text, 'BANK_ACCOUNT'::text, 'ADDRESS'::text]))),
    CONSTRAINT ck_tax_validation_issues_ignore_note CHECK (((status <> 'IGNORED'::text) OR (length(btrim(COALESCE(resolution_note, ''::text))) > 0))),
    CONSTRAINT ck_tax_validation_issues_period_quarter CHECK ((period_quarter ~ '^[0-9]{4}-Q[1-4]$'::text)),
    CONSTRAINT ck_tax_validation_issues_resolution CHECK ((((resolved_at IS NULL) = (resolved_by_user_id IS NULL)) AND ((status = 'OPEN'::text) = (resolved_at IS NULL)))),
    CONSTRAINT ck_tax_validation_issues_severity CHECK ((severity = ANY (ARRAY['ERROR'::text, 'WARNING'::text]))),
    CONSTRAINT ck_tax_validation_issues_status CHECK ((status = ANY (ARRAY['OPEN'::text, 'RESOLVED'::text, 'IGNORED'::text])))
);

ALTER TABLE ONLY public.tax_validation_issues FORCE ROW LEVEL SECURITY;


--
-- Name: user_addresses; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.user_addresses (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    user_id uuid NOT NULL,
    recipient_name text NOT NULL,
    recipient_phone text NOT NULL,
    province_id uuid NOT NULL,
    province_name text NOT NULL,
    district_name text,
    ward_name text NOT NULL,
    street_address text NOT NULL,
    is_default boolean DEFAULT false NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    deleted_at timestamp with time zone,
    address_type text DEFAULT 'HOME'::text NOT NULL,
    CONSTRAINT ck_user_addresses_address_type CHECK ((address_type = ANY (ARRAY['HOME'::text, 'OFFICE'::text]))),
    CONSTRAINT ck_user_addresses_recipient_name CHECK ((length(btrim(recipient_name)) > 0)),
    CONSTRAINT ck_user_addresses_recipient_phone CHECK ((length(btrim(recipient_phone)) >= 8)),
    CONSTRAINT ck_user_addresses_street_address CHECK ((length(btrim(street_address)) > 0)),
    CONSTRAINT ck_user_addresses_ward_name CHECK ((length(btrim(ward_name)) > 0))
);

ALTER TABLE ONLY public.user_addresses FORCE ROW LEVEL SECURITY;


--
-- Name: user_bank_accounts; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.user_bank_accounts (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    user_id uuid NOT NULL,
    bank_code text NOT NULL,
    bank_name text NOT NULL,
    account_number_masked text NOT NULL,
    last4 text NOT NULL,
    account_holder_name text NOT NULL,
    branch_name text,
    is_default boolean DEFAULT false NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    deleted_at timestamp with time zone,
    CONSTRAINT ck_user_bank_accounts_account_holder_name CHECK ((length(btrim(account_holder_name)) > 0)),
    CONSTRAINT ck_user_bank_accounts_bank_code CHECK ((length(btrim(bank_code)) > 0)),
    CONSTRAINT ck_user_bank_accounts_bank_name CHECK ((length(btrim(bank_name)) > 0))
);

ALTER TABLE ONLY public.user_bank_accounts FORCE ROW LEVEL SECURITY;


--
-- Name: user_notifications; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.user_notifications (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    user_id uuid NOT NULL,
    category text DEFAULT 'ORDER'::text NOT NULL,
    title text NOT NULL,
    content text NOT NULL,
    action_type text DEFAULT 'VIEW_ORDER'::text NOT NULL,
    action_link text NOT NULL,
    reference_id text,
    is_read boolean DEFAULT false NOT NULL,
    read_at timestamp with time zone,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT ck_user_notifications_action_link CHECK ((length(btrim(action_link)) > 0)),
    CONSTRAINT ck_user_notifications_action_type CHECK ((action_type = ANY (ARRAY['VIEW_ORDER'::text, 'USE_VOUCHER'::text, 'EXPLORE_VENDOR'::text]))),
    CONSTRAINT ck_user_notifications_category CHECK ((category = ANY (ARRAY['ORDER'::text, 'PROMOTION'::text, 'SYSTEM'::text]))),
    CONSTRAINT ck_user_notifications_content CHECK ((length(btrim(content)) > 0)),
    CONSTRAINT ck_user_notifications_title CHECK ((length(btrim(title)) > 0))
);

ALTER TABLE ONLY public.user_notifications FORCE ROW LEVEL SECURITY;


--
-- Name: user_oauth_accounts; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.user_oauth_accounts (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    user_id uuid NOT NULL,
    provider text NOT NULL,
    provider_account_id text NOT NULL,
    provider_email text NOT NULL,
    linked_at timestamp with time zone DEFAULT now() NOT NULL,
    last_used_at timestamp with time zone DEFAULT now() NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT ck_user_oauth_accounts_provider CHECK ((provider = 'GOOGLE'::text))
);

ALTER TABLE ONLY public.user_oauth_accounts FORCE ROW LEVEL SECURITY;


--
-- Name: user_payment_cards; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.user_payment_cards (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    user_id uuid NOT NULL,
    card_brand text NOT NULL,
    card_number_masked text NOT NULL,
    last4 text NOT NULL,
    expiry_date text NOT NULL,
    cardholder_name text NOT NULL,
    billing_address text,
    is_default boolean DEFAULT false NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    deleted_at timestamp with time zone,
    CONSTRAINT ck_user_payment_cards_card_brand CHECK ((length(btrim(card_brand)) > 0)),
    CONSTRAINT ck_user_payment_cards_cardholder_name CHECK ((length(btrim(cardholder_name)) > 0)),
    CONSTRAINT ck_user_payment_cards_last4 CHECK ((length(btrim(last4)) = 4))
);

ALTER TABLE ONLY public.user_payment_cards FORCE ROW LEVEL SECURITY;


--
-- Name: users; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.users (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    email text NOT NULL,
    password_hash text,
    full_name text NOT NULL,
    role text DEFAULT 'CUSTOMER'::text NOT NULL,
    vendor_id uuid,
    is_active boolean DEFAULT true NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    deleted_at timestamp with time zone,
    phone_number text,
    is_email_verified boolean DEFAULT false NOT NULL,
    gender text,
    date_of_birth text,
    avatar_url text,
    platform_desk text,
    CONSTRAINT ck_users_gender CHECK (((gender IS NULL) OR (gender = ANY (ARRAY['MALE'::text, 'FEMALE'::text, 'OTHER'::text])))),
    CONSTRAINT ck_users_platform_desk CHECK (((platform_desk IS NULL) OR (platform_desk = ANY (ARRAY['COMPLIANCE'::text, 'FINANCE'::text, 'DISPUTE'::text])))),
    CONSTRAINT ck_users_platform_desk_role CHECK (((platform_desk IS NULL) OR (role = 'PLATFORM_ADMIN'::text))),
    CONSTRAINT ck_users_role CHECK ((role = ANY (ARRAY['PLATFORM_ADMIN'::text, 'VENDOR_ADMIN'::text, 'VENDOR_STAFF'::text, 'CUSTOMER'::text]))),
    CONSTRAINT ck_users_vendor_role CHECK (((role = ANY (ARRAY['VENDOR_ADMIN'::text, 'VENDOR_STAFF'::text])) = (vendor_id IS NOT NULL)))
);

ALTER TABLE ONLY public.users FORCE ROW LEVEL SECURITY;


--
-- Name: vendor_ai_purchases; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.vendor_ai_purchases (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    vendor_id uuid NOT NULL,
    purchased_by_user_id uuid NOT NULL,
    plan_code text NOT NULL,
    plan_name text NOT NULL,
    credits_added integer NOT NULL,
    price_minor bigint NOT NULL,
    currency_code character(3) DEFAULT 'VND'::bpchar NOT NULL,
    payment_method text DEFAULT 'VIETQR'::text NOT NULL,
    transfer_reference text NOT NULL,
    status text DEFAULT 'COMPLETED'::text NOT NULL,
    idempotency_key text NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT ck_vendor_ai_purchases_credits_positive CHECK ((credits_added > 0)),
    CONSTRAINT ck_vendor_ai_purchases_payment_method CHECK ((payment_method = 'VIETQR'::text)),
    CONSTRAINT ck_vendor_ai_purchases_plan_code CHECK ((plan_code = ANY (ARRAY['AI_PACK_30'::text, 'AI_PACK_100'::text, 'AI_PACK_300'::text]))),
    CONSTRAINT ck_vendor_ai_purchases_price_minor CHECK ((price_minor > 0)),
    CONSTRAINT ck_vendor_ai_purchases_status CHECK ((status = ANY (ARRAY['COMPLETED'::text, 'PENDING'::text, 'CANCELLED'::text])))
);

ALTER TABLE ONLY public.vendor_ai_purchases FORCE ROW LEVEL SECURITY;


--
-- Name: vendor_ai_quotas; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.vendor_ai_quotas (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    vendor_id uuid NOT NULL,
    current_plan_code text DEFAULT 'FREE_STARTER'::text NOT NULL,
    total_granted_credits integer DEFAULT 10 NOT NULL,
    used_credits integer DEFAULT 0 NOT NULL,
    remaining_credits integer DEFAULT 10 NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT ck_vendor_ai_quotas_plan_code CHECK ((current_plan_code = ANY (ARRAY['FREE_STARTER'::text, 'AI_PACK_30'::text, 'AI_PACK_100'::text, 'AI_PACK_300'::text]))),
    CONSTRAINT ck_vendor_ai_quotas_remaining CHECK ((remaining_credits >= 0)),
    CONSTRAINT ck_vendor_ai_quotas_total_granted CHECK ((total_granted_credits >= 0)),
    CONSTRAINT ck_vendor_ai_quotas_used CHECK ((used_credits >= 0))
);

ALTER TABLE ONLY public.vendor_ai_quotas FORCE ROW LEVEL SECURITY;


--
-- Name: vendor_application_documents; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.vendor_application_documents (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    application_id uuid NOT NULL,
    document_type text NOT NULL,
    storage_key text NOT NULL,
    file_name text NOT NULL,
    mime_type text NOT NULL,
    file_size_bytes bigint NOT NULL,
    uploaded_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT ck_vendor_app_doc_type CHECK ((document_type = ANY (ARRAY['BUSINESS_LICENSE'::text, 'TAX_CERTIFICATE'::text, 'CCCD_FRONT'::text, 'CCCD_BACK'::text, 'OCOP_CERTIFICATE'::text, 'STORE_LOGO'::text, 'STORE_COVER'::text, 'OTHER'::text])))
);

ALTER TABLE ONLY public.vendor_application_documents FORCE ROW LEVEL SECURITY;


--
-- Name: vendor_application_events; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.vendor_application_events (
    id bigint NOT NULL,
    application_id uuid NOT NULL,
    actor_id uuid NOT NULL,
    event_type text NOT NULL,
    payload jsonb DEFAULT '{}'::jsonb NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);

ALTER TABLE ONLY public.vendor_application_events FORCE ROW LEVEL SECURITY;


--
-- Name: vendor_application_events_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.vendor_application_events_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: vendor_application_events_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.vendor_application_events_id_seq OWNED BY public.vendor_application_events.id;


--
-- Name: vendor_application_products; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.vendor_application_products (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    application_id uuid NOT NULL,
    product_name text NOT NULL,
    star_rating integer NOT NULL,
    certificate_number text NOT NULL,
    issuing_authority text NOT NULL,
    issued_date timestamp with time zone NOT NULL,
    expires_at timestamp with time zone NOT NULL,
    document_file_id uuid,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT ck_vendor_app_products_star CHECK (((star_rating >= 3) AND (star_rating <= 5)))
);

ALTER TABLE ONLY public.vendor_application_products FORCE ROW LEVEL SECURITY;


--
-- Name: vendor_applications; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.vendor_applications (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    applicant_user_id uuid NOT NULL,
    status text DEFAULT 'DRAFT'::text NOT NULL,
    entity_type text NOT NULL,
    legal_name text NOT NULL,
    brand_name text,
    tax_id text NOT NULL,
    hotline text NOT NULL,
    legal_rep_name text NOT NULL,
    legal_rep_cccd text NOT NULL,
    address_province text NOT NULL,
    address_ward text NOT NULL,
    address_detail text NOT NULL,
    pickup_address_detail text,
    bank_name text,
    bank_account_number text,
    bank_account_holder text,
    submitted_at timestamp with time zone,
    review_due_at timestamp with time zone,
    reviewed_by_user_id uuid,
    reviewed_at timestamp with time zone,
    rejection_reason text,
    need_info_message text,
    requested_changes jsonb,
    approved_vendor_id uuid,
    previous_application_id uuid,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    hotline_zalo_enabled boolean DEFAULT false NOT NULL,
    pickup_address_province text,
    pickup_address_ward text,
    bank_code text,
    rejection_reason_code text,
    assigned_reviewer_id uuid,
    severity text DEFAULT 'NORMAL'::text NOT NULL,
    review_hold_status text,
    escalated_at timestamp with time zone,
    escalated_to uuid,
    CONSTRAINT ck_vendor_applications_entity_type CHECK ((entity_type = ANY (ARRAY['COOPERATIVE'::text, 'SME'::text, 'COOPERATIVE_GROUP'::text, 'HOUSEHOLD_BUSINESS'::text]))),
    CONSTRAINT ck_vendor_applications_escalation CHECK (((escalated_at IS NULL) = (escalated_to IS NULL))),
    CONSTRAINT ck_vendor_applications_rejection_reason_code CHECK (((rejection_reason_code IS NULL) OR ((status = 'REJECTED'::text) AND (rejection_reason_code = ANY (ARRAY['INVALID_DOCUMENTS'::text, 'INFORMATION_MISMATCH'::text, 'INELIGIBLE_PRODUCTS'::text, 'CERTIFICATION_INVALID'::text, 'DUPLICATE_APPLICATION'::text, 'OTHER'::text]))))),
    CONSTRAINT ck_vendor_applications_review_hold_status CHECK (((review_hold_status IS NULL) OR (review_hold_status = ANY (ARRAY['ON_HOLD'::text, 'AWAITING_CROSSCHECK'::text])))),
    CONSTRAINT ck_vendor_applications_severity CHECK ((severity = ANY (ARRAY['NORMAL'::text, 'HIGH'::text, 'CRITICAL'::text]))),
    CONSTRAINT ck_vendor_applications_status CHECK ((status = ANY (ARRAY['DRAFT'::text, 'SUBMITTED'::text, 'NEED_INFO'::text, 'RESUBMITTED'::text, 'ACCEPTED'::text, 'REJECTED'::text, 'WITHDRAWN'::text])))
);

ALTER TABLE ONLY public.vendor_applications FORCE ROW LEVEL SECURITY;


--
-- Name: vendor_certifications; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.vendor_certifications (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    vendor_id uuid NOT NULL,
    certification_type text NOT NULL,
    certificate_number text NOT NULL,
    issuing_authority text NOT NULL,
    issued_at timestamp with time zone NOT NULL,
    expires_at timestamp with time zone NOT NULL,
    document_asset_id uuid NOT NULL,
    status text DEFAULT 'DRAFT'::text NOT NULL,
    is_current boolean DEFAULT false NOT NULL,
    verified_by_user_id uuid,
    verified_at timestamp with time zone,
    rejection_reason text,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    deleted_at timestamp with time zone,
    CONSTRAINT ck_vendor_certifications_authority CHECK ((length(btrim(issuing_authority)) > 0)),
    CONSTRAINT ck_vendor_certifications_number CHECK ((length(btrim(certificate_number)) > 0)),
    CONSTRAINT ck_vendor_certifications_status CHECK ((status = ANY (ARRAY['DRAFT'::text, 'PENDING'::text, 'VERIFIED'::text, 'REJECTED'::text, 'REVOKED'::text]))),
    CONSTRAINT ck_vendor_certifications_type CHECK ((certification_type = ANY (ARRAY['FOOD_SAFETY'::text, 'ORGANIC'::text, 'VIETGAP'::text, 'HACCP'::text, 'ISO'::text, 'OTHER'::text]))),
    CONSTRAINT ck_vendor_certifications_validity_window CHECK ((expires_at > issued_at))
);

ALTER TABLE ONLY public.vendor_certifications FORCE ROW LEVEL SECURITY;


--
-- Name: vendor_collection_products; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.vendor_collection_products (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    collection_id uuid NOT NULL,
    product_id uuid NOT NULL,
    sort_order integer DEFAULT 0 NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT ck_vendor_collection_products_sort_order CHECK ((sort_order >= 0))
);

ALTER TABLE ONLY public.vendor_collection_products FORCE ROW LEVEL SECURITY;


--
-- Name: vendor_collections; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.vendor_collections (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    vendor_id uuid NOT NULL,
    title text NOT NULL,
    slug text NOT NULL,
    description text,
    cover_asset_id uuid,
    sort_order integer DEFAULT 0 NOT NULL,
    is_active boolean DEFAULT true NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    deleted_at timestamp with time zone,
    CONSTRAINT ck_vendor_collections_slug CHECK ((length(btrim(slug)) > 0)),
    CONSTRAINT ck_vendor_collections_sort_order CHECK ((sort_order >= 0)),
    CONSTRAINT ck_vendor_collections_title CHECK ((length(btrim(title)) > 0))
);

ALTER TABLE ONLY public.vendor_collections FORCE ROW LEVEL SECURITY;


--
-- Name: vendor_ledger_entries; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.vendor_ledger_entries (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    sequence_no bigint NOT NULL,
    vendor_id uuid NOT NULL,
    order_id uuid,
    sub_order_id uuid,
    refund_id uuid,
    entry_type text NOT NULL,
    direction text NOT NULL,
    amount_minor bigint NOT NULL,
    balance_before_minor bigint NOT NULL,
    balance_after_minor bigint NOT NULL,
    dedupe_key text NOT NULL,
    description text NOT NULL,
    metadata jsonb,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT ck_vendor_ledger_amount_positive CHECK ((amount_minor > 0)),
    CONSTRAINT ck_vendor_ledger_direction CHECK ((direction = ANY (ARRAY['CREDIT'::text, 'DEBIT'::text]))),
    CONSTRAINT ck_vendor_ledger_entry_type CHECK ((entry_type = ANY (ARRAY['SALE'::text, 'COMMISSION'::text, 'SHIPPING_DEBT_WEIGHT'::text, 'SHIPPING_DEBT_RETURN'::text, 'REFUND'::text, 'PAYOUT'::text])))
);

ALTER TABLE ONLY public.vendor_ledger_entries FORCE ROW LEVEL SECURITY;


--
-- Name: vendor_ledger_entries_sequence_no_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.vendor_ledger_entries_sequence_no_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: vendor_ledger_entries_sequence_no_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.vendor_ledger_entries_sequence_no_seq OWNED BY public.vendor_ledger_entries.sequence_no;


--
-- Name: vendor_memberships; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.vendor_memberships (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    user_id uuid NOT NULL,
    vendor_id uuid NOT NULL,
    role text DEFAULT 'OWNER'::text NOT NULL,
    status text DEFAULT 'ACTIVE'::text NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT ck_vendor_memberships_role CHECK ((role = ANY (ARRAY['OWNER'::text, 'ADMIN'::text, 'STAFF'::text]))),
    CONSTRAINT ck_vendor_memberships_status CHECK ((status = ANY (ARRAY['ACTIVE'::text, 'SUSPENDED'::text, 'REVOKED'::text])))
);

ALTER TABLE ONLY public.vendor_memberships FORCE ROW LEVEL SECURITY;


--
-- Name: vendor_payout_accounts; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.vendor_payout_accounts (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    vendor_id uuid NOT NULL,
    bank_code text NOT NULL,
    bank_name text NOT NULL,
    account_number text NOT NULL,
    account_holder text NOT NULL,
    status text NOT NULL,
    source_application_id uuid,
    requested_by_user_id uuid,
    expires_at timestamp with time zone,
    otp_send_count integer DEFAULT 0 NOT NULL,
    activated_at timestamp with time zone,
    superseded_at timestamp with time zone,
    cancelled_at timestamp with time zone,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT ck_vendor_payout_accounts_account_number CHECK ((account_number ~ '^[0-9]{6,19}$'::text)),
    CONSTRAINT ck_vendor_payout_accounts_holder CHECK (((length(btrim(account_holder)) >= 2) AND (length(btrim(account_holder)) <= 100))),
    CONSTRAINT ck_vendor_payout_accounts_lifecycle CHECK ((((status <> ALL (ARRAY['ACTIVE'::text, 'SUPERSEDED'::text])) OR (activated_at IS NOT NULL)) AND ((status = 'SUPERSEDED'::text) = (superseded_at IS NOT NULL)) AND ((status = 'CANCELLED'::text) = (cancelled_at IS NOT NULL)))),
    CONSTRAINT ck_vendor_payout_accounts_pending_expiry CHECK (((status <> 'PENDING_OTP'::text) OR (expires_at IS NOT NULL))),
    CONSTRAINT ck_vendor_payout_accounts_send_count CHECK ((otp_send_count >= 0)),
    CONSTRAINT ck_vendor_payout_accounts_status CHECK ((status = ANY (ARRAY['PENDING_OTP'::text, 'ACTIVE'::text, 'SUPERSEDED'::text, 'CANCELLED'::text, 'EXPIRED'::text])))
);

ALTER TABLE ONLY public.vendor_payout_accounts FORCE ROW LEVEL SECURITY;


--
-- Name: vendor_suspensions; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.vendor_suspensions (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    vendor_id uuid NOT NULL,
    reason text NOT NULL,
    source text DEFAULT 'MANUAL'::text NOT NULL,
    starts_at timestamp with time zone DEFAULT now() NOT NULL,
    min_lifted_at timestamp with time zone NOT NULL,
    lifted_at timestamp with time zone,
    lifted_by_user_id uuid,
    lift_note text,
    created_by_user_id uuid NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT ck_vendor_suspensions_lift_actor CHECK (((lifted_at IS NULL) = (lifted_by_user_id IS NULL))),
    CONSTRAINT ck_vendor_suspensions_lift_after_min CHECK (((lifted_at IS NULL) OR (lifted_at >= min_lifted_at))),
    CONSTRAINT ck_vendor_suspensions_min_duration CHECK ((min_lifted_at >= (starts_at + '7 days'::interval))),
    CONSTRAINT ck_vendor_suspensions_reason CHECK ((length(btrim(reason)) > 0)),
    CONSTRAINT ck_vendor_suspensions_source CHECK ((source = 'MANUAL'::text))
);

ALTER TABLE ONLY public.vendor_suspensions FORCE ROW LEVEL SECURITY;


--
-- Name: vendor_vouchers; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.vendor_vouchers (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    vendor_id uuid NOT NULL,
    code text NOT NULL,
    title text NOT NULL,
    description text,
    discount_type text DEFAULT 'PERCENTAGE'::text NOT NULL,
    discount_value integer NOT NULL,
    min_order_value_minor bigint DEFAULT 0 NOT NULL,
    max_discount_minor bigint,
    usage_limit integer,
    used_count integer DEFAULT 0 NOT NULL,
    starts_at timestamp with time zone DEFAULT now() NOT NULL,
    expires_at timestamp with time zone NOT NULL,
    is_active boolean DEFAULT true NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    deleted_at timestamp with time zone,
    CONSTRAINT ck_vendor_vouchers_discount_type CHECK ((discount_type = ANY (ARRAY['PERCENTAGE'::text, 'FIXED_AMOUNT'::text]))),
    CONSTRAINT ck_vendor_vouchers_discount_value CHECK ((discount_value > 0)),
    CONSTRAINT ck_vendor_vouchers_min_order CHECK ((min_order_value_minor >= 0)),
    CONSTRAINT ck_vendor_vouchers_used_count CHECK ((used_count >= 0)),
    CONSTRAINT ck_vendor_vouchers_validity_window CHECK ((expires_at > starts_at))
);

ALTER TABLE ONLY public.vendor_vouchers FORCE ROW LEVEL SECURITY;


--
-- Name: vendors; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.vendors (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    name text NOT NULL,
    slug text NOT NULL,
    is_active boolean DEFAULT false NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    deleted_at timestamp with time zone,
    display_name text,
    entity_type text,
    tax_id text,
    hotline text,
    legal_representative_name text,
    address_province text,
    address_district text,
    address_ward text,
    address_detail text,
    operational_status text DEFAULT 'ONBOARDING'::text NOT NULL,
    description text,
    logo_asset_id uuid,
    cover_asset_id uuid,
    province_id uuid,
    is_featured boolean DEFAULT false NOT NULL,
    featured_sort_order integer DEFAULT 0 NOT NULL,
    follower_count integer DEFAULT 0 NOT NULL,
    chat_response_rate integer DEFAULT 0 NOT NULL,
    farmer_count integer DEFAULT 0 NOT NULL,
    total_sold_count integer DEFAULT 0 NOT NULL,
    CONSTRAINT ck_vendors_chat_response_rate CHECK (((chat_response_rate >= 0) AND (chat_response_rate <= 100))),
    CONSTRAINT ck_vendors_farmer_count CHECK ((farmer_count >= 0)),
    CONSTRAINT ck_vendors_featured_sort_order CHECK ((featured_sort_order >= 0)),
    CONSTRAINT ck_vendors_follower_count CHECK ((follower_count >= 0)),
    CONSTRAINT ck_vendors_operational_status CHECK ((operational_status = ANY (ARRAY['ONBOARDING'::text, 'READY_FOR_SALE'::text, 'OFFLINE'::text]))),
    CONSTRAINT ck_vendors_total_sold_count CHECK ((total_sold_count >= 0))
);

ALTER TABLE ONLY public.vendors FORCE ROW LEVEL SECURITY;


--
-- Name: wards; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.wards (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    code text NOT NULL,
    name text NOT NULL,
    province_id uuid NOT NULL,
    is_active boolean DEFAULT false NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT ck_wards_code CHECK ((length(btrim(code)) > 0)),
    CONSTRAINT ck_wards_name CHECK ((length(btrim(name)) > 0))
);

ALTER TABLE ONLY public.wards FORCE ROW LEVEL SECURITY;


--
-- Name: webhook_events; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.webhook_events (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    source text NOT NULL,
    external_event_id text NOT NULL,
    event_type text NOT NULL,
    signature_valid boolean DEFAULT false NOT NULL,
    signature_raw text,
    payload_sha256 text NOT NULL,
    payload jsonb NOT NULL,
    status text DEFAULT 'RECEIVED'::text NOT NULL,
    order_id uuid,
    payment_id uuid,
    error_message text,
    received_at timestamp with time zone DEFAULT now() NOT NULL,
    processed_at timestamp with time zone,
    CONSTRAINT ck_webhook_events_source CHECK ((source = ANY (ARRAY['PAYOS'::text, 'VNPAY'::text, 'MOMO'::text, 'ZALOPAY'::text]))),
    CONSTRAINT ck_webhook_events_status CHECK ((status = ANY (ARRAY['RECEIVED'::text, 'PROCESSED'::text, 'FAILED'::text, 'IGNORED'::text])))
);

ALTER TABLE ONLY public.webhook_events FORCE ROW LEVEL SECURITY;


--
-- Name: financial_ledger_entries sequence_no; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.financial_ledger_entries ALTER COLUMN sequence_no SET DEFAULT nextval('public.financial_ledger_entries_sequence_no_seq'::regclass);


--
-- Name: vendor_application_events id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.vendor_application_events ALTER COLUMN id SET DEFAULT nextval('public.vendor_application_events_id_seq'::regclass);


--
-- Name: vendor_ledger_entries sequence_no; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.vendor_ledger_entries ALTER COLUMN sequence_no SET DEFAULT nextval('public.vendor_ledger_entries_sequence_no_seq'::regclass);


--
-- Name: audit_logs audit_logs_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.audit_logs
    ADD CONSTRAINT audit_logs_pkey PRIMARY KEY (id);


--
-- Name: banks banks_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.banks
    ADD CONSTRAINT banks_pkey PRIMARY KEY (id);


--
-- Name: banners banners_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.banners
    ADD CONSTRAINT banners_pkey PRIMARY KEY (id);


--
-- Name: browsing_sessions browsing_sessions_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.browsing_sessions
    ADD CONSTRAINT browsing_sessions_pkey PRIMARY KEY (id);


--
-- Name: carrier_call_logs carrier_call_logs_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.carrier_call_logs
    ADD CONSTRAINT carrier_call_logs_pkey PRIMARY KEY (id);


--
-- Name: carrier_reconciliations carrier_reconciliations_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.carrier_reconciliations
    ADD CONSTRAINT carrier_reconciliations_pkey PRIMARY KEY (id);


--
-- Name: cart_items cart_items_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.cart_items
    ADD CONSTRAINT cart_items_pkey PRIMARY KEY (id);


--
-- Name: cart_vendor_vouchers cart_vendor_vouchers_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.cart_vendor_vouchers
    ADD CONSTRAINT cart_vendor_vouchers_pkey PRIMARY KEY (id);


--
-- Name: carts carts_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.carts
    ADD CONSTRAINT carts_pkey PRIMARY KEY (id);


--
-- Name: categories categories_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.categories
    ADD CONSTRAINT categories_pkey PRIMARY KEY (id);


--
-- Name: chat_conversations chat_conversations_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.chat_conversations
    ADD CONSTRAINT chat_conversations_pkey PRIMARY KEY (id);


--
-- Name: chat_messages chat_messages_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.chat_messages
    ADD CONSTRAINT chat_messages_pkey PRIMARY KEY (id);


--
-- Name: dispute_evidence dispute_evidence_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.dispute_evidence
    ADD CONSTRAINT dispute_evidence_pkey PRIMARY KEY (id);


--
-- Name: disputes disputes_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.disputes
    ADD CONSTRAINT disputes_pkey PRIMARY KEY (id);


--
-- Name: flash_sales ex_flash_sales_published_schedule; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.flash_sales
    ADD CONSTRAINT ex_flash_sales_published_schedule EXCLUDE USING gist (tstzrange(starts_at, ends_at, '[)'::text) WITH &&) WHERE (((status = 'PUBLISHED'::text) AND (deleted_at IS NULL)));


--
-- Name: financial_ledger_entries financial_ledger_entries_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.financial_ledger_entries
    ADD CONSTRAINT financial_ledger_entries_pkey PRIMARY KEY (id);


--
-- Name: flash_sale_products flash_sale_products_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.flash_sale_products
    ADD CONSTRAINT flash_sale_products_pkey PRIMARY KEY (id);


--
-- Name: flash_sales flash_sales_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.flash_sales
    ADD CONSTRAINT flash_sales_pkey PRIMARY KEY (id);


--
-- Name: home_sections home_sections_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.home_sections
    ADD CONSTRAINT home_sections_pkey PRIMARY KEY (id);


--
-- Name: media_assets media_assets_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.media_assets
    ADD CONSTRAINT media_assets_pkey PRIMARY KEY (id);


--
-- Name: order_items order_items_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.order_items
    ADD CONSTRAINT order_items_pkey PRIMARY KEY (id);


--
-- Name: order_state_history order_state_history_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.order_state_history
    ADD CONSTRAINT order_state_history_pkey PRIMARY KEY (id);


--
-- Name: orders orders_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.orders
    ADD CONSTRAINT orders_pkey PRIMARY KEY (id);


--
-- Name: outbox_events outbox_events_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.outbox_events
    ADD CONSTRAINT outbox_events_pkey PRIMARY KEY (id);


--
-- Name: payments payments_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.payments
    ADD CONSTRAINT payments_pkey PRIMARY KEY (id);


--
-- Name: payout_batches payout_batches_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.payout_batches
    ADD CONSTRAINT payout_batches_pkey PRIMARY KEY (id);


--
-- Name: payout_item_sub_orders payout_item_sub_orders_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.payout_item_sub_orders
    ADD CONSTRAINT payout_item_sub_orders_pkey PRIMARY KEY (payout_item_id, sub_order_id);


--
-- Name: payout_items payout_items_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.payout_items
    ADD CONSTRAINT payout_items_pkey PRIMARY KEY (id);


--
-- Name: home_section_products pk_home_section_products; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.home_section_products
    ADD CONSTRAINT pk_home_section_products PRIMARY KEY (section_id, product_id);


--
-- Name: platform_promotion_budgets platform_promotion_budgets_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.platform_promotion_budgets
    ADD CONSTRAINT platform_promotion_budgets_pkey PRIMARY KEY (month);


--
-- Name: platform_vouchers platform_vouchers_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.platform_vouchers
    ADD CONSTRAINT platform_vouchers_pkey PRIMARY KEY (id);


--
-- Name: product_certifications product_certifications_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.product_certifications
    ADD CONSTRAINT product_certifications_pkey PRIMARY KEY (id);


--
-- Name: product_images product_images_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.product_images
    ADD CONSTRAINT product_images_pkey PRIMARY KEY (id);


--
-- Name: product_interactions product_interactions_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.product_interactions
    ADD CONSTRAINT product_interactions_pkey PRIMARY KEY (id);


--
-- Name: product_variants product_variants_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.product_variants
    ADD CONSTRAINT product_variants_pkey PRIMARY KEY (id);


--
-- Name: products products_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.products
    ADD CONSTRAINT products_pkey PRIMARY KEY (id);


--
-- Name: products_reviews products_reviews_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.products_reviews
    ADD CONSTRAINT products_reviews_pkey PRIMARY KEY (id);


--
-- Name: provinces provinces_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.provinces
    ADD CONSTRAINT provinces_pkey PRIMARY KEY (id);


--
-- Name: refunds refunds_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.refunds
    ADD CONSTRAINT refunds_pkey PRIMARY KEY (id);


--
-- Name: regions regions_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.regions
    ADD CONSTRAINT regions_pkey PRIMARY KEY (id);


--
-- Name: rto_assessments rto_assessments_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.rto_assessments
    ADD CONSTRAINT rto_assessments_pkey PRIMARY KEY (id);


--
-- Name: sessions sessions_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.sessions
    ADD CONSTRAINT sessions_pkey PRIMARY KEY (id);


--
-- Name: shipments shipments_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.shipments
    ADD CONSTRAINT shipments_pkey PRIMARY KEY (id);


--
-- Name: shipping_adjustments shipping_adjustments_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.shipping_adjustments
    ADD CONSTRAINT shipping_adjustments_pkey PRIMARY KEY (id);


--
-- Name: stock_reservations stock_reservations_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.stock_reservations
    ADD CONSTRAINT stock_reservations_pkey PRIMARY KEY (id);


--
-- Name: stories stories_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.stories
    ADD CONSTRAINT stories_pkey PRIMARY KEY (id);


--
-- Name: sub_orders sub_orders_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.sub_orders
    ADD CONSTRAINT sub_orders_pkey PRIMARY KEY (id);


--
-- Name: support_ticket_messages support_ticket_messages_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.support_ticket_messages
    ADD CONSTRAINT support_ticket_messages_pkey PRIMARY KEY (id);


--
-- Name: support_tickets support_tickets_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.support_tickets
    ADD CONSTRAINT support_tickets_pkey PRIMARY KEY (id);


--
-- Name: tax_exports tax_exports_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.tax_exports
    ADD CONSTRAINT tax_exports_pkey PRIMARY KEY (id);


--
-- Name: tax_validation_issues tax_validation_issues_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.tax_validation_issues
    ADD CONSTRAINT tax_validation_issues_pkey PRIMARY KEY (id);


--
-- Name: banks uq_banks_code; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.banks
    ADD CONSTRAINT uq_banks_code UNIQUE (code);


--
-- Name: browsing_sessions uq_browsing_sessions_token_hash; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.browsing_sessions
    ADD CONSTRAINT uq_browsing_sessions_token_hash UNIQUE (token_hash);


--
-- Name: categories uq_categories_slug; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.categories
    ADD CONSTRAINT uq_categories_slug UNIQUE (slug);


--
-- Name: chat_conversations uq_chat_conversations_customer_vendor; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.chat_conversations
    ADD CONSTRAINT uq_chat_conversations_customer_vendor UNIQUE (customer_id, vendor_id);


--
-- Name: flash_sales uq_flash_sales_slug; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.flash_sales
    ADD CONSTRAINT uq_flash_sales_slug UNIQUE (slug);


--
-- Name: media_assets uq_media_assets_storage_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.media_assets
    ADD CONSTRAINT uq_media_assets_storage_key UNIQUE (storage_key);


--
-- Name: product_variants uq_product_variants_vendor_sku; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.product_variants
    ADD CONSTRAINT uq_product_variants_vendor_sku UNIQUE (vendor_id, sku);


--
-- Name: products uq_products_id_vendor_id; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.products
    ADD CONSTRAINT uq_products_id_vendor_id UNIQUE (id, vendor_id);


--
-- Name: products uq_products_slug; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.products
    ADD CONSTRAINT uq_products_slug UNIQUE (slug);


--
-- Name: provinces uq_provinces_code; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.provinces
    ADD CONSTRAINT uq_provinces_code UNIQUE (code);


--
-- Name: regions uq_regions_code; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.regions
    ADD CONSTRAINT uq_regions_code UNIQUE (code);


--
-- Name: regions uq_regions_slug; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.regions
    ADD CONSTRAINT uq_regions_slug UNIQUE (slug);


--
-- Name: sessions uq_sessions_token_hash; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.sessions
    ADD CONSTRAINT uq_sessions_token_hash UNIQUE (token_hash);


--
-- Name: stories uq_stories_slug; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.stories
    ADD CONSTRAINT uq_stories_slug UNIQUE (slug);


--
-- Name: user_oauth_accounts uq_user_oauth_accounts_provider_account; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.user_oauth_accounts
    ADD CONSTRAINT uq_user_oauth_accounts_provider_account UNIQUE (provider, provider_account_id);


--
-- Name: user_oauth_accounts uq_user_oauth_accounts_user_provider; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.user_oauth_accounts
    ADD CONSTRAINT uq_user_oauth_accounts_user_provider UNIQUE (user_id, provider);


--
-- Name: users uq_users_email; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.users
    ADD CONSTRAINT uq_users_email UNIQUE (email);


--
-- Name: vendor_ai_quotas uq_vendor_ai_quotas_vendor_id; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.vendor_ai_quotas
    ADD CONSTRAINT uq_vendor_ai_quotas_vendor_id UNIQUE (vendor_id);


--
-- Name: vendors uq_vendors_slug; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.vendors
    ADD CONSTRAINT uq_vendors_slug UNIQUE (slug);


--
-- Name: wards uq_wards_code; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.wards
    ADD CONSTRAINT uq_wards_code UNIQUE (code);


--
-- Name: user_addresses user_addresses_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.user_addresses
    ADD CONSTRAINT user_addresses_pkey PRIMARY KEY (id);


--
-- Name: user_bank_accounts user_bank_accounts_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.user_bank_accounts
    ADD CONSTRAINT user_bank_accounts_pkey PRIMARY KEY (id);


--
-- Name: user_notifications user_notifications_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.user_notifications
    ADD CONSTRAINT user_notifications_pkey PRIMARY KEY (id);


--
-- Name: user_oauth_accounts user_oauth_accounts_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.user_oauth_accounts
    ADD CONSTRAINT user_oauth_accounts_pkey PRIMARY KEY (id);


--
-- Name: user_payment_cards user_payment_cards_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.user_payment_cards
    ADD CONSTRAINT user_payment_cards_pkey PRIMARY KEY (id);


--
-- Name: users users_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.users
    ADD CONSTRAINT users_pkey PRIMARY KEY (id);


--
-- Name: vendor_ai_purchases vendor_ai_purchases_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.vendor_ai_purchases
    ADD CONSTRAINT vendor_ai_purchases_pkey PRIMARY KEY (id);


--
-- Name: vendor_ai_quotas vendor_ai_quotas_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.vendor_ai_quotas
    ADD CONSTRAINT vendor_ai_quotas_pkey PRIMARY KEY (id);


--
-- Name: vendor_application_documents vendor_application_documents_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.vendor_application_documents
    ADD CONSTRAINT vendor_application_documents_pkey PRIMARY KEY (id);


--
-- Name: vendor_application_events vendor_application_events_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.vendor_application_events
    ADD CONSTRAINT vendor_application_events_pkey PRIMARY KEY (id);


--
-- Name: vendor_application_products vendor_application_products_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.vendor_application_products
    ADD CONSTRAINT vendor_application_products_pkey PRIMARY KEY (id);


--
-- Name: vendor_applications vendor_applications_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.vendor_applications
    ADD CONSTRAINT vendor_applications_pkey PRIMARY KEY (id);


--
-- Name: vendor_certifications vendor_certifications_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.vendor_certifications
    ADD CONSTRAINT vendor_certifications_pkey PRIMARY KEY (id);


--
-- Name: vendor_collection_products vendor_collection_products_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.vendor_collection_products
    ADD CONSTRAINT vendor_collection_products_pkey PRIMARY KEY (id);


--
-- Name: vendor_collections vendor_collections_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.vendor_collections
    ADD CONSTRAINT vendor_collections_pkey PRIMARY KEY (id);


--
-- Name: vendor_ledger_entries vendor_ledger_entries_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.vendor_ledger_entries
    ADD CONSTRAINT vendor_ledger_entries_pkey PRIMARY KEY (id);


--
-- Name: vendor_memberships vendor_memberships_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.vendor_memberships
    ADD CONSTRAINT vendor_memberships_pkey PRIMARY KEY (id);


--
-- Name: vendor_payout_accounts vendor_payout_accounts_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.vendor_payout_accounts
    ADD CONSTRAINT vendor_payout_accounts_pkey PRIMARY KEY (id);


--
-- Name: vendor_suspensions vendor_suspensions_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.vendor_suspensions
    ADD CONSTRAINT vendor_suspensions_pkey PRIMARY KEY (id);


--
-- Name: vendor_vouchers vendor_vouchers_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.vendor_vouchers
    ADD CONSTRAINT vendor_vouchers_pkey PRIMARY KEY (id);


--
-- Name: vendors vendors_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.vendors
    ADD CONSTRAINT vendors_pkey PRIMARY KEY (id);


--
-- Name: wards wards_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.wards
    ADD CONSTRAINT wards_pkey PRIMARY KEY (id);


--
-- Name: webhook_events webhook_events_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.webhook_events
    ADD CONSTRAINT webhook_events_pkey PRIMARY KEY (id);


--
-- Name: idx_audit_logs_actor_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_audit_logs_actor_id ON public.audit_logs USING btree (actor_id);


--
-- Name: idx_audit_logs_created_at; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_audit_logs_created_at ON public.audit_logs USING btree (created_at);


--
-- Name: idx_audit_logs_resource_action_created; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_audit_logs_resource_action_created ON public.audit_logs USING btree (resource_type, resource_id, action, created_at DESC NULLS LAST);


--
-- Name: idx_audit_logs_vendor_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_audit_logs_vendor_id ON public.audit_logs USING btree (vendor_id);


--
-- Name: idx_banks_public_order; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_banks_public_order ON public.banks USING btree (sort_order, id) WHERE (is_active = true);


--
-- Name: idx_banners_desktop_asset_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_banners_desktop_asset_id ON public.banners USING btree (desktop_asset_id);


--
-- Name: idx_banners_mobile_asset_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_banners_mobile_asset_id ON public.banners USING btree (mobile_asset_id);


--
-- Name: idx_banners_public_placement_sort; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_banners_public_placement_sort ON public.banners USING btree (placement, sort_order, id) WHERE ((status = 'PUBLISHED'::text) AND (deleted_at IS NULL));


--
-- Name: idx_browsing_sessions_expires_at; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_browsing_sessions_expires_at ON public.browsing_sessions USING btree (expires_at);


--
-- Name: idx_browsing_sessions_revoked_at; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_browsing_sessions_revoked_at ON public.browsing_sessions USING btree (revoked_at) WHERE (revoked_at IS NOT NULL);


--
-- Name: idx_carrier_call_logs_assessment; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_carrier_call_logs_assessment ON public.carrier_call_logs USING btree (rto_assessment_id) WHERE (rto_assessment_id IS NOT NULL);


--
-- Name: idx_carrier_call_logs_shipment_called; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_carrier_call_logs_shipment_called ON public.carrier_call_logs USING btree (shipment_id, called_at);


--
-- Name: idx_carrier_reconciliations_carrier_status; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_carrier_reconciliations_carrier_status ON public.carrier_reconciliations USING btree (carrier_code, status);


--
-- Name: idx_carrier_reconciliations_settled_at; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_carrier_reconciliations_settled_at ON public.carrier_reconciliations USING btree (settled_at);


--
-- Name: idx_cart_items_cart_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_cart_items_cart_id ON public.cart_items USING btree (cart_id);


--
-- Name: idx_cart_items_cart_vendor; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_cart_items_cart_vendor ON public.cart_items USING btree (cart_id, vendor_id);


--
-- Name: idx_cart_items_variant_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_cart_items_variant_id ON public.cart_items USING btree (variant_id);


--
-- Name: idx_cart_vendor_vouchers_cart_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_cart_vendor_vouchers_cart_id ON public.cart_vendor_vouchers USING btree (cart_id);


--
-- Name: idx_cart_vendor_vouchers_voucher_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_cart_vendor_vouchers_voucher_id ON public.cart_vendor_vouchers USING btree (vendor_voucher_id);


--
-- Name: idx_carts_applied_platform_voucher_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_carts_applied_platform_voucher_id ON public.carts USING btree (applied_platform_voucher_id);


--
-- Name: idx_carts_selected_address_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_carts_selected_address_id ON public.carts USING btree (selected_address_id);


--
-- Name: idx_categories_image_asset_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_categories_image_asset_id ON public.categories USING btree (image_asset_id);


--
-- Name: idx_categories_parent_order; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_categories_parent_order ON public.categories USING btree (parent_id, sort_order, id);


--
-- Name: idx_categories_public_order; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_categories_public_order ON public.categories USING btree (sort_order, id) WHERE ((is_active = true) AND (deleted_at IS NULL));


--
-- Name: idx_chat_conversations_customer_last_msg; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_chat_conversations_customer_last_msg ON public.chat_conversations USING btree (customer_id, last_message_at);


--
-- Name: idx_chat_conversations_vendor_last_msg; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_chat_conversations_vendor_last_msg ON public.chat_conversations USING btree (vendor_id, last_message_at);


--
-- Name: idx_chat_messages_conversation_created; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_chat_messages_conversation_created ON public.chat_messages USING btree (conversation_id, created_at);


--
-- Name: idx_chat_messages_unread; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_chat_messages_unread ON public.chat_messages USING btree (conversation_id, is_read);


--
-- Name: idx_dispute_evidence_dispute; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_dispute_evidence_dispute ON public.dispute_evidence USING btree (dispute_id, created_at);


--
-- Name: idx_dispute_evidence_media_asset; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_dispute_evidence_media_asset ON public.dispute_evidence USING btree (media_asset_id) WHERE (media_asset_id IS NOT NULL);


--
-- Name: idx_dispute_evidence_submitted_by; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_dispute_evidence_submitted_by ON public.dispute_evidence USING btree (submitted_by_user_id) WHERE (submitted_by_user_id IS NOT NULL);


--
-- Name: idx_disputes_auto_resolve; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_disputes_auto_resolve ON public.disputes USING btree (auto_resolve_at) WHERE ((status = 'PENDING'::text) AND is_fast_track);


--
-- Name: idx_disputes_buyer_created; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_disputes_buyer_created ON public.disputes USING btree (buyer_id, created_at);


--
-- Name: idx_disputes_decide_by; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_disputes_decide_by ON public.disputes USING btree (decide_by_at) WHERE (status = 'PENDING'::text);


--
-- Name: idx_disputes_decided_by; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_disputes_decided_by ON public.disputes USING btree (decided_by_user_id) WHERE (decided_by_user_id IS NOT NULL);


--
-- Name: idx_disputes_retrieving_deadlines; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_disputes_retrieving_deadlines ON public.disputes USING btree (retrieval_pick_by_at, vendor_review_by_at) WHERE (status = 'RETRIEVING'::text);


--
-- Name: idx_disputes_return_shipment; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_disputes_return_shipment ON public.disputes USING btree (return_shipment_id) WHERE (return_shipment_id IS NOT NULL);


--
-- Name: idx_disputes_status_created; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_disputes_status_created ON public.disputes USING btree (status, created_at);


--
-- Name: idx_disputes_vendor; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_disputes_vendor ON public.disputes USING btree (vendor_id, created_at);


--
-- Name: idx_financial_ledger_bank_ref; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_financial_ledger_bank_ref ON public.financial_ledger_entries USING btree (bank_reference_code);


--
-- Name: idx_financial_ledger_bucket_seq; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_financial_ledger_bucket_seq ON public.financial_ledger_entries USING btree (account_bucket, sequence_no);


--
-- Name: idx_financial_ledger_order_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_financial_ledger_order_id ON public.financial_ledger_entries USING btree (order_id);


--
-- Name: idx_financial_ledger_payment_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_financial_ledger_payment_id ON public.financial_ledger_entries USING btree (payment_id);


--
-- Name: idx_flash_sale_products_campaign_sort; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_flash_sale_products_campaign_sort ON public.flash_sale_products USING btree (flash_sale_id, sort_order, id);


--
-- Name: idx_flash_sale_products_variant_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_flash_sale_products_variant_id ON public.flash_sale_products USING btree (variant_id);


--
-- Name: idx_flash_sales_published_schedule; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_flash_sales_published_schedule ON public.flash_sales USING btree (starts_at, ends_at) WHERE ((status = 'PUBLISHED'::text) AND (deleted_at IS NULL));


--
-- Name: idx_home_section_products_product_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_home_section_products_product_id ON public.home_section_products USING btree (product_id);


--
-- Name: idx_home_section_products_section_sort; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_home_section_products_section_sort ON public.home_section_products USING btree (section_id, sort_order);


--
-- Name: idx_home_sections_published_sort; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_home_sections_published_sort ON public.home_sections USING btree (is_published, sort_order);


--
-- Name: idx_media_assets_created_by_user_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_media_assets_created_by_user_id ON public.media_assets USING btree (created_by_user_id);


--
-- Name: idx_media_assets_public; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_media_assets_public ON public.media_assets USING btree (visibility, status, id) WHERE (deleted_at IS NULL);


--
-- Name: idx_media_assets_vendor_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_media_assets_vendor_id ON public.media_assets USING btree (vendor_id) WHERE (vendor_id IS NOT NULL);


--
-- Name: idx_order_items_buyer_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_order_items_buyer_id ON public.order_items USING btree (buyer_id);


--
-- Name: idx_order_items_order_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_order_items_order_id ON public.order_items USING btree (order_id);


--
-- Name: idx_order_items_sub_order_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_order_items_sub_order_id ON public.order_items USING btree (sub_order_id);


--
-- Name: idx_order_items_vendor_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_order_items_vendor_id ON public.order_items USING btree (vendor_id);


--
-- Name: idx_order_state_history_order_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_order_state_history_order_id ON public.order_state_history USING btree (order_id, created_at);


--
-- Name: idx_order_state_history_sub_order_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_order_state_history_sub_order_id ON public.order_state_history USING btree (sub_order_id, created_at);


--
-- Name: idx_orders_buyer_created_at; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_orders_buyer_created_at ON public.orders USING btree (buyer_id, created_at);


--
-- Name: idx_orders_status_expires_at; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_orders_status_expires_at ON public.orders USING btree (status, expires_at);


--
-- Name: idx_outbox_events_aggregate; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_outbox_events_aggregate ON public.outbox_events USING btree (aggregate_type, aggregate_id);


--
-- Name: idx_outbox_events_pending_retry; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_outbox_events_pending_retry ON public.outbox_events USING btree (status, next_retry_at);


--
-- Name: idx_payments_buyer_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_payments_buyer_id ON public.payments USING btree (buyer_id);


--
-- Name: idx_payments_order_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_payments_order_id ON public.payments USING btree (order_id);


--
-- Name: idx_payments_provider_txn; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_payments_provider_txn ON public.payments USING btree (provider, provider_txn_id);


--
-- Name: idx_payout_batches_approved_by; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_payout_batches_approved_by ON public.payout_batches USING btree (approved_by_user_id) WHERE (approved_by_user_id IS NOT NULL);


--
-- Name: idx_payout_batches_created_by; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_payout_batches_created_by ON public.payout_batches USING btree (created_by_user_id);


--
-- Name: idx_payout_batches_locked_by; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_payout_batches_locked_by ON public.payout_batches USING btree (locked_by_user_id) WHERE (locked_by_user_id IS NOT NULL);


--
-- Name: idx_payout_batches_status; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_payout_batches_status ON public.payout_batches USING btree (status, period_end);


--
-- Name: idx_payout_item_sub_orders_vendor; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_payout_item_sub_orders_vendor ON public.payout_item_sub_orders USING btree (vendor_id);


--
-- Name: idx_payout_items_approved_by; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_payout_items_approved_by ON public.payout_items USING btree (approved_by_user_id) WHERE (approved_by_user_id IS NOT NULL);


--
-- Name: idx_payout_items_batch_status; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_payout_items_batch_status ON public.payout_items USING btree (batch_id, status);


--
-- Name: idx_payout_items_source_application; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_payout_items_source_application ON public.payout_items USING btree (source_application_id) WHERE (source_application_id IS NOT NULL);


--
-- Name: idx_payout_items_vendor; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_payout_items_vendor ON public.payout_items USING btree (vendor_id, created_at);


--
-- Name: idx_platform_promotion_budgets_updated_by; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_platform_promotion_budgets_updated_by ON public.platform_promotion_budgets USING btree (updated_by_user_id);


--
-- Name: idx_platform_vouchers_active; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_platform_vouchers_active ON public.platform_vouchers USING btree (is_active, expires_at);


--
-- Name: idx_product_certifications_document_asset_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_product_certifications_document_asset_id ON public.product_certifications USING btree (document_asset_id);


--
-- Name: idx_product_certifications_product_vendor; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_product_certifications_product_vendor ON public.product_certifications USING btree (product_id, vendor_id);


--
-- Name: idx_product_certifications_vendor_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_product_certifications_vendor_id ON public.product_certifications USING btree (vendor_id);


--
-- Name: idx_product_certifications_verified_by_user_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_product_certifications_verified_by_user_id ON public.product_certifications USING btree (verified_by_user_id);


--
-- Name: idx_product_images_asset_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_product_images_asset_id ON public.product_images USING btree (asset_id);


--
-- Name: idx_product_images_product_sort; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_product_images_product_sort ON public.product_images USING btree (product_id, sort_order, id);


--
-- Name: idx_product_interactions_product_occurred; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_product_interactions_product_occurred ON public.product_interactions USING btree (product_id, occurred_at);


--
-- Name: idx_product_interactions_received_at; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_product_interactions_received_at ON public.product_interactions USING btree (received_at);


--
-- Name: idx_product_interactions_session_occurred; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_product_interactions_session_occurred ON public.product_interactions USING btree (browsing_session_id, occurred_at DESC NULLS LAST, id DESC NULLS LAST) WHERE (browsing_session_id IS NOT NULL);


--
-- Name: idx_product_interactions_user_occurred; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_product_interactions_user_occurred ON public.product_interactions USING btree (user_id, occurred_at DESC NULLS LAST, id DESC NULLS LAST) WHERE (user_id IS NOT NULL);


--
-- Name: idx_product_reviews_moderated_by; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_product_reviews_moderated_by ON public.products_reviews USING btree (moderated_by_user_id) WHERE (moderated_by_user_id IS NOT NULL);


--
-- Name: idx_product_reviews_product_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_product_reviews_product_id ON public.products_reviews USING btree (product_id);


--
-- Name: idx_product_reviews_rating; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_product_reviews_rating ON public.products_reviews USING btree (product_id, rating);


--
-- Name: idx_product_reviews_status_created; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_product_reviews_status_created ON public.products_reviews USING btree (product_id, status, created_at);


--
-- Name: idx_product_reviews_status_created_at; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_product_reviews_status_created_at ON public.products_reviews USING btree (status, created_at);


--
-- Name: idx_product_variants_product_vendor; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_product_variants_product_vendor ON public.product_variants USING btree (product_id, vendor_id);


--
-- Name: idx_products_category_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_products_category_id ON public.products USING btree (category_id);


--
-- Name: idx_products_featured; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_products_featured ON public.products USING btree (featured_sort_order, id) WHERE ((status = 'PUBLISHED'::text) AND (is_featured = true) AND (deleted_at IS NULL));


--
-- Name: idx_products_origin_province_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_products_origin_province_id ON public.products USING btree (origin_province_id);


--
-- Name: idx_products_rejected_by_user_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_products_rejected_by_user_id ON public.products USING btree (rejected_by_user_id) WHERE (rejected_by_user_id IS NOT NULL);


--
-- Name: idx_products_vendor_created; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_products_vendor_created ON public.products USING btree (vendor_id, created_at, id);


--
-- Name: idx_provinces_public_name; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_provinces_public_name ON public.provinces USING btree (name, id) WHERE (is_active = true);


--
-- Name: idx_provinces_region_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_provinces_region_id ON public.provinces USING btree (region_id);


--
-- Name: idx_refunds_buyer_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_refunds_buyer_id ON public.refunds USING btree (buyer_id);


--
-- Name: idx_refunds_order_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_refunds_order_id ON public.refunds USING btree (order_id);


--
-- Name: idx_refunds_vendor_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_refunds_vendor_id ON public.refunds USING btree (vendor_id);


--
-- Name: idx_regions_public_order; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_regions_public_order ON public.regions USING btree (sort_order, id) WHERE (is_active = true);


--
-- Name: idx_rto_assessments_assessed_by; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_rto_assessments_assessed_by ON public.rto_assessments USING btree (assessed_by_user_id) WHERE (assessed_by_user_id IS NOT NULL);


--
-- Name: idx_rto_assessments_decide_by; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_rto_assessments_decide_by ON public.rto_assessments USING btree (decide_by_at) WHERE (status = 'PENDING'::text);


--
-- Name: idx_rto_assessments_status_created; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_rto_assessments_status_created ON public.rto_assessments USING btree (status, created_at);


--
-- Name: idx_rto_assessments_sub_order; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_rto_assessments_sub_order ON public.rto_assessments USING btree (sub_order_id);


--
-- Name: idx_rto_assessments_vendor; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_rto_assessments_vendor ON public.rto_assessments USING btree (vendor_id, status);


--
-- Name: idx_sessions_family_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_sessions_family_id ON public.sessions USING btree (family_id);


--
-- Name: idx_sessions_user_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_sessions_user_id ON public.sessions USING btree (user_id);


--
-- Name: idx_shipments_carrier_shipping_status; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_shipments_carrier_shipping_status ON public.shipments USING btree (carrier_code, shipping_status);


--
-- Name: idx_shipments_cod_status; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_shipments_cod_status ON public.shipments USING btree (cod_status);


--
-- Name: idx_shipments_order_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_shipments_order_id ON public.shipments USING btree (order_id);


--
-- Name: idx_shipments_reconciliation_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_shipments_reconciliation_id ON public.shipments USING btree (reconciliation_id);


--
-- Name: idx_shipments_sub_order_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_shipments_sub_order_id ON public.shipments USING btree (sub_order_id);


--
-- Name: idx_shipments_vendor_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_shipments_vendor_id ON public.shipments USING btree (vendor_id);


--
-- Name: idx_shipping_adjustments_created_by; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_shipping_adjustments_created_by ON public.shipping_adjustments USING btree (created_by_user_id);


--
-- Name: idx_shipping_adjustments_resolved_by; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_shipping_adjustments_resolved_by ON public.shipping_adjustments USING btree (resolved_by_user_id) WHERE (resolved_by_user_id IS NOT NULL);


--
-- Name: idx_shipping_adjustments_status_created; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_shipping_adjustments_status_created ON public.shipping_adjustments USING btree (status, created_at);


--
-- Name: idx_shipping_adjustments_sub_order; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_shipping_adjustments_sub_order ON public.shipping_adjustments USING btree (sub_order_id);


--
-- Name: idx_shipping_adjustments_vendor_status; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_shipping_adjustments_vendor_status ON public.shipping_adjustments USING btree (vendor_id, status);


--
-- Name: idx_stock_reservations_order_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_stock_reservations_order_id ON public.stock_reservations USING btree (order_id);


--
-- Name: idx_stock_reservations_status_expires; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_stock_reservations_status_expires ON public.stock_reservations USING btree (status, expires_at);


--
-- Name: idx_stock_reservations_variant_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_stock_reservations_variant_id ON public.stock_reservations USING btree (variant_id);


--
-- Name: idx_stories_cover_asset_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_stories_cover_asset_id ON public.stories USING btree (cover_asset_id);


--
-- Name: idx_stories_featured; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_stories_featured ON public.stories USING btree (featured_sort_order, id) WHERE ((status = 'PUBLISHED'::text) AND (is_featured = true) AND (deleted_at IS NULL));


--
-- Name: idx_stories_province_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_stories_province_id ON public.stories USING btree (province_id);


--
-- Name: idx_stories_published; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_stories_published ON public.stories USING btree (published_at, id) WHERE ((status = 'PUBLISHED'::text) AND (deleted_at IS NULL));


--
-- Name: idx_stories_vendor_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_stories_vendor_id ON public.stories USING btree (vendor_id);


--
-- Name: idx_sub_orders_buyer_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_sub_orders_buyer_id ON public.sub_orders USING btree (buyer_id);


--
-- Name: idx_sub_orders_escrow_release; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_sub_orders_escrow_release ON public.sub_orders USING btree (escrow_status, escrow_release_at);


--
-- Name: idx_sub_orders_order_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_sub_orders_order_id ON public.sub_orders USING btree (order_id);


--
-- Name: idx_sub_orders_vendor_payout; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_sub_orders_vendor_payout ON public.sub_orders USING btree (vendor_id, payout_status);


--
-- Name: idx_sub_orders_vendor_status; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_sub_orders_vendor_status ON public.sub_orders USING btree (vendor_id, status);


--
-- Name: idx_support_ticket_messages_ticket; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_support_ticket_messages_ticket ON public.support_ticket_messages USING btree (ticket_id, created_at);


--
-- Name: idx_support_tickets_category; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_support_tickets_category ON public.support_tickets USING btree (vendor_id, category);


--
-- Name: idx_support_tickets_customer; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_support_tickets_customer ON public.support_tickets USING btree (customer_user_id, created_at);


--
-- Name: idx_support_tickets_vendor_status; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_support_tickets_vendor_status ON public.support_tickets USING btree (vendor_id, status, created_at);


--
-- Name: idx_tax_exports_period; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_tax_exports_period ON public.tax_exports USING btree (period_quarter, created_at);


--
-- Name: idx_tax_exports_requested_by; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_tax_exports_requested_by ON public.tax_exports USING btree (requested_by_user_id);


--
-- Name: idx_tax_validation_issues_period_status; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_tax_validation_issues_period_status ON public.tax_validation_issues USING btree (period_quarter, status);


--
-- Name: idx_tax_validation_issues_resolved_by; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_tax_validation_issues_resolved_by ON public.tax_validation_issues USING btree (resolved_by_user_id) WHERE (resolved_by_user_id IS NOT NULL);


--
-- Name: idx_tax_validation_issues_vendor; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_tax_validation_issues_vendor ON public.tax_validation_issues USING btree (vendor_id);


--
-- Name: idx_user_addresses_province_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_user_addresses_province_id ON public.user_addresses USING btree (province_id);


--
-- Name: idx_user_addresses_user_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_user_addresses_user_id ON public.user_addresses USING btree (user_id);


--
-- Name: idx_user_bank_accounts_user_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_user_bank_accounts_user_id ON public.user_bank_accounts USING btree (user_id);


--
-- Name: idx_user_notifications_user_created; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_user_notifications_user_created ON public.user_notifications USING btree (user_id, created_at);


--
-- Name: idx_user_notifications_user_unread; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_user_notifications_user_unread ON public.user_notifications USING btree (user_id, is_read) WHERE (is_read = false);


--
-- Name: idx_user_oauth_accounts_user_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_user_oauth_accounts_user_id ON public.user_oauth_accounts USING btree (user_id);


--
-- Name: idx_user_payment_cards_user_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_user_payment_cards_user_id ON public.user_payment_cards USING btree (user_id);


--
-- Name: idx_users_vendor_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_users_vendor_id ON public.users USING btree (vendor_id);


--
-- Name: idx_vendor_ai_purchases_vendor_created; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_vendor_ai_purchases_vendor_created ON public.vendor_ai_purchases USING btree (vendor_id, created_at);


--
-- Name: idx_vendor_app_documents_app_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_vendor_app_documents_app_id ON public.vendor_application_documents USING btree (application_id);


--
-- Name: idx_vendor_app_events_app_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_vendor_app_events_app_id ON public.vendor_application_events USING btree (application_id);


--
-- Name: idx_vendor_app_products_app_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_vendor_app_products_app_id ON public.vendor_application_products USING btree (application_id);


--
-- Name: idx_vendor_applications_applicant; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_vendor_applications_applicant ON public.vendor_applications USING btree (applicant_user_id);


--
-- Name: idx_vendor_applications_assigned_reviewer; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_vendor_applications_assigned_reviewer ON public.vendor_applications USING btree (assigned_reviewer_id) WHERE (assigned_reviewer_id IS NOT NULL);


--
-- Name: idx_vendor_applications_escalated_to; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_vendor_applications_escalated_to ON public.vendor_applications USING btree (escalated_to) WHERE (escalated_to IS NOT NULL);


--
-- Name: idx_vendor_applications_review_due; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_vendor_applications_review_due ON public.vendor_applications USING btree (review_due_at);


--
-- Name: idx_vendor_applications_status; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_vendor_applications_status ON public.vendor_applications USING btree (status);


--
-- Name: idx_vendor_applications_tax_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_vendor_applications_tax_id ON public.vendor_applications USING btree (tax_id);


--
-- Name: idx_vendor_certifications_expires_at; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_vendor_certifications_expires_at ON public.vendor_certifications USING btree (expires_at);


--
-- Name: idx_vendor_certifications_vendor_status; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_vendor_certifications_vendor_status ON public.vendor_certifications USING btree (vendor_id, status);


--
-- Name: idx_vendor_collection_products_collection_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_vendor_collection_products_collection_id ON public.vendor_collection_products USING btree (collection_id);


--
-- Name: idx_vendor_collection_products_product_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_vendor_collection_products_product_id ON public.vendor_collection_products USING btree (product_id);


--
-- Name: idx_vendor_collections_active; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_vendor_collections_active ON public.vendor_collections USING btree (vendor_id, is_active, sort_order);


--
-- Name: idx_vendor_collections_vendor_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_vendor_collections_vendor_id ON public.vendor_collections USING btree (vendor_id);


--
-- Name: idx_vendor_ledger_sub_order_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_vendor_ledger_sub_order_id ON public.vendor_ledger_entries USING btree (sub_order_id);


--
-- Name: idx_vendor_ledger_vendor_seq; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_vendor_ledger_vendor_seq ON public.vendor_ledger_entries USING btree (vendor_id, sequence_no);


--
-- Name: idx_vendor_memberships_user_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_vendor_memberships_user_id ON public.vendor_memberships USING btree (user_id);


--
-- Name: idx_vendor_memberships_vendor_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_vendor_memberships_vendor_id ON public.vendor_memberships USING btree (vendor_id);


--
-- Name: idx_vendor_payout_accounts_bank; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_vendor_payout_accounts_bank ON public.vendor_payout_accounts USING btree (bank_code);


--
-- Name: idx_vendor_payout_accounts_requested_by; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_vendor_payout_accounts_requested_by ON public.vendor_payout_accounts USING btree (requested_by_user_id) WHERE (requested_by_user_id IS NOT NULL);


--
-- Name: idx_vendor_payout_accounts_source_application; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_vendor_payout_accounts_source_application ON public.vendor_payout_accounts USING btree (source_application_id) WHERE (source_application_id IS NOT NULL);


--
-- Name: idx_vendor_payout_accounts_vendor_created; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_vendor_payout_accounts_vendor_created ON public.vendor_payout_accounts USING btree (vendor_id, created_at);


--
-- Name: idx_vendor_suspensions_created_by; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_vendor_suspensions_created_by ON public.vendor_suspensions USING btree (created_by_user_id);


--
-- Name: idx_vendor_suspensions_lifted_by; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_vendor_suspensions_lifted_by ON public.vendor_suspensions USING btree (lifted_by_user_id);


--
-- Name: idx_vendor_suspensions_vendor_starts; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_vendor_suspensions_vendor_starts ON public.vendor_suspensions USING btree (vendor_id, starts_at);


--
-- Name: idx_vendor_vouchers_active; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_vendor_vouchers_active ON public.vendor_vouchers USING btree (vendor_id, is_active, expires_at);


--
-- Name: idx_vendor_vouchers_vendor_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_vendor_vouchers_vendor_id ON public.vendor_vouchers USING btree (vendor_id);


--
-- Name: idx_vendors_cover_asset_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_vendors_cover_asset_id ON public.vendors USING btree (cover_asset_id);


--
-- Name: idx_vendors_deleted_at; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_vendors_deleted_at ON public.vendors USING btree (deleted_at) WHERE (deleted_at IS NULL);


--
-- Name: idx_vendors_featured; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_vendors_featured ON public.vendors USING btree (featured_sort_order, id) WHERE ((is_featured = true) AND (is_active = true) AND (operational_status = 'READY_FOR_SALE'::text) AND (deleted_at IS NULL));


--
-- Name: idx_vendors_is_active; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_vendors_is_active ON public.vendors USING btree (is_active);


--
-- Name: idx_vendors_logo_asset_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_vendors_logo_asset_id ON public.vendors USING btree (logo_asset_id);


--
-- Name: idx_vendors_province_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_vendors_province_id ON public.vendors USING btree (province_id);


--
-- Name: idx_vendors_tax_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_vendors_tax_id ON public.vendors USING btree (tax_id);


--
-- Name: idx_wards_province_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_wards_province_id ON public.wards USING btree (province_id);


--
-- Name: idx_wards_public_name; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_wards_public_name ON public.wards USING btree (province_id, name, id) WHERE (is_active = true);


--
-- Name: idx_webhook_events_order_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_webhook_events_order_id ON public.webhook_events USING btree (order_id);


--
-- Name: idx_webhook_events_payment_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_webhook_events_payment_id ON public.webhook_events USING btree (payment_id);


--
-- Name: uq_carrier_reconciliations_code; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX uq_carrier_reconciliations_code ON public.carrier_reconciliations USING btree (reconciliation_code);


--
-- Name: uq_cart_items_cart_variant; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX uq_cart_items_cart_variant ON public.cart_items USING btree (cart_id, variant_id);


--
-- Name: uq_cart_vendor_vouchers_cart_vendor; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX uq_cart_vendor_vouchers_cart_vendor ON public.cart_vendor_vouchers USING btree (cart_id, vendor_id);


--
-- Name: uq_carts_guest_session_id; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX uq_carts_guest_session_id ON public.carts USING btree (browsing_session_id) WHERE ((browsing_session_id IS NOT NULL) AND (user_id IS NULL));


--
-- Name: uq_carts_user_id; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX uq_carts_user_id ON public.carts USING btree (user_id) WHERE (user_id IS NOT NULL);


--
-- Name: uq_disputes_code; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX uq_disputes_code ON public.disputes USING btree (dispute_code);


--
-- Name: uq_disputes_open_sub_order; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX uq_disputes_open_sub_order ON public.disputes USING btree (sub_order_id) WHERE (status = ANY (ARRAY['PENDING'::text, 'APPROVED_WITH_RETURN'::text, 'RETRIEVING'::text]));


--
-- Name: uq_disputes_refund; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX uq_disputes_refund ON public.disputes USING btree (refund_id) WHERE (refund_id IS NOT NULL);


--
-- Name: uq_financial_ledger_dedupe_key; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX uq_financial_ledger_dedupe_key ON public.financial_ledger_entries USING btree (dedupe_key);


--
-- Name: uq_financial_ledger_entry_hash; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX uq_financial_ledger_entry_hash ON public.financial_ledger_entries USING btree (entry_hash);


--
-- Name: uq_financial_ledger_sequence_no; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX uq_financial_ledger_sequence_no ON public.financial_ledger_entries USING btree (sequence_no);


--
-- Name: uq_flash_sale_products_live_variant; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX uq_flash_sale_products_live_variant ON public.flash_sale_products USING btree (flash_sale_id, variant_id) WHERE (deleted_at IS NULL);


--
-- Name: uq_orders_buyer_idempotency; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX uq_orders_buyer_idempotency ON public.orders USING btree (buyer_id, idempotency_key);


--
-- Name: uq_orders_numeric_order_code; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX uq_orders_numeric_order_code ON public.orders USING btree (numeric_order_code);


--
-- Name: uq_orders_order_code; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX uq_orders_order_code ON public.orders USING btree (order_code);


--
-- Name: uq_outbox_events_dedupe_key; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX uq_outbox_events_dedupe_key ON public.outbox_events USING btree (dedupe_key);


--
-- Name: uq_payments_numeric_payment_code; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX uq_payments_numeric_payment_code ON public.payments USING btree (numeric_payment_code);


--
-- Name: uq_payout_batches_code; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX uq_payout_batches_code ON public.payout_batches USING btree (batch_code);


--
-- Name: uq_payout_batches_live_period; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX uq_payout_batches_live_period ON public.payout_batches USING btree (period_start, period_end) WHERE (status <> 'CANCELLED'::text);


--
-- Name: uq_payout_item_sub_orders_sub_order; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX uq_payout_item_sub_orders_sub_order ON public.payout_item_sub_orders USING btree (sub_order_id);


--
-- Name: uq_payout_items_batch_vendor; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX uq_payout_items_batch_vendor ON public.payout_items USING btree (batch_id, vendor_id);


--
-- Name: uq_payout_items_id_vendor; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX uq_payout_items_id_vendor ON public.payout_items USING btree (id, vendor_id);


--
-- Name: uq_payout_items_payment_order_code; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX uq_payout_items_payment_order_code ON public.payout_items USING btree (payment_order_code) WHERE (payment_order_code IS NOT NULL);


--
-- Name: uq_platform_vouchers_code; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX uq_platform_vouchers_code ON public.platform_vouchers USING btree (code) WHERE (deleted_at IS NULL);


--
-- Name: uq_product_certifications_current; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX uq_product_certifications_current ON public.product_certifications USING btree (product_id) WHERE ((is_current = true) AND (deleted_at IS NULL));


--
-- Name: uq_product_certifications_id_product; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX uq_product_certifications_id_product ON public.product_certifications USING btree (id, product_id);


--
-- Name: uq_product_certifications_open_renewal; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX uq_product_certifications_open_renewal ON public.product_certifications USING btree (renews_certification_id) WHERE ((renews_certification_id IS NOT NULL) AND (status = ANY (ARRAY['PENDING'::text, 'NEED_INFO'::text])) AND (deleted_at IS NULL));


--
-- Name: uq_product_images_live_asset; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX uq_product_images_live_asset ON public.product_images USING btree (product_id, asset_id) WHERE (deleted_at IS NULL);


--
-- Name: uq_product_interactions_session_event; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX uq_product_interactions_session_event ON public.product_interactions USING btree (browsing_session_id, client_event_id) WHERE (browsing_session_id IS NOT NULL);


--
-- Name: uq_product_interactions_user_event; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX uq_product_interactions_user_event ON public.product_interactions USING btree (user_id, client_event_id) WHERE (user_id IS NOT NULL);


--
-- Name: uq_product_variants_active_default; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX uq_product_variants_active_default ON public.product_variants USING btree (product_id) WHERE ((is_default = true) AND (is_active = true) AND (deleted_at IS NULL));


--
-- Name: uq_refunds_refund_code; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX uq_refunds_refund_code ON public.refunds USING btree (refund_code);


--
-- Name: uq_rto_assessments_id_shipment; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX uq_rto_assessments_id_shipment ON public.rto_assessments USING btree (id, shipment_id);


--
-- Name: uq_rto_assessments_shipment; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX uq_rto_assessments_shipment ON public.rto_assessments USING btree (shipment_id);


--
-- Name: uq_shipments_forward_sub_order; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX uq_shipments_forward_sub_order ON public.shipments USING btree (sub_order_id) WHERE (direction = 'FORWARD'::text);


--
-- Name: uq_shipments_id_vendor; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX uq_shipments_id_vendor ON public.shipments USING btree (id, vendor_id);


--
-- Name: uq_shipments_tracking_code; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX uq_shipments_tracking_code ON public.shipments USING btree (tracking_code);


--
-- Name: uq_shipping_adjustments_shipment; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX uq_shipping_adjustments_shipment ON public.shipping_adjustments USING btree (shipment_id);


--
-- Name: uq_sub_orders_code; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX uq_sub_orders_code ON public.sub_orders USING btree (sub_order_code);


--
-- Name: uq_sub_orders_id_buyer; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX uq_sub_orders_id_buyer ON public.sub_orders USING btree (id, buyer_id);


--
-- Name: uq_sub_orders_id_vendor; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX uq_sub_orders_id_vendor ON public.sub_orders USING btree (id, vendor_id);


--
-- Name: uq_tax_validation_issues_open; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX uq_tax_validation_issues_open ON public.tax_validation_issues USING btree (vendor_id, period_quarter, field, issue_code) WHERE (status = 'OPEN'::text);


--
-- Name: uq_user_addresses_one_default; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX uq_user_addresses_one_default ON public.user_addresses USING btree (user_id) WHERE ((is_default = true) AND (deleted_at IS NULL));


--
-- Name: uq_vendor_ai_purchases_idempotency; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX uq_vendor_ai_purchases_idempotency ON public.vendor_ai_purchases USING btree (vendor_id, idempotency_key);


--
-- Name: uq_vendor_certifications_current; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX uq_vendor_certifications_current ON public.vendor_certifications USING btree (vendor_id, certification_type) WHERE ((is_current = true) AND (deleted_at IS NULL));


--
-- Name: uq_vendor_collection_products_collection_product; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX uq_vendor_collection_products_collection_product ON public.vendor_collection_products USING btree (collection_id, product_id);


--
-- Name: uq_vendor_collections_vendor_slug; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX uq_vendor_collections_vendor_slug ON public.vendor_collections USING btree (vendor_id, slug) WHERE (deleted_at IS NULL);


--
-- Name: uq_vendor_ledger_dedupe_key; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX uq_vendor_ledger_dedupe_key ON public.vendor_ledger_entries USING btree (dedupe_key);


--
-- Name: uq_vendor_ledger_sequence_no; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX uq_vendor_ledger_sequence_no ON public.vendor_ledger_entries USING btree (sequence_no);


--
-- Name: uq_vendor_memberships_user_vendor; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX uq_vendor_memberships_user_vendor ON public.vendor_memberships USING btree (user_id, vendor_id);


--
-- Name: uq_vendor_payout_accounts_active; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX uq_vendor_payout_accounts_active ON public.vendor_payout_accounts USING btree (vendor_id) WHERE (status = 'ACTIVE'::text);


--
-- Name: uq_vendor_payout_accounts_pending; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX uq_vendor_payout_accounts_pending ON public.vendor_payout_accounts USING btree (vendor_id) WHERE (status = 'PENDING_OTP'::text);


--
-- Name: uq_vendor_suspensions_open_vendor; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX uq_vendor_suspensions_open_vendor ON public.vendor_suspensions USING btree (vendor_id) WHERE (lifted_at IS NULL);


--
-- Name: uq_vendor_vouchers_vendor_code; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX uq_vendor_vouchers_vendor_code ON public.vendor_vouchers USING btree (vendor_id, code) WHERE (deleted_at IS NULL);


--
-- Name: uq_vendors_tax_id; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX uq_vendors_tax_id ON public.vendors USING btree (tax_id) WHERE (tax_id IS NOT NULL);


--
-- Name: uq_webhook_events_source_external_id; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX uq_webhook_events_source_external_id ON public.webhook_events USING btree (source, external_event_id);


--
-- Name: banks trg_banks_updated_at; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER trg_banks_updated_at BEFORE UPDATE ON public.banks FOR EACH ROW EXECUTE FUNCTION public.set_homepage_updated_at();


--
-- Name: banners trg_banners_updated_at; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER trg_banners_updated_at BEFORE UPDATE ON public.banners FOR EACH ROW EXECUTE FUNCTION public.set_homepage_updated_at();


--
-- Name: browsing_sessions trg_browsing_sessions_updated_at; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER trg_browsing_sessions_updated_at BEFORE UPDATE ON public.browsing_sessions FOR EACH ROW EXECUTE FUNCTION public.set_homepage_updated_at();


--
-- Name: categories trg_categories_updated_at; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER trg_categories_updated_at BEFORE UPDATE ON public.categories FOR EACH ROW EXECUTE FUNCTION public.set_homepage_updated_at();


--
-- Name: dispute_evidence trg_dispute_evidence_deny_non_admin_delete; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER trg_dispute_evidence_deny_non_admin_delete BEFORE DELETE ON public.dispute_evidence FOR EACH ROW EXECUTE FUNCTION public.deny_non_admin_delete();


--
-- Name: disputes trg_disputes_deny_non_admin_delete; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER trg_disputes_deny_non_admin_delete BEFORE DELETE ON public.disputes FOR EACH ROW EXECUTE FUNCTION public.deny_non_admin_delete();


--
-- Name: disputes trg_disputes_updated_at; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER trg_disputes_updated_at BEFORE UPDATE ON public.disputes FOR EACH ROW EXECUTE FUNCTION public.set_homepage_updated_at();


--
-- Name: flash_sale_products trg_flash_sale_products_updated_at; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER trg_flash_sale_products_updated_at BEFORE UPDATE ON public.flash_sale_products FOR EACH ROW EXECUTE FUNCTION public.set_homepage_updated_at();


--
-- Name: flash_sales trg_flash_sales_updated_at; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER trg_flash_sales_updated_at BEFORE UPDATE ON public.flash_sales FOR EACH ROW EXECUTE FUNCTION public.set_homepage_updated_at();


--
-- Name: home_sections trg_home_sections_updated_at; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER trg_home_sections_updated_at BEFORE UPDATE ON public.home_sections FOR EACH ROW EXECUTE FUNCTION public.set_homepage_updated_at();


--
-- Name: media_assets trg_media_assets_updated_at; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER trg_media_assets_updated_at BEFORE UPDATE ON public.media_assets FOR EACH ROW EXECUTE FUNCTION public.set_homepage_updated_at();


--
-- Name: media_assets trg_media_assets_vendor_guard; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER trg_media_assets_vendor_guard BEFORE UPDATE ON public.media_assets FOR EACH ROW EXECUTE FUNCTION public.media_assets_vendor_guard();


--
-- Name: payout_batches trg_payout_batches_updated_at; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER trg_payout_batches_updated_at BEFORE UPDATE ON public.payout_batches FOR EACH ROW EXECUTE FUNCTION public.set_homepage_updated_at();


--
-- Name: payout_item_sub_orders trg_payout_item_sub_orders_deny_non_admin_delete; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER trg_payout_item_sub_orders_deny_non_admin_delete BEFORE DELETE ON public.payout_item_sub_orders FOR EACH ROW EXECUTE FUNCTION public.deny_non_admin_delete();


--
-- Name: payout_items trg_payout_items_deny_non_admin_delete; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER trg_payout_items_deny_non_admin_delete BEFORE DELETE ON public.payout_items FOR EACH ROW EXECUTE FUNCTION public.deny_non_admin_delete();


--
-- Name: payout_items trg_payout_items_updated_at; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER trg_payout_items_updated_at BEFORE UPDATE ON public.payout_items FOR EACH ROW EXECUTE FUNCTION public.set_homepage_updated_at();


--
-- Name: product_certifications trg_product_certifications_updated_at; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER trg_product_certifications_updated_at BEFORE UPDATE ON public.product_certifications FOR EACH ROW EXECUTE FUNCTION public.set_homepage_updated_at();


--
-- Name: product_certifications trg_product_certifications_vendor_guard; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER trg_product_certifications_vendor_guard BEFORE INSERT OR UPDATE ON public.product_certifications FOR EACH ROW EXECUTE FUNCTION public.product_certifications_vendor_guard();


--
-- Name: product_images trg_product_images_updated_at; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER trg_product_images_updated_at BEFORE UPDATE ON public.product_images FOR EACH ROW EXECUTE FUNCTION public.set_homepage_updated_at();


--
-- Name: products_reviews trg_product_reviews_vendor_reply_guard; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER trg_product_reviews_vendor_reply_guard BEFORE UPDATE ON public.products_reviews FOR EACH ROW EXECUTE FUNCTION public.product_reviews_vendor_reply_guard();


--
-- Name: products_reviews trg_product_reviews_vendor_write_guard; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER trg_product_reviews_vendor_write_guard BEFORE INSERT OR DELETE ON public.products_reviews FOR EACH ROW EXECUTE FUNCTION public.product_reviews_vendor_write_guard();


--
-- Name: product_variants trg_product_variants_updated_at; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER trg_product_variants_updated_at BEFORE UPDATE ON public.product_variants FOR EACH ROW EXECUTE FUNCTION public.set_homepage_updated_at();


--
-- Name: products trg_products_updated_at; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER trg_products_updated_at BEFORE UPDATE ON public.products FOR EACH ROW EXECUTE FUNCTION public.set_homepage_updated_at();


--
-- Name: products trg_products_vendor_status_guard; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER trg_products_vendor_status_guard BEFORE UPDATE ON public.products FOR EACH ROW EXECUTE FUNCTION public.products_vendor_status_guard();


--
-- Name: provinces trg_provinces_updated_at; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER trg_provinces_updated_at BEFORE UPDATE ON public.provinces FOR EACH ROW EXECUTE FUNCTION public.set_homepage_updated_at();


--
-- Name: regions trg_regions_updated_at; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER trg_regions_updated_at BEFORE UPDATE ON public.regions FOR EACH ROW EXECUTE FUNCTION public.set_homepage_updated_at();


--
-- Name: rto_assessments trg_rto_assessments_deny_non_admin_delete; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER trg_rto_assessments_deny_non_admin_delete BEFORE DELETE ON public.rto_assessments FOR EACH ROW EXECUTE FUNCTION public.deny_non_admin_delete();


--
-- Name: rto_assessments trg_rto_assessments_updated_at; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER trg_rto_assessments_updated_at BEFORE UPDATE ON public.rto_assessments FOR EACH ROW EXECUTE FUNCTION public.set_homepage_updated_at();


--
-- Name: shipping_adjustments trg_shipping_adjustments_deny_non_admin_delete; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER trg_shipping_adjustments_deny_non_admin_delete BEFORE DELETE ON public.shipping_adjustments FOR EACH ROW EXECUTE FUNCTION public.deny_non_admin_delete();


--
-- Name: shipping_adjustments trg_shipping_adjustments_updated_at; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER trg_shipping_adjustments_updated_at BEFORE UPDATE ON public.shipping_adjustments FOR EACH ROW EXECUTE FUNCTION public.set_homepage_updated_at();


--
-- Name: stories trg_stories_updated_at; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER trg_stories_updated_at BEFORE UPDATE ON public.stories FOR EACH ROW EXECUTE FUNCTION public.set_homepage_updated_at();


--
-- Name: support_tickets trg_support_tickets_escalation_guard; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER trg_support_tickets_escalation_guard BEFORE UPDATE ON public.support_tickets FOR EACH ROW EXECUTE FUNCTION public.support_tickets_escalation_guard();


--
-- Name: tax_validation_issues trg_tax_validation_issues_updated_at; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER trg_tax_validation_issues_updated_at BEFORE UPDATE ON public.tax_validation_issues FOR EACH ROW EXECUTE FUNCTION public.set_homepage_updated_at();


--
-- Name: vendor_ai_purchases trg_vendor_ai_purchases_deny_non_admin_delete; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER trg_vendor_ai_purchases_deny_non_admin_delete BEFORE DELETE ON public.vendor_ai_purchases FOR EACH ROW EXECUTE FUNCTION public.deny_non_admin_delete();


--
-- Name: vendor_ai_quotas trg_vendor_ai_quotas_deny_non_admin_delete; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER trg_vendor_ai_quotas_deny_non_admin_delete BEFORE DELETE ON public.vendor_ai_quotas FOR EACH ROW EXECUTE FUNCTION public.deny_non_admin_delete();


--
-- Name: vendor_ai_quotas trg_vendor_ai_quotas_updated_at; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER trg_vendor_ai_quotas_updated_at BEFORE UPDATE ON public.vendor_ai_quotas FOR EACH ROW EXECUTE FUNCTION public.set_homepage_updated_at();


--
-- Name: vendor_applications trg_vendor_applications_review_guard; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER trg_vendor_applications_review_guard BEFORE INSERT OR UPDATE ON public.vendor_applications FOR EACH ROW EXECUTE FUNCTION public.vendor_applications_review_guard();


--
-- Name: vendor_certifications trg_vendor_certifications_vendor_guard; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER trg_vendor_certifications_vendor_guard BEFORE UPDATE ON public.vendor_certifications FOR EACH ROW EXECUTE FUNCTION public.vendor_certifications_vendor_guard();


--
-- Name: vendor_certifications trg_vendor_certifications_vendor_insert_guard; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER trg_vendor_certifications_vendor_insert_guard BEFORE INSERT ON public.vendor_certifications FOR EACH ROW EXECUTE FUNCTION public.vendor_certifications_vendor_insert_guard();


--
-- Name: vendor_payout_accounts trg_vendor_payout_accounts_deny_non_admin_delete; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER trg_vendor_payout_accounts_deny_non_admin_delete BEFORE DELETE ON public.vendor_payout_accounts FOR EACH ROW EXECUTE FUNCTION public.deny_non_admin_delete();


--
-- Name: vendor_payout_accounts trg_vendor_payout_accounts_updated_at; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER trg_vendor_payout_accounts_updated_at BEFORE UPDATE ON public.vendor_payout_accounts FOR EACH ROW EXECUTE FUNCTION public.set_homepage_updated_at();


--
-- Name: vendors trg_vendors_updated_at; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER trg_vendors_updated_at BEFORE UPDATE ON public.vendors FOR EACH ROW EXECUTE FUNCTION public.set_homepage_updated_at();


--
-- Name: wards trg_wards_updated_at; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER trg_wards_updated_at BEFORE UPDATE ON public.wards FOR EACH ROW EXECUTE FUNCTION public.set_homepage_updated_at();


--
-- Name: audit_logs audit_logs_actor_id_users_id_fk; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.audit_logs
    ADD CONSTRAINT audit_logs_actor_id_users_id_fk FOREIGN KEY (actor_id) REFERENCES public.users(id) ON DELETE SET NULL;


--
-- Name: audit_logs audit_logs_vendor_id_vendors_id_fk; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.audit_logs
    ADD CONSTRAINT audit_logs_vendor_id_vendors_id_fk FOREIGN KEY (vendor_id) REFERENCES public.vendors(id) ON DELETE SET NULL;


--
-- Name: banners banners_desktop_asset_id_media_assets_id_fk; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.banners
    ADD CONSTRAINT banners_desktop_asset_id_media_assets_id_fk FOREIGN KEY (desktop_asset_id) REFERENCES public.media_assets(id) ON DELETE RESTRICT;


--
-- Name: banners banners_mobile_asset_id_media_assets_id_fk; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.banners
    ADD CONSTRAINT banners_mobile_asset_id_media_assets_id_fk FOREIGN KEY (mobile_asset_id) REFERENCES public.media_assets(id) ON DELETE RESTRICT;


--
-- Name: carrier_call_logs carrier_call_logs_shipment_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.carrier_call_logs
    ADD CONSTRAINT carrier_call_logs_shipment_id_fkey FOREIGN KEY (shipment_id) REFERENCES public.shipments(id) ON DELETE RESTRICT;


--
-- Name: cart_items cart_items_cart_id_carts_id_fk; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.cart_items
    ADD CONSTRAINT cart_items_cart_id_carts_id_fk FOREIGN KEY (cart_id) REFERENCES public.carts(id) ON DELETE CASCADE;


--
-- Name: cart_items cart_items_product_id_products_id_fk; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.cart_items
    ADD CONSTRAINT cart_items_product_id_products_id_fk FOREIGN KEY (product_id) REFERENCES public.products(id) ON DELETE CASCADE;


--
-- Name: cart_items cart_items_variant_id_product_variants_id_fk; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.cart_items
    ADD CONSTRAINT cart_items_variant_id_product_variants_id_fk FOREIGN KEY (variant_id) REFERENCES public.product_variants(id) ON DELETE CASCADE;


--
-- Name: cart_items cart_items_vendor_id_vendors_id_fk; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.cart_items
    ADD CONSTRAINT cart_items_vendor_id_vendors_id_fk FOREIGN KEY (vendor_id) REFERENCES public.vendors(id) ON DELETE CASCADE;


--
-- Name: cart_vendor_vouchers cart_vendor_vouchers_cart_id_carts_id_fk; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.cart_vendor_vouchers
    ADD CONSTRAINT cart_vendor_vouchers_cart_id_carts_id_fk FOREIGN KEY (cart_id) REFERENCES public.carts(id) ON DELETE CASCADE;


--
-- Name: cart_vendor_vouchers cart_vendor_vouchers_vendor_id_vendors_id_fk; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.cart_vendor_vouchers
    ADD CONSTRAINT cart_vendor_vouchers_vendor_id_vendors_id_fk FOREIGN KEY (vendor_id) REFERENCES public.vendors(id) ON DELETE CASCADE;


--
-- Name: cart_vendor_vouchers cart_vendor_vouchers_vendor_voucher_id_vendor_vouchers_id_fk; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.cart_vendor_vouchers
    ADD CONSTRAINT cart_vendor_vouchers_vendor_voucher_id_vendor_vouchers_id_fk FOREIGN KEY (vendor_voucher_id) REFERENCES public.vendor_vouchers(id) ON DELETE CASCADE;


--
-- Name: carts carts_applied_platform_voucher_id_platform_vouchers_id_fk; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.carts
    ADD CONSTRAINT carts_applied_platform_voucher_id_platform_vouchers_id_fk FOREIGN KEY (applied_platform_voucher_id) REFERENCES public.platform_vouchers(id) ON DELETE SET NULL;


--
-- Name: carts carts_browsing_session_id_browsing_sessions_id_fk; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.carts
    ADD CONSTRAINT carts_browsing_session_id_browsing_sessions_id_fk FOREIGN KEY (browsing_session_id) REFERENCES public.browsing_sessions(id) ON DELETE SET NULL;


--
-- Name: carts carts_selected_address_id_user_addresses_id_fk; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.carts
    ADD CONSTRAINT carts_selected_address_id_user_addresses_id_fk FOREIGN KEY (selected_address_id) REFERENCES public.user_addresses(id) ON DELETE SET NULL;


--
-- Name: carts carts_user_id_users_id_fk; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.carts
    ADD CONSTRAINT carts_user_id_users_id_fk FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE CASCADE;


--
-- Name: categories categories_image_asset_id_media_assets_id_fk; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.categories
    ADD CONSTRAINT categories_image_asset_id_media_assets_id_fk FOREIGN KEY (image_asset_id) REFERENCES public.media_assets(id) ON DELETE RESTRICT;


--
-- Name: chat_conversations chat_conversations_customer_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.chat_conversations
    ADD CONSTRAINT chat_conversations_customer_id_fkey FOREIGN KEY (customer_id) REFERENCES public.users(id) ON DELETE CASCADE;


--
-- Name: chat_conversations chat_conversations_last_product_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.chat_conversations
    ADD CONSTRAINT chat_conversations_last_product_id_fkey FOREIGN KEY (last_product_id) REFERENCES public.products(id) ON DELETE SET NULL;


--
-- Name: chat_conversations chat_conversations_vendor_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.chat_conversations
    ADD CONSTRAINT chat_conversations_vendor_id_fkey FOREIGN KEY (vendor_id) REFERENCES public.vendors(id) ON DELETE CASCADE;


--
-- Name: chat_messages chat_messages_conversation_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.chat_messages
    ADD CONSTRAINT chat_messages_conversation_id_fkey FOREIGN KEY (conversation_id) REFERENCES public.chat_conversations(id) ON DELETE CASCADE;


--
-- Name: chat_messages chat_messages_sender_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.chat_messages
    ADD CONSTRAINT chat_messages_sender_user_id_fkey FOREIGN KEY (sender_user_id) REFERENCES public.users(id) ON DELETE CASCADE;


--
-- Name: dispute_evidence dispute_evidence_dispute_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.dispute_evidence
    ADD CONSTRAINT dispute_evidence_dispute_id_fkey FOREIGN KEY (dispute_id) REFERENCES public.disputes(id) ON DELETE RESTRICT;


--
-- Name: dispute_evidence dispute_evidence_media_asset_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.dispute_evidence
    ADD CONSTRAINT dispute_evidence_media_asset_id_fkey FOREIGN KEY (media_asset_id) REFERENCES public.media_assets(id) ON DELETE RESTRICT;


--
-- Name: dispute_evidence dispute_evidence_submitted_by_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.dispute_evidence
    ADD CONSTRAINT dispute_evidence_submitted_by_user_id_fkey FOREIGN KEY (submitted_by_user_id) REFERENCES public.users(id) ON DELETE SET NULL;


--
-- Name: disputes disputes_buyer_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.disputes
    ADD CONSTRAINT disputes_buyer_id_fkey FOREIGN KEY (buyer_id) REFERENCES public.users(id) ON DELETE RESTRICT;


--
-- Name: disputes disputes_decided_by_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.disputes
    ADD CONSTRAINT disputes_decided_by_user_id_fkey FOREIGN KEY (decided_by_user_id) REFERENCES public.users(id) ON DELETE RESTRICT;


--
-- Name: disputes disputes_refund_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.disputes
    ADD CONSTRAINT disputes_refund_id_fkey FOREIGN KEY (refund_id) REFERENCES public.refunds(id) ON DELETE RESTRICT;


--
-- Name: disputes disputes_vendor_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.disputes
    ADD CONSTRAINT disputes_vendor_id_fkey FOREIGN KEY (vendor_id) REFERENCES public.vendors(id) ON DELETE RESTRICT;


--
-- Name: financial_ledger_entries financial_ledger_entries_buyer_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.financial_ledger_entries
    ADD CONSTRAINT financial_ledger_entries_buyer_id_fkey FOREIGN KEY (buyer_id) REFERENCES public.users(id) ON DELETE RESTRICT;


--
-- Name: financial_ledger_entries financial_ledger_entries_order_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.financial_ledger_entries
    ADD CONSTRAINT financial_ledger_entries_order_id_fkey FOREIGN KEY (order_id) REFERENCES public.orders(id) ON DELETE RESTRICT;


--
-- Name: financial_ledger_entries financial_ledger_entries_payment_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.financial_ledger_entries
    ADD CONSTRAINT financial_ledger_entries_payment_id_fkey FOREIGN KEY (payment_id) REFERENCES public.payments(id) ON DELETE RESTRICT;


--
-- Name: financial_ledger_entries financial_ledger_entries_sub_order_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.financial_ledger_entries
    ADD CONSTRAINT financial_ledger_entries_sub_order_id_fkey FOREIGN KEY (sub_order_id) REFERENCES public.sub_orders(id) ON DELETE RESTRICT;


--
-- Name: financial_ledger_entries financial_ledger_entries_vendor_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.financial_ledger_entries
    ADD CONSTRAINT financial_ledger_entries_vendor_id_fkey FOREIGN KEY (vendor_id) REFERENCES public.vendors(id) ON DELETE RESTRICT;


--
-- Name: financial_ledger_entries financial_ledger_entries_webhook_event_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.financial_ledger_entries
    ADD CONSTRAINT financial_ledger_entries_webhook_event_id_fkey FOREIGN KEY (webhook_event_id) REFERENCES public.webhook_events(id) ON DELETE RESTRICT;


--
-- Name: carrier_call_logs fk_carrier_call_logs_assessment_shipment; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.carrier_call_logs
    ADD CONSTRAINT fk_carrier_call_logs_assessment_shipment FOREIGN KEY (rto_assessment_id, shipment_id) REFERENCES public.rto_assessments(id, shipment_id) ON DELETE RESTRICT;


--
-- Name: categories fk_categories_parent_id; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.categories
    ADD CONSTRAINT fk_categories_parent_id FOREIGN KEY (parent_id) REFERENCES public.categories(id) ON DELETE RESTRICT;


--
-- Name: disputes fk_disputes_return_shipment_vendor; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.disputes
    ADD CONSTRAINT fk_disputes_return_shipment_vendor FOREIGN KEY (return_shipment_id, vendor_id) REFERENCES public.shipments(id, vendor_id) ON DELETE RESTRICT;


--
-- Name: disputes fk_disputes_sub_order_buyer; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.disputes
    ADD CONSTRAINT fk_disputes_sub_order_buyer FOREIGN KEY (sub_order_id, buyer_id) REFERENCES public.sub_orders(id, buyer_id) ON DELETE RESTRICT;


--
-- Name: disputes fk_disputes_sub_order_vendor; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.disputes
    ADD CONSTRAINT fk_disputes_sub_order_vendor FOREIGN KEY (sub_order_id, vendor_id) REFERENCES public.sub_orders(id, vendor_id) ON DELETE RESTRICT;


--
-- Name: payout_item_sub_orders fk_payout_item_sub_orders_item_vendor; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.payout_item_sub_orders
    ADD CONSTRAINT fk_payout_item_sub_orders_item_vendor FOREIGN KEY (payout_item_id, vendor_id) REFERENCES public.payout_items(id, vendor_id) ON DELETE RESTRICT;


--
-- Name: payout_item_sub_orders fk_payout_item_sub_orders_sub_order_vendor; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.payout_item_sub_orders
    ADD CONSTRAINT fk_payout_item_sub_orders_sub_order_vendor FOREIGN KEY (sub_order_id, vendor_id) REFERENCES public.sub_orders(id, vendor_id) ON DELETE RESTRICT;


--
-- Name: product_certifications fk_product_certifications_product_vendor; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.product_certifications
    ADD CONSTRAINT fk_product_certifications_product_vendor FOREIGN KEY (product_id, vendor_id) REFERENCES public.products(id, vendor_id) ON DELETE RESTRICT;


--
-- Name: product_certifications fk_product_certifications_renews; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.product_certifications
    ADD CONSTRAINT fk_product_certifications_renews FOREIGN KEY (renews_certification_id, product_id) REFERENCES public.product_certifications(id, product_id) ON DELETE RESTRICT;


--
-- Name: product_variants fk_product_variants_product_vendor; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.product_variants
    ADD CONSTRAINT fk_product_variants_product_vendor FOREIGN KEY (product_id, vendor_id) REFERENCES public.products(id, vendor_id) ON DELETE RESTRICT;


--
-- Name: rto_assessments fk_rto_assessments_shipment_vendor; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.rto_assessments
    ADD CONSTRAINT fk_rto_assessments_shipment_vendor FOREIGN KEY (shipment_id, vendor_id) REFERENCES public.shipments(id, vendor_id) ON DELETE RESTRICT;


--
-- Name: rto_assessments fk_rto_assessments_sub_order_vendor; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.rto_assessments
    ADD CONSTRAINT fk_rto_assessments_sub_order_vendor FOREIGN KEY (sub_order_id, vendor_id) REFERENCES public.sub_orders(id, vendor_id) ON DELETE RESTRICT;


--
-- Name: shipping_adjustments fk_shipping_adjustments_shipment_vendor; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.shipping_adjustments
    ADD CONSTRAINT fk_shipping_adjustments_shipment_vendor FOREIGN KEY (shipment_id, vendor_id) REFERENCES public.shipments(id, vendor_id) ON DELETE RESTRICT;


--
-- Name: shipping_adjustments fk_shipping_adjustments_sub_order_vendor; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.shipping_adjustments
    ADD CONSTRAINT fk_shipping_adjustments_sub_order_vendor FOREIGN KEY (sub_order_id, vendor_id) REFERENCES public.sub_orders(id, vendor_id) ON DELETE RESTRICT;


--
-- Name: flash_sale_products flash_sale_products_flash_sale_id_flash_sales_id_fk; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.flash_sale_products
    ADD CONSTRAINT flash_sale_products_flash_sale_id_flash_sales_id_fk FOREIGN KEY (flash_sale_id) REFERENCES public.flash_sales(id) ON DELETE RESTRICT;


--
-- Name: flash_sale_products flash_sale_products_variant_id_product_variants_id_fk; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.flash_sale_products
    ADD CONSTRAINT flash_sale_products_variant_id_product_variants_id_fk FOREIGN KEY (variant_id) REFERENCES public.product_variants(id) ON DELETE RESTRICT;


--
-- Name: home_section_products home_section_products_product_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.home_section_products
    ADD CONSTRAINT home_section_products_product_id_fkey FOREIGN KEY (product_id) REFERENCES public.products(id) ON DELETE CASCADE;


--
-- Name: home_section_products home_section_products_section_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.home_section_products
    ADD CONSTRAINT home_section_products_section_id_fkey FOREIGN KEY (section_id) REFERENCES public.home_sections(id) ON DELETE CASCADE;


--
-- Name: media_assets media_assets_created_by_user_id_users_id_fk; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.media_assets
    ADD CONSTRAINT media_assets_created_by_user_id_users_id_fk FOREIGN KEY (created_by_user_id) REFERENCES public.users(id) ON DELETE RESTRICT;


--
-- Name: media_assets media_assets_vendor_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.media_assets
    ADD CONSTRAINT media_assets_vendor_id_fkey FOREIGN KEY (vendor_id) REFERENCES public.vendors(id) ON DELETE RESTRICT;


--
-- Name: order_items order_items_buyer_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.order_items
    ADD CONSTRAINT order_items_buyer_id_fkey FOREIGN KEY (buyer_id) REFERENCES public.users(id) ON DELETE RESTRICT;


--
-- Name: order_items order_items_order_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.order_items
    ADD CONSTRAINT order_items_order_id_fkey FOREIGN KEY (order_id) REFERENCES public.orders(id) ON DELETE CASCADE;


--
-- Name: order_items order_items_product_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.order_items
    ADD CONSTRAINT order_items_product_id_fkey FOREIGN KEY (product_id) REFERENCES public.products(id) ON DELETE RESTRICT;


--
-- Name: order_items order_items_sub_order_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.order_items
    ADD CONSTRAINT order_items_sub_order_id_fkey FOREIGN KEY (sub_order_id) REFERENCES public.sub_orders(id) ON DELETE CASCADE;


--
-- Name: order_items order_items_variant_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.order_items
    ADD CONSTRAINT order_items_variant_id_fkey FOREIGN KEY (variant_id) REFERENCES public.product_variants(id) ON DELETE RESTRICT;


--
-- Name: order_items order_items_vendor_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.order_items
    ADD CONSTRAINT order_items_vendor_id_fkey FOREIGN KEY (vendor_id) REFERENCES public.vendors(id) ON DELETE RESTRICT;


--
-- Name: order_state_history order_state_history_buyer_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.order_state_history
    ADD CONSTRAINT order_state_history_buyer_id_fkey FOREIGN KEY (buyer_id) REFERENCES public.users(id) ON DELETE RESTRICT;


--
-- Name: order_state_history order_state_history_order_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.order_state_history
    ADD CONSTRAINT order_state_history_order_id_fkey FOREIGN KEY (order_id) REFERENCES public.orders(id) ON DELETE CASCADE;


--
-- Name: order_state_history order_state_history_sub_order_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.order_state_history
    ADD CONSTRAINT order_state_history_sub_order_id_fkey FOREIGN KEY (sub_order_id) REFERENCES public.sub_orders(id) ON DELETE CASCADE;


--
-- Name: order_state_history order_state_history_vendor_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.order_state_history
    ADD CONSTRAINT order_state_history_vendor_id_fkey FOREIGN KEY (vendor_id) REFERENCES public.vendors(id) ON DELETE SET NULL;


--
-- Name: orders orders_applied_platform_voucher_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.orders
    ADD CONSTRAINT orders_applied_platform_voucher_id_fkey FOREIGN KEY (applied_platform_voucher_id) REFERENCES public.platform_vouchers(id) ON DELETE SET NULL;


--
-- Name: orders orders_buyer_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.orders
    ADD CONSTRAINT orders_buyer_id_fkey FOREIGN KEY (buyer_id) REFERENCES public.users(id) ON DELETE RESTRICT;


--
-- Name: orders orders_cart_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.orders
    ADD CONSTRAINT orders_cart_id_fkey FOREIGN KEY (cart_id) REFERENCES public.carts(id) ON DELETE SET NULL;


--
-- Name: payments payments_buyer_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.payments
    ADD CONSTRAINT payments_buyer_id_fkey FOREIGN KEY (buyer_id) REFERENCES public.users(id) ON DELETE RESTRICT;


--
-- Name: payments payments_order_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.payments
    ADD CONSTRAINT payments_order_id_fkey FOREIGN KEY (order_id) REFERENCES public.orders(id) ON DELETE CASCADE;


--
-- Name: payout_batches payout_batches_approved_by_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.payout_batches
    ADD CONSTRAINT payout_batches_approved_by_user_id_fkey FOREIGN KEY (approved_by_user_id) REFERENCES public.users(id) ON DELETE RESTRICT;


--
-- Name: payout_batches payout_batches_created_by_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.payout_batches
    ADD CONSTRAINT payout_batches_created_by_user_id_fkey FOREIGN KEY (created_by_user_id) REFERENCES public.users(id) ON DELETE RESTRICT;


--
-- Name: payout_batches payout_batches_locked_by_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.payout_batches
    ADD CONSTRAINT payout_batches_locked_by_user_id_fkey FOREIGN KEY (locked_by_user_id) REFERENCES public.users(id) ON DELETE RESTRICT;


--
-- Name: payout_item_sub_orders payout_item_sub_orders_vendor_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.payout_item_sub_orders
    ADD CONSTRAINT payout_item_sub_orders_vendor_id_fkey FOREIGN KEY (vendor_id) REFERENCES public.vendors(id) ON DELETE RESTRICT;


--
-- Name: payout_items payout_items_approved_by_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.payout_items
    ADD CONSTRAINT payout_items_approved_by_user_id_fkey FOREIGN KEY (approved_by_user_id) REFERENCES public.users(id) ON DELETE RESTRICT;


--
-- Name: payout_items payout_items_batch_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.payout_items
    ADD CONSTRAINT payout_items_batch_id_fkey FOREIGN KEY (batch_id) REFERENCES public.payout_batches(id) ON DELETE RESTRICT;


--
-- Name: payout_items payout_items_source_application_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.payout_items
    ADD CONSTRAINT payout_items_source_application_id_fkey FOREIGN KEY (source_application_id) REFERENCES public.vendor_applications(id) ON DELETE RESTRICT;


--
-- Name: payout_items payout_items_vendor_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.payout_items
    ADD CONSTRAINT payout_items_vendor_id_fkey FOREIGN KEY (vendor_id) REFERENCES public.vendors(id) ON DELETE RESTRICT;


--
-- Name: platform_promotion_budgets platform_promotion_budgets_updated_by_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.platform_promotion_budgets
    ADD CONSTRAINT platform_promotion_budgets_updated_by_user_id_fkey FOREIGN KEY (updated_by_user_id) REFERENCES public.users(id) ON DELETE RESTRICT;


--
-- Name: product_certifications product_certifications_document_asset_id_media_assets_id_fk; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.product_certifications
    ADD CONSTRAINT product_certifications_document_asset_id_media_assets_id_fk FOREIGN KEY (document_asset_id) REFERENCES public.media_assets(id) ON DELETE RESTRICT;


--
-- Name: product_certifications product_certifications_verified_by_user_id_users_id_fk; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.product_certifications
    ADD CONSTRAINT product_certifications_verified_by_user_id_users_id_fk FOREIGN KEY (verified_by_user_id) REFERENCES public.users(id) ON DELETE RESTRICT;


--
-- Name: product_images product_images_asset_id_media_assets_id_fk; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.product_images
    ADD CONSTRAINT product_images_asset_id_media_assets_id_fk FOREIGN KEY (asset_id) REFERENCES public.media_assets(id) ON DELETE RESTRICT;


--
-- Name: product_images product_images_product_id_products_id_fk; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.product_images
    ADD CONSTRAINT product_images_product_id_products_id_fk FOREIGN KEY (product_id) REFERENCES public.products(id) ON DELETE RESTRICT;


--
-- Name: product_interactions product_interactions_browsing_session_id_browsing_sessions_id_f; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.product_interactions
    ADD CONSTRAINT product_interactions_browsing_session_id_browsing_sessions_id_f FOREIGN KEY (browsing_session_id) REFERENCES public.browsing_sessions(id) ON DELETE RESTRICT;


--
-- Name: product_interactions product_interactions_product_id_products_id_fk; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.product_interactions
    ADD CONSTRAINT product_interactions_product_id_products_id_fk FOREIGN KEY (product_id) REFERENCES public.products(id) ON DELETE CASCADE;


--
-- Name: product_interactions product_interactions_user_id_users_id_fk; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.product_interactions
    ADD CONSTRAINT product_interactions_user_id_users_id_fk FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE CASCADE;


--
-- Name: products products_category_id_categories_id_fk; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.products
    ADD CONSTRAINT products_category_id_categories_id_fk FOREIGN KEY (category_id) REFERENCES public.categories(id) ON DELETE RESTRICT;


--
-- Name: products products_origin_province_id_provinces_id_fk; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.products
    ADD CONSTRAINT products_origin_province_id_provinces_id_fk FOREIGN KEY (origin_province_id) REFERENCES public.provinces(id) ON DELETE RESTRICT;


--
-- Name: products products_rejected_by_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.products
    ADD CONSTRAINT products_rejected_by_user_id_fkey FOREIGN KEY (rejected_by_user_id) REFERENCES public.users(id) ON DELETE SET NULL;


--
-- Name: products_reviews products_reviews_moderated_by_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.products_reviews
    ADD CONSTRAINT products_reviews_moderated_by_user_id_fkey FOREIGN KEY (moderated_by_user_id) REFERENCES public.users(id) ON DELETE SET NULL;


--
-- Name: products_reviews products_reviews_product_id_products_id_fk; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.products_reviews
    ADD CONSTRAINT products_reviews_product_id_products_id_fk FOREIGN KEY (product_id) REFERENCES public.products(id) ON DELETE CASCADE;


--
-- Name: products_reviews products_reviews_user_id_users_id_fk; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.products_reviews
    ADD CONSTRAINT products_reviews_user_id_users_id_fk FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE SET NULL;


--
-- Name: products_reviews products_reviews_variant_id_product_variants_id_fk; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.products_reviews
    ADD CONSTRAINT products_reviews_variant_id_product_variants_id_fk FOREIGN KEY (variant_id) REFERENCES public.product_variants(id) ON DELETE SET NULL;


--
-- Name: products products_vendor_id_vendors_id_fk; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.products
    ADD CONSTRAINT products_vendor_id_vendors_id_fk FOREIGN KEY (vendor_id) REFERENCES public.vendors(id) ON DELETE RESTRICT;


--
-- Name: provinces provinces_region_id_regions_id_fk; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.provinces
    ADD CONSTRAINT provinces_region_id_regions_id_fk FOREIGN KEY (region_id) REFERENCES public.regions(id) ON DELETE RESTRICT;


--
-- Name: refunds refunds_buyer_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.refunds
    ADD CONSTRAINT refunds_buyer_id_fkey FOREIGN KEY (buyer_id) REFERENCES public.users(id) ON DELETE RESTRICT;


--
-- Name: refunds refunds_order_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.refunds
    ADD CONSTRAINT refunds_order_id_fkey FOREIGN KEY (order_id) REFERENCES public.orders(id) ON DELETE RESTRICT;


--
-- Name: refunds refunds_payment_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.refunds
    ADD CONSTRAINT refunds_payment_id_fkey FOREIGN KEY (payment_id) REFERENCES public.payments(id) ON DELETE RESTRICT;


--
-- Name: refunds refunds_sub_order_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.refunds
    ADD CONSTRAINT refunds_sub_order_id_fkey FOREIGN KEY (sub_order_id) REFERENCES public.sub_orders(id) ON DELETE RESTRICT;


--
-- Name: refunds refunds_vendor_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.refunds
    ADD CONSTRAINT refunds_vendor_id_fkey FOREIGN KEY (vendor_id) REFERENCES public.vendors(id) ON DELETE RESTRICT;


--
-- Name: refunds refunds_voucher_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.refunds
    ADD CONSTRAINT refunds_voucher_id_fkey FOREIGN KEY (voucher_id) REFERENCES public.platform_vouchers(id) ON DELETE SET NULL;


--
-- Name: rto_assessments rto_assessments_assessed_by_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.rto_assessments
    ADD CONSTRAINT rto_assessments_assessed_by_user_id_fkey FOREIGN KEY (assessed_by_user_id) REFERENCES public.users(id) ON DELETE RESTRICT;


--
-- Name: rto_assessments rto_assessments_vendor_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.rto_assessments
    ADD CONSTRAINT rto_assessments_vendor_id_fkey FOREIGN KEY (vendor_id) REFERENCES public.vendors(id) ON DELETE RESTRICT;


--
-- Name: sessions sessions_parent_id_sessions_id_fk; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.sessions
    ADD CONSTRAINT sessions_parent_id_sessions_id_fk FOREIGN KEY (parent_id) REFERENCES public.sessions(id) ON DELETE SET NULL;


--
-- Name: sessions sessions_user_id_users_id_fk; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.sessions
    ADD CONSTRAINT sessions_user_id_users_id_fk FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE CASCADE;


--
-- Name: shipments shipments_order_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.shipments
    ADD CONSTRAINT shipments_order_id_fkey FOREIGN KEY (order_id) REFERENCES public.orders(id) ON DELETE RESTRICT;


--
-- Name: shipments shipments_reconciliation_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.shipments
    ADD CONSTRAINT shipments_reconciliation_id_fkey FOREIGN KEY (reconciliation_id) REFERENCES public.carrier_reconciliations(id) ON DELETE SET NULL;


--
-- Name: shipments shipments_sub_order_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.shipments
    ADD CONSTRAINT shipments_sub_order_id_fkey FOREIGN KEY (sub_order_id) REFERENCES public.sub_orders(id) ON DELETE RESTRICT;


--
-- Name: shipments shipments_vendor_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.shipments
    ADD CONSTRAINT shipments_vendor_id_fkey FOREIGN KEY (vendor_id) REFERENCES public.vendors(id) ON DELETE RESTRICT;


--
-- Name: shipping_adjustments shipping_adjustments_created_by_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.shipping_adjustments
    ADD CONSTRAINT shipping_adjustments_created_by_user_id_fkey FOREIGN KEY (created_by_user_id) REFERENCES public.users(id) ON DELETE RESTRICT;


--
-- Name: shipping_adjustments shipping_adjustments_resolved_by_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.shipping_adjustments
    ADD CONSTRAINT shipping_adjustments_resolved_by_user_id_fkey FOREIGN KEY (resolved_by_user_id) REFERENCES public.users(id) ON DELETE RESTRICT;


--
-- Name: shipping_adjustments shipping_adjustments_vendor_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.shipping_adjustments
    ADD CONSTRAINT shipping_adjustments_vendor_id_fkey FOREIGN KEY (vendor_id) REFERENCES public.vendors(id) ON DELETE RESTRICT;


--
-- Name: stock_reservations stock_reservations_buyer_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.stock_reservations
    ADD CONSTRAINT stock_reservations_buyer_id_fkey FOREIGN KEY (buyer_id) REFERENCES public.users(id) ON DELETE RESTRICT;


--
-- Name: stock_reservations stock_reservations_order_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.stock_reservations
    ADD CONSTRAINT stock_reservations_order_id_fkey FOREIGN KEY (order_id) REFERENCES public.orders(id) ON DELETE CASCADE;


--
-- Name: stock_reservations stock_reservations_sub_order_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.stock_reservations
    ADD CONSTRAINT stock_reservations_sub_order_id_fkey FOREIGN KEY (sub_order_id) REFERENCES public.sub_orders(id) ON DELETE CASCADE;


--
-- Name: stock_reservations stock_reservations_variant_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.stock_reservations
    ADD CONSTRAINT stock_reservations_variant_id_fkey FOREIGN KEY (variant_id) REFERENCES public.product_variants(id) ON DELETE RESTRICT;


--
-- Name: stock_reservations stock_reservations_vendor_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.stock_reservations
    ADD CONSTRAINT stock_reservations_vendor_id_fkey FOREIGN KEY (vendor_id) REFERENCES public.vendors(id) ON DELETE RESTRICT;


--
-- Name: stories stories_cover_asset_id_media_assets_id_fk; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.stories
    ADD CONSTRAINT stories_cover_asset_id_media_assets_id_fk FOREIGN KEY (cover_asset_id) REFERENCES public.media_assets(id) ON DELETE RESTRICT;


--
-- Name: stories stories_province_id_provinces_id_fk; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.stories
    ADD CONSTRAINT stories_province_id_provinces_id_fk FOREIGN KEY (province_id) REFERENCES public.provinces(id) ON DELETE RESTRICT;


--
-- Name: stories stories_vendor_id_vendors_id_fk; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.stories
    ADD CONSTRAINT stories_vendor_id_vendors_id_fk FOREIGN KEY (vendor_id) REFERENCES public.vendors(id) ON DELETE RESTRICT;


--
-- Name: sub_orders sub_orders_buyer_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.sub_orders
    ADD CONSTRAINT sub_orders_buyer_id_fkey FOREIGN KEY (buyer_id) REFERENCES public.users(id) ON DELETE RESTRICT;


--
-- Name: sub_orders sub_orders_order_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.sub_orders
    ADD CONSTRAINT sub_orders_order_id_fkey FOREIGN KEY (order_id) REFERENCES public.orders(id) ON DELETE CASCADE;


--
-- Name: sub_orders sub_orders_vendor_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.sub_orders
    ADD CONSTRAINT sub_orders_vendor_id_fkey FOREIGN KEY (vendor_id) REFERENCES public.vendors(id) ON DELETE RESTRICT;


--
-- Name: sub_orders sub_orders_vendor_voucher_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.sub_orders
    ADD CONSTRAINT sub_orders_vendor_voucher_id_fkey FOREIGN KEY (vendor_voucher_id) REFERENCES public.vendor_vouchers(id) ON DELETE SET NULL;


--
-- Name: support_ticket_messages support_ticket_messages_author_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.support_ticket_messages
    ADD CONSTRAINT support_ticket_messages_author_user_id_fkey FOREIGN KEY (author_user_id) REFERENCES public.users(id) ON DELETE SET NULL;


--
-- Name: support_ticket_messages support_ticket_messages_ticket_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.support_ticket_messages
    ADD CONSTRAINT support_ticket_messages_ticket_id_fkey FOREIGN KEY (ticket_id) REFERENCES public.support_tickets(id) ON DELETE CASCADE;


--
-- Name: support_tickets support_tickets_customer_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.support_tickets
    ADD CONSTRAINT support_tickets_customer_user_id_fkey FOREIGN KEY (customer_user_id) REFERENCES public.users(id) ON DELETE RESTRICT;


--
-- Name: support_tickets support_tickets_product_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.support_tickets
    ADD CONSTRAINT support_tickets_product_id_fkey FOREIGN KEY (product_id) REFERENCES public.products(id) ON DELETE SET NULL;


--
-- Name: support_tickets support_tickets_vendor_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.support_tickets
    ADD CONSTRAINT support_tickets_vendor_id_fkey FOREIGN KEY (vendor_id) REFERENCES public.vendors(id) ON DELETE CASCADE;


--
-- Name: tax_exports tax_exports_requested_by_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.tax_exports
    ADD CONSTRAINT tax_exports_requested_by_user_id_fkey FOREIGN KEY (requested_by_user_id) REFERENCES public.users(id) ON DELETE RESTRICT;


--
-- Name: tax_validation_issues tax_validation_issues_resolved_by_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.tax_validation_issues
    ADD CONSTRAINT tax_validation_issues_resolved_by_user_id_fkey FOREIGN KEY (resolved_by_user_id) REFERENCES public.users(id) ON DELETE RESTRICT;


--
-- Name: tax_validation_issues tax_validation_issues_vendor_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.tax_validation_issues
    ADD CONSTRAINT tax_validation_issues_vendor_id_fkey FOREIGN KEY (vendor_id) REFERENCES public.vendors(id) ON DELETE RESTRICT;


--
-- Name: user_addresses user_addresses_province_id_provinces_id_fk; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.user_addresses
    ADD CONSTRAINT user_addresses_province_id_provinces_id_fk FOREIGN KEY (province_id) REFERENCES public.provinces(id) ON DELETE RESTRICT;


--
-- Name: user_addresses user_addresses_user_id_users_id_fk; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.user_addresses
    ADD CONSTRAINT user_addresses_user_id_users_id_fk FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE CASCADE;


--
-- Name: user_bank_accounts user_bank_accounts_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.user_bank_accounts
    ADD CONSTRAINT user_bank_accounts_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE CASCADE;


--
-- Name: user_notifications user_notifications_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.user_notifications
    ADD CONSTRAINT user_notifications_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE CASCADE;


--
-- Name: user_oauth_accounts user_oauth_accounts_user_id_users_id_fk; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.user_oauth_accounts
    ADD CONSTRAINT user_oauth_accounts_user_id_users_id_fk FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE CASCADE;


--
-- Name: user_payment_cards user_payment_cards_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.user_payment_cards
    ADD CONSTRAINT user_payment_cards_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE CASCADE;


--
-- Name: users users_vendor_id_vendors_id_fk; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.users
    ADD CONSTRAINT users_vendor_id_vendors_id_fk FOREIGN KEY (vendor_id) REFERENCES public.vendors(id) ON DELETE RESTRICT;


--
-- Name: vendor_ai_purchases vendor_ai_purchases_purchased_by_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.vendor_ai_purchases
    ADD CONSTRAINT vendor_ai_purchases_purchased_by_user_id_fkey FOREIGN KEY (purchased_by_user_id) REFERENCES public.users(id) ON DELETE RESTRICT;


--
-- Name: vendor_ai_purchases vendor_ai_purchases_vendor_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.vendor_ai_purchases
    ADD CONSTRAINT vendor_ai_purchases_vendor_id_fkey FOREIGN KEY (vendor_id) REFERENCES public.vendors(id) ON DELETE RESTRICT;


--
-- Name: vendor_ai_quotas vendor_ai_quotas_vendor_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.vendor_ai_quotas
    ADD CONSTRAINT vendor_ai_quotas_vendor_id_fkey FOREIGN KEY (vendor_id) REFERENCES public.vendors(id) ON DELETE RESTRICT;


--
-- Name: vendor_application_documents vendor_application_documents_application_id_vendor_applications; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.vendor_application_documents
    ADD CONSTRAINT vendor_application_documents_application_id_vendor_applications FOREIGN KEY (application_id) REFERENCES public.vendor_applications(id) ON DELETE CASCADE;


--
-- Name: vendor_application_events vendor_application_events_actor_id_users_id_fk; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.vendor_application_events
    ADD CONSTRAINT vendor_application_events_actor_id_users_id_fk FOREIGN KEY (actor_id) REFERENCES public.users(id);


--
-- Name: vendor_application_events vendor_application_events_application_id_vendor_applications_id; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.vendor_application_events
    ADD CONSTRAINT vendor_application_events_application_id_vendor_applications_id FOREIGN KEY (application_id) REFERENCES public.vendor_applications(id) ON DELETE CASCADE;


--
-- Name: vendor_application_products vendor_application_products_application_id_vendor_applications_; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.vendor_application_products
    ADD CONSTRAINT vendor_application_products_application_id_vendor_applications_ FOREIGN KEY (application_id) REFERENCES public.vendor_applications(id) ON DELETE CASCADE;


--
-- Name: vendor_application_products vendor_application_products_document_file_id_vendor_application; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.vendor_application_products
    ADD CONSTRAINT vendor_application_products_document_file_id_vendor_application FOREIGN KEY (document_file_id) REFERENCES public.vendor_application_documents(id) ON DELETE SET NULL;


--
-- Name: vendor_applications vendor_applications_applicant_user_id_users_id_fk; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.vendor_applications
    ADD CONSTRAINT vendor_applications_applicant_user_id_users_id_fk FOREIGN KEY (applicant_user_id) REFERENCES public.users(id) ON DELETE RESTRICT;


--
-- Name: vendor_applications vendor_applications_approved_vendor_id_vendors_id_fk; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.vendor_applications
    ADD CONSTRAINT vendor_applications_approved_vendor_id_vendors_id_fk FOREIGN KEY (approved_vendor_id) REFERENCES public.vendors(id);


--
-- Name: vendor_applications vendor_applications_assigned_reviewer_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.vendor_applications
    ADD CONSTRAINT vendor_applications_assigned_reviewer_id_fkey FOREIGN KEY (assigned_reviewer_id) REFERENCES public.users(id) ON DELETE SET NULL;


--
-- Name: vendor_applications vendor_applications_escalated_to_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.vendor_applications
    ADD CONSTRAINT vendor_applications_escalated_to_fkey FOREIGN KEY (escalated_to) REFERENCES public.users(id) ON DELETE RESTRICT;


--
-- Name: vendor_applications vendor_applications_reviewed_by_user_id_users_id_fk; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.vendor_applications
    ADD CONSTRAINT vendor_applications_reviewed_by_user_id_users_id_fk FOREIGN KEY (reviewed_by_user_id) REFERENCES public.users(id);


--
-- Name: vendor_certifications vendor_certifications_document_asset_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.vendor_certifications
    ADD CONSTRAINT vendor_certifications_document_asset_id_fkey FOREIGN KEY (document_asset_id) REFERENCES public.media_assets(id) ON DELETE RESTRICT;


--
-- Name: vendor_certifications vendor_certifications_vendor_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.vendor_certifications
    ADD CONSTRAINT vendor_certifications_vendor_id_fkey FOREIGN KEY (vendor_id) REFERENCES public.vendors(id) ON DELETE CASCADE;


--
-- Name: vendor_certifications vendor_certifications_verified_by_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.vendor_certifications
    ADD CONSTRAINT vendor_certifications_verified_by_user_id_fkey FOREIGN KEY (verified_by_user_id) REFERENCES public.users(id) ON DELETE SET NULL;


--
-- Name: vendor_collection_products vendor_collection_products_collection_id_vendor_collections_id_; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.vendor_collection_products
    ADD CONSTRAINT vendor_collection_products_collection_id_vendor_collections_id_ FOREIGN KEY (collection_id) REFERENCES public.vendor_collections(id) ON DELETE CASCADE;


--
-- Name: vendor_collection_products vendor_collection_products_product_id_products_id_fk; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.vendor_collection_products
    ADD CONSTRAINT vendor_collection_products_product_id_products_id_fk FOREIGN KEY (product_id) REFERENCES public.products(id) ON DELETE CASCADE;


--
-- Name: vendor_collections vendor_collections_cover_asset_id_media_assets_id_fk; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.vendor_collections
    ADD CONSTRAINT vendor_collections_cover_asset_id_media_assets_id_fk FOREIGN KEY (cover_asset_id) REFERENCES public.media_assets(id) ON DELETE RESTRICT;


--
-- Name: vendor_collections vendor_collections_vendor_id_vendors_id_fk; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.vendor_collections
    ADD CONSTRAINT vendor_collections_vendor_id_vendors_id_fk FOREIGN KEY (vendor_id) REFERENCES public.vendors(id) ON DELETE CASCADE;


--
-- Name: vendor_ledger_entries vendor_ledger_entries_order_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.vendor_ledger_entries
    ADD CONSTRAINT vendor_ledger_entries_order_id_fkey FOREIGN KEY (order_id) REFERENCES public.orders(id) ON DELETE RESTRICT;


--
-- Name: vendor_ledger_entries vendor_ledger_entries_sub_order_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.vendor_ledger_entries
    ADD CONSTRAINT vendor_ledger_entries_sub_order_id_fkey FOREIGN KEY (sub_order_id) REFERENCES public.sub_orders(id) ON DELETE RESTRICT;


--
-- Name: vendor_ledger_entries vendor_ledger_entries_vendor_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.vendor_ledger_entries
    ADD CONSTRAINT vendor_ledger_entries_vendor_id_fkey FOREIGN KEY (vendor_id) REFERENCES public.vendors(id) ON DELETE RESTRICT;


--
-- Name: vendor_memberships vendor_memberships_user_id_users_id_fk; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.vendor_memberships
    ADD CONSTRAINT vendor_memberships_user_id_users_id_fk FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE CASCADE;


--
-- Name: vendor_memberships vendor_memberships_vendor_id_vendors_id_fk; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.vendor_memberships
    ADD CONSTRAINT vendor_memberships_vendor_id_vendors_id_fk FOREIGN KEY (vendor_id) REFERENCES public.vendors(id) ON DELETE CASCADE;


--
-- Name: vendor_payout_accounts vendor_payout_accounts_bank_code_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.vendor_payout_accounts
    ADD CONSTRAINT vendor_payout_accounts_bank_code_fkey FOREIGN KEY (bank_code) REFERENCES public.banks(code) ON DELETE RESTRICT;


--
-- Name: vendor_payout_accounts vendor_payout_accounts_requested_by_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.vendor_payout_accounts
    ADD CONSTRAINT vendor_payout_accounts_requested_by_user_id_fkey FOREIGN KEY (requested_by_user_id) REFERENCES public.users(id) ON DELETE RESTRICT;


--
-- Name: vendor_payout_accounts vendor_payout_accounts_source_application_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.vendor_payout_accounts
    ADD CONSTRAINT vendor_payout_accounts_source_application_id_fkey FOREIGN KEY (source_application_id) REFERENCES public.vendor_applications(id) ON DELETE RESTRICT;


--
-- Name: vendor_payout_accounts vendor_payout_accounts_vendor_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.vendor_payout_accounts
    ADD CONSTRAINT vendor_payout_accounts_vendor_id_fkey FOREIGN KEY (vendor_id) REFERENCES public.vendors(id) ON DELETE RESTRICT;


--
-- Name: vendor_suspensions vendor_suspensions_created_by_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.vendor_suspensions
    ADD CONSTRAINT vendor_suspensions_created_by_user_id_fkey FOREIGN KEY (created_by_user_id) REFERENCES public.users(id) ON DELETE RESTRICT;


--
-- Name: vendor_suspensions vendor_suspensions_lifted_by_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.vendor_suspensions
    ADD CONSTRAINT vendor_suspensions_lifted_by_user_id_fkey FOREIGN KEY (lifted_by_user_id) REFERENCES public.users(id) ON DELETE RESTRICT;


--
-- Name: vendor_suspensions vendor_suspensions_vendor_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.vendor_suspensions
    ADD CONSTRAINT vendor_suspensions_vendor_id_fkey FOREIGN KEY (vendor_id) REFERENCES public.vendors(id) ON DELETE RESTRICT;


--
-- Name: vendor_vouchers vendor_vouchers_vendor_id_vendors_id_fk; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.vendor_vouchers
    ADD CONSTRAINT vendor_vouchers_vendor_id_vendors_id_fk FOREIGN KEY (vendor_id) REFERENCES public.vendors(id) ON DELETE CASCADE;


--
-- Name: vendors vendors_cover_asset_id_media_assets_id_fk; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.vendors
    ADD CONSTRAINT vendors_cover_asset_id_media_assets_id_fk FOREIGN KEY (cover_asset_id) REFERENCES public.media_assets(id) ON DELETE RESTRICT;


--
-- Name: vendors vendors_logo_asset_id_media_assets_id_fk; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.vendors
    ADD CONSTRAINT vendors_logo_asset_id_media_assets_id_fk FOREIGN KEY (logo_asset_id) REFERENCES public.media_assets(id) ON DELETE RESTRICT;


--
-- Name: vendors vendors_province_id_provinces_id_fk; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.vendors
    ADD CONSTRAINT vendors_province_id_provinces_id_fk FOREIGN KEY (province_id) REFERENCES public.provinces(id) ON DELETE RESTRICT;


--
-- Name: wards wards_province_id_provinces_id_fk; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.wards
    ADD CONSTRAINT wards_province_id_provinces_id_fk FOREIGN KEY (province_id) REFERENCES public.provinces(id) ON DELETE RESTRICT;


--
-- Name: webhook_events webhook_events_order_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.webhook_events
    ADD CONSTRAINT webhook_events_order_id_fkey FOREIGN KEY (order_id) REFERENCES public.orders(id) ON DELETE SET NULL;


--
-- Name: webhook_events webhook_events_payment_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.webhook_events
    ADD CONSTRAINT webhook_events_payment_id_fkey FOREIGN KEY (payment_id) REFERENCES public.payments(id) ON DELETE SET NULL;


--
-- Name: audit_logs; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;

--
-- Name: audit_logs audit_logs_access_policy; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY audit_logs_access_policy ON public.audit_logs TO boilerplate_app USING (((current_setting('app.access_mode'::text, true) = 'admin'::text) OR ((current_setting('app.access_mode'::text, true) = 'vendor'::text) AND (vendor_id = (NULLIF(current_setting('app.vendor_id'::text, true), ''::text))::uuid)))) WITH CHECK (((current_setting('app.access_mode'::text, true) = 'admin'::text) OR ((current_setting('app.access_mode'::text, true) = 'vendor'::text) AND (vendor_id = (NULLIF(current_setting('app.vendor_id'::text, true), ''::text))::uuid))));


--
-- Name: banks; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.banks ENABLE ROW LEVEL SECURITY;

--
-- Name: banks banks_access_policy; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY banks_access_policy ON public.banks TO boilerplate_app USING (((current_setting('app.access_mode'::text, true) = 'admin'::text) OR ((current_setting('app.access_mode'::text, true) = ANY (ARRAY['public'::text, 'vendor'::text])) AND (is_active = true)))) WITH CHECK ((current_setting('app.access_mode'::text, true) = 'admin'::text));


--
-- Name: banners; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.banners ENABLE ROW LEVEL SECURITY;

--
-- Name: banners banners_access_policy; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY banners_access_policy ON public.banners TO boilerplate_owner, boilerplate_app USING (
CASE
    WHEN (CURRENT_USER = 'boilerplate_owner'::name) THEN true
    ELSE ((current_setting('app.access_mode'::text, true) = 'admin'::text) OR ((current_setting('app.access_mode'::text, true) = 'public'::text) AND public.banner_is_public(id)))
END) WITH CHECK ((current_setting('app.access_mode'::text, true) = 'admin'::text));


--
-- Name: browsing_sessions; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.browsing_sessions ENABLE ROW LEVEL SECURITY;

--
-- Name: browsing_sessions browsing_sessions_access_policy; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY browsing_sessions_access_policy ON public.browsing_sessions TO boilerplate_owner, boilerplate_app USING (
CASE
    WHEN (CURRENT_USER = 'boilerplate_owner'::name) THEN true
    ELSE (current_setting('app.access_mode'::text, true) = 'admin'::text)
END) WITH CHECK (
CASE
    WHEN (CURRENT_USER = 'boilerplate_owner'::name) THEN true
    ELSE (current_setting('app.access_mode'::text, true) = 'admin'::text)
END);


--
-- Name: carrier_call_logs; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.carrier_call_logs ENABLE ROW LEVEL SECURITY;

--
-- Name: carrier_call_logs carrier_call_logs_access_policy; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY carrier_call_logs_access_policy ON public.carrier_call_logs TO boilerplate_owner, boilerplate_app USING (
CASE
    WHEN (CURRENT_USER = 'boilerplate_owner'::name) THEN true
    ELSE (current_setting('app.access_mode'::text, true) = 'admin'::text)
END) WITH CHECK (
CASE
    WHEN (CURRENT_USER = 'boilerplate_owner'::name) THEN true
    ELSE (current_setting('app.access_mode'::text, true) = 'admin'::text)
END);


--
-- Name: carrier_reconciliations; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.carrier_reconciliations ENABLE ROW LEVEL SECURITY;

--
-- Name: carrier_reconciliations carrier_reconciliations_access_policy; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY carrier_reconciliations_access_policy ON public.carrier_reconciliations TO boilerplate_app USING (
CASE
    WHEN (CURRENT_USER = 'boilerplate_owner'::name) THEN true
    ELSE (current_setting('app.access_mode'::text, true) = 'admin'::text)
END) WITH CHECK (
CASE
    WHEN (CURRENT_USER = 'boilerplate_owner'::name) THEN true
    ELSE (current_setting('app.access_mode'::text, true) = 'admin'::text)
END);


--
-- Name: cart_items; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.cart_items ENABLE ROW LEVEL SECURITY;

--
-- Name: cart_items cart_items_access_policy; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY cart_items_access_policy ON public.cart_items TO boilerplate_owner, boilerplate_app USING (
CASE
    WHEN (CURRENT_USER = 'boilerplate_owner'::name) THEN true
    ELSE ((current_setting('app.access_mode'::text, true) = 'admin'::text) OR ((current_setting('app.access_mode'::text, true) = 'vendor'::text) AND (vendor_id = (NULLIF(current_setting('app.vendor_id'::text, true), ''::text))::uuid)) OR (EXISTS ( SELECT 1
       FROM public.carts c
      WHERE ((c.id = cart_items.cart_id) AND (((current_setting('app.access_mode'::text, true) = 'customer'::text) AND (c.user_id = (NULLIF(current_setting('app.user_id'::text, true), ''::text))::uuid)) OR ((current_setting('app.access_mode'::text, true) = 'visitor'::text) AND (c.user_id IS NULL) AND (c.browsing_session_id = (NULLIF(current_setting('app.visitor_id'::text, true), ''::text))::uuid)))))))
END) WITH CHECK (
CASE
    WHEN (CURRENT_USER = 'boilerplate_owner'::name) THEN true
    ELSE ((current_setting('app.access_mode'::text, true) = 'admin'::text) OR ((current_setting('app.access_mode'::text, true) = 'vendor'::text) AND (vendor_id = (NULLIF(current_setting('app.vendor_id'::text, true), ''::text))::uuid)) OR (EXISTS ( SELECT 1
       FROM public.carts c
      WHERE ((c.id = cart_items.cart_id) AND (((current_setting('app.access_mode'::text, true) = 'customer'::text) AND (c.user_id = (NULLIF(current_setting('app.user_id'::text, true), ''::text))::uuid)) OR ((current_setting('app.access_mode'::text, true) = 'visitor'::text) AND (c.user_id IS NULL) AND (c.browsing_session_id = (NULLIF(current_setting('app.visitor_id'::text, true), ''::text))::uuid)))))))
END);


--
-- Name: cart_vendor_vouchers; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.cart_vendor_vouchers ENABLE ROW LEVEL SECURITY;

--
-- Name: cart_vendor_vouchers cart_vendor_vouchers_access_policy; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY cart_vendor_vouchers_access_policy ON public.cart_vendor_vouchers TO boilerplate_owner, boilerplate_app USING (
CASE
    WHEN (CURRENT_USER = 'boilerplate_owner'::name) THEN true
    ELSE ((current_setting('app.access_mode'::text, true) = 'admin'::text) OR ((current_setting('app.access_mode'::text, true) = 'vendor'::text) AND (vendor_id = (NULLIF(current_setting('app.vendor_id'::text, true), ''::text))::uuid)) OR (EXISTS ( SELECT 1
       FROM public.carts c
      WHERE ((c.id = cart_vendor_vouchers.cart_id) AND (((current_setting('app.access_mode'::text, true) = 'customer'::text) AND (c.user_id = (NULLIF(current_setting('app.user_id'::text, true), ''::text))::uuid)) OR ((current_setting('app.access_mode'::text, true) = 'visitor'::text) AND (c.user_id IS NULL) AND (c.browsing_session_id = (NULLIF(current_setting('app.visitor_id'::text, true), ''::text))::uuid)))))))
END) WITH CHECK (
CASE
    WHEN (CURRENT_USER = 'boilerplate_owner'::name) THEN true
    ELSE ((current_setting('app.access_mode'::text, true) = 'admin'::text) OR ((current_setting('app.access_mode'::text, true) = 'vendor'::text) AND (vendor_id = (NULLIF(current_setting('app.vendor_id'::text, true), ''::text))::uuid)) OR (EXISTS ( SELECT 1
       FROM public.carts c
      WHERE ((c.id = cart_vendor_vouchers.cart_id) AND (((current_setting('app.access_mode'::text, true) = 'customer'::text) AND (c.user_id = (NULLIF(current_setting('app.user_id'::text, true), ''::text))::uuid)) OR ((current_setting('app.access_mode'::text, true) = 'visitor'::text) AND (c.user_id IS NULL) AND (c.browsing_session_id = (NULLIF(current_setting('app.visitor_id'::text, true), ''::text))::uuid)))))))
END);


--
-- Name: carts; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.carts ENABLE ROW LEVEL SECURITY;

--
-- Name: carts carts_access_policy; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY carts_access_policy ON public.carts TO boilerplate_owner, boilerplate_app USING (
CASE
    WHEN (CURRENT_USER = 'boilerplate_owner'::name) THEN true
    ELSE ((current_setting('app.access_mode'::text, true) = 'admin'::text) OR ((current_setting('app.access_mode'::text, true) = 'customer'::text) AND (user_id = (NULLIF(current_setting('app.user_id'::text, true), ''::text))::uuid)) OR ((current_setting('app.access_mode'::text, true) = 'visitor'::text) AND (user_id IS NULL) AND (browsing_session_id = (NULLIF(current_setting('app.visitor_id'::text, true), ''::text))::uuid)))
END) WITH CHECK (
CASE
    WHEN (CURRENT_USER = 'boilerplate_owner'::name) THEN true
    ELSE ((current_setting('app.access_mode'::text, true) = 'admin'::text) OR ((current_setting('app.access_mode'::text, true) = 'customer'::text) AND (user_id = (NULLIF(current_setting('app.user_id'::text, true), ''::text))::uuid)) OR ((current_setting('app.access_mode'::text, true) = 'visitor'::text) AND (user_id IS NULL) AND (browsing_session_id = (NULLIF(current_setting('app.visitor_id'::text, true), ''::text))::uuid)))
END);


--
-- Name: categories; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.categories ENABLE ROW LEVEL SECURITY;

--
-- Name: categories categories_access_policy; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY categories_access_policy ON public.categories TO boilerplate_owner, boilerplate_app USING (
CASE
    WHEN (CURRENT_USER = 'boilerplate_owner'::name) THEN true
    ELSE ((current_setting('app.access_mode'::text, true) = 'admin'::text) OR ((current_setting('app.access_mode'::text, true) = 'public'::text) AND public.catalog_category_is_public(id)) OR ((current_setting('app.access_mode'::text, true) = 'vendor'::text) AND (is_active = true) AND (deleted_at IS NULL)))
END) WITH CHECK ((current_setting('app.access_mode'::text, true) = 'admin'::text));


--
-- Name: chat_conversations; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.chat_conversations ENABLE ROW LEVEL SECURITY;

--
-- Name: chat_conversations chat_conversations_access_policy; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY chat_conversations_access_policy ON public.chat_conversations TO boilerplate_owner, boilerplate_app USING (
CASE
    WHEN (CURRENT_USER = 'boilerplate_owner'::name) THEN true
    ELSE ((current_setting('app.access_mode'::text, true) = 'admin'::text) OR ((current_setting('app.access_mode'::text, true) = 'vendor'::text) AND (vendor_id = (NULLIF(current_setting('app.vendor_id'::text, true), ''::text))::uuid)) OR ((current_setting('app.access_mode'::text, true) = 'customer'::text) AND (customer_id = (NULLIF(current_setting('app.user_id'::text, true), ''::text))::uuid)))
END) WITH CHECK (
CASE
    WHEN (CURRENT_USER = 'boilerplate_owner'::name) THEN true
    ELSE ((current_setting('app.access_mode'::text, true) = 'admin'::text) OR ((current_setting('app.access_mode'::text, true) = 'vendor'::text) AND (vendor_id = (NULLIF(current_setting('app.vendor_id'::text, true), ''::text))::uuid)) OR ((current_setting('app.access_mode'::text, true) = 'customer'::text) AND (customer_id = (NULLIF(current_setting('app.user_id'::text, true), ''::text))::uuid)))
END);


--
-- Name: chat_messages; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.chat_messages ENABLE ROW LEVEL SECURITY;

--
-- Name: chat_messages chat_messages_access_policy; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY chat_messages_access_policy ON public.chat_messages TO boilerplate_owner, boilerplate_app USING (
CASE
    WHEN (CURRENT_USER = 'boilerplate_owner'::name) THEN true
    ELSE ((current_setting('app.access_mode'::text, true) = 'admin'::text) OR (EXISTS ( SELECT 1
       FROM public.chat_conversations c
      WHERE ((c.id = chat_messages.conversation_id) AND (((current_setting('app.access_mode'::text, true) = 'vendor'::text) AND (c.vendor_id = (NULLIF(current_setting('app.vendor_id'::text, true), ''::text))::uuid)) OR ((current_setting('app.access_mode'::text, true) = 'customer'::text) AND (c.customer_id = (NULLIF(current_setting('app.user_id'::text, true), ''::text))::uuid)))))))
END) WITH CHECK (
CASE
    WHEN (CURRENT_USER = 'boilerplate_owner'::name) THEN true
    ELSE ((current_setting('app.access_mode'::text, true) = 'admin'::text) OR (EXISTS ( SELECT 1
       FROM public.chat_conversations c
      WHERE ((c.id = chat_messages.conversation_id) AND (((current_setting('app.access_mode'::text, true) = 'vendor'::text) AND (c.vendor_id = (NULLIF(current_setting('app.vendor_id'::text, true), ''::text))::uuid)) OR ((current_setting('app.access_mode'::text, true) = 'customer'::text) AND (c.customer_id = (NULLIF(current_setting('app.user_id'::text, true), ''::text))::uuid)))))))
END);


--
-- Name: dispute_evidence; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.dispute_evidence ENABLE ROW LEVEL SECURITY;

--
-- Name: dispute_evidence dispute_evidence_access_policy; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY dispute_evidence_access_policy ON public.dispute_evidence TO boilerplate_owner, boilerplate_app USING (
CASE
    WHEN (CURRENT_USER = 'boilerplate_owner'::name) THEN true
    ELSE ((current_setting('app.access_mode'::text, true) = 'admin'::text) OR ((current_setting('app.access_mode'::text, true) = 'vendor'::text) AND (EXISTS ( SELECT 1
       FROM public.disputes d
      WHERE ((d.id = dispute_evidence.dispute_id) AND (d.vendor_id = (NULLIF(current_setting('app.vendor_id'::text, true), ''::text))::uuid))))) OR ((current_setting('app.access_mode'::text, true) = 'customer'::text) AND (EXISTS ( SELECT 1
       FROM public.disputes d
      WHERE ((d.id = dispute_evidence.dispute_id) AND (d.buyer_id = (NULLIF(current_setting('app.user_id'::text, true), ''::text))::uuid))))))
END) WITH CHECK (
CASE
    WHEN (CURRENT_USER = 'boilerplate_owner'::name) THEN true
    ELSE (current_setting('app.access_mode'::text, true) = 'admin'::text)
END);


--
-- Name: disputes; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.disputes ENABLE ROW LEVEL SECURITY;

--
-- Name: disputes disputes_access_policy; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY disputes_access_policy ON public.disputes TO boilerplate_owner, boilerplate_app USING (
CASE
    WHEN (CURRENT_USER = 'boilerplate_owner'::name) THEN true
    ELSE ((current_setting('app.access_mode'::text, true) = 'admin'::text) OR ((current_setting('app.access_mode'::text, true) = 'vendor'::text) AND (vendor_id = (NULLIF(current_setting('app.vendor_id'::text, true), ''::text))::uuid)) OR ((current_setting('app.access_mode'::text, true) = 'customer'::text) AND (buyer_id = (NULLIF(current_setting('app.user_id'::text, true), ''::text))::uuid)))
END) WITH CHECK (
CASE
    WHEN (CURRENT_USER = 'boilerplate_owner'::name) THEN true
    ELSE (current_setting('app.access_mode'::text, true) = 'admin'::text)
END);


--
-- Name: financial_ledger_entries; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.financial_ledger_entries ENABLE ROW LEVEL SECURITY;

--
-- Name: financial_ledger_entries financial_ledger_entries_access_policy; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY financial_ledger_entries_access_policy ON public.financial_ledger_entries TO boilerplate_owner, boilerplate_app USING (
CASE
    WHEN (CURRENT_USER = 'boilerplate_owner'::name) THEN true
    ELSE ((current_setting('app.access_mode'::text, true) = 'admin'::text) OR ((current_setting('app.access_mode'::text, true) = 'vendor'::text) AND (vendor_id = (NULLIF(current_setting('app.vendor_id'::text, true), ''::text))::uuid)) OR ((current_setting('app.access_mode'::text, true) = 'customer'::text) AND (buyer_id = (NULLIF(current_setting('app.user_id'::text, true), ''::text))::uuid)))
END) WITH CHECK (
CASE
    WHEN (CURRENT_USER = 'boilerplate_owner'::name) THEN true
    ELSE (current_setting('app.access_mode'::text, true) = 'admin'::text)
END);


--
-- Name: flash_sale_products; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.flash_sale_products ENABLE ROW LEVEL SECURITY;

--
-- Name: flash_sale_products flash_sale_products_access_policy; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY flash_sale_products_access_policy ON public.flash_sale_products TO boilerplate_owner, boilerplate_app USING (
CASE
    WHEN (CURRENT_USER = 'boilerplate_owner'::name) THEN true
    ELSE ((current_setting('app.access_mode'::text, true) = 'admin'::text) OR ((current_setting('app.access_mode'::text, true) = 'public'::text) AND public.flash_sale_product_is_public(id)))
END) WITH CHECK ((current_setting('app.access_mode'::text, true) = 'admin'::text));


--
-- Name: flash_sales; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.flash_sales ENABLE ROW LEVEL SECURITY;

--
-- Name: flash_sales flash_sales_access_policy; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY flash_sales_access_policy ON public.flash_sales TO boilerplate_owner, boilerplate_app USING (
CASE
    WHEN (CURRENT_USER = 'boilerplate_owner'::name) THEN true
    ELSE ((current_setting('app.access_mode'::text, true) = 'admin'::text) OR ((current_setting('app.access_mode'::text, true) = 'public'::text) AND (status = 'PUBLISHED'::text) AND (deleted_at IS NULL) AND (starts_at <= statement_timestamp()) AND (ends_at > statement_timestamp())))
END) WITH CHECK ((current_setting('app.access_mode'::text, true) = 'admin'::text));


--
-- Name: home_section_products; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.home_section_products ENABLE ROW LEVEL SECURITY;

--
-- Name: home_section_products home_section_products_access_policy; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY home_section_products_access_policy ON public.home_section_products TO boilerplate_app USING (
CASE
    WHEN (CURRENT_USER = 'boilerplate_owner'::name) THEN true
    ELSE ((current_setting('app.access_mode'::text, true) = 'admin'::text) OR ((current_setting('app.access_mode'::text, true) = 'public'::text) AND (EXISTS ( SELECT 1
       FROM public.home_sections s
      WHERE ((s.id = home_section_products.section_id) AND (s.is_published = true)))) AND public.catalog_product_is_public(product_id)))
END) WITH CHECK (
CASE
    WHEN (CURRENT_USER = 'boilerplate_owner'::name) THEN true
    ELSE (current_setting('app.access_mode'::text, true) = 'admin'::text)
END);


--
-- Name: home_sections; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.home_sections ENABLE ROW LEVEL SECURITY;

--
-- Name: home_sections home_sections_access_policy; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY home_sections_access_policy ON public.home_sections TO boilerplate_app USING (
CASE
    WHEN (CURRENT_USER = 'boilerplate_owner'::name) THEN true
    ELSE ((current_setting('app.access_mode'::text, true) = 'admin'::text) OR ((current_setting('app.access_mode'::text, true) = 'public'::text) AND (is_published = true)))
END) WITH CHECK (
CASE
    WHEN (CURRENT_USER = 'boilerplate_owner'::name) THEN true
    ELSE (current_setting('app.access_mode'::text, true) = 'admin'::text)
END);


--
-- Name: media_assets; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.media_assets ENABLE ROW LEVEL SECURITY;

--
-- Name: media_assets media_assets_access_policy; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY media_assets_access_policy ON public.media_assets TO boilerplate_owner, boilerplate_app USING (
CASE
    WHEN (CURRENT_USER = 'boilerplate_owner'::name) THEN true
    ELSE ((current_setting('app.access_mode'::text, true) = 'admin'::text) OR ((current_setting('app.access_mode'::text, true) = 'vendor'::text) AND ((vendor_id = (NULLIF(current_setting('app.vendor_id'::text, true), ''::text))::uuid) OR ((visibility = 'PUBLIC'::text) AND (status = 'PUBLISHED'::text) AND (deleted_at IS NULL)))) OR ((current_setting('app.access_mode'::text, true) = 'public'::text) AND (visibility = 'PUBLIC'::text) AND (status = 'PUBLISHED'::text) AND (deleted_at IS NULL)))
END) WITH CHECK (
CASE
    WHEN (CURRENT_USER = 'boilerplate_owner'::name) THEN true
    ELSE ((current_setting('app.access_mode'::text, true) = 'admin'::text) OR ((current_setting('app.access_mode'::text, true) = 'vendor'::text) AND (vendor_id = (NULLIF(current_setting('app.vendor_id'::text, true), ''::text))::uuid) AND (status = 'PENDING'::text) AND (visibility = 'PRIVATE'::text)))
END);


--
-- Name: order_items; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.order_items ENABLE ROW LEVEL SECURITY;

--
-- Name: order_items order_items_access_policy; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY order_items_access_policy ON public.order_items TO boilerplate_owner, boilerplate_app USING (
CASE
    WHEN (CURRENT_USER = 'boilerplate_owner'::name) THEN true
    ELSE ((current_setting('app.access_mode'::text, true) = 'admin'::text) OR ((current_setting('app.access_mode'::text, true) = 'vendor'::text) AND (vendor_id = (NULLIF(current_setting('app.vendor_id'::text, true), ''::text))::uuid)) OR ((current_setting('app.access_mode'::text, true) = 'customer'::text) AND (buyer_id = (NULLIF(current_setting('app.user_id'::text, true), ''::text))::uuid)))
END) WITH CHECK (
CASE
    WHEN (CURRENT_USER = 'boilerplate_owner'::name) THEN true
    ELSE ((current_setting('app.access_mode'::text, true) = 'admin'::text) OR ((current_setting('app.access_mode'::text, true) = 'customer'::text) AND (buyer_id = (NULLIF(current_setting('app.user_id'::text, true), ''::text))::uuid)))
END);


--
-- Name: order_state_history; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.order_state_history ENABLE ROW LEVEL SECURITY;

--
-- Name: order_state_history order_state_history_access_policy; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY order_state_history_access_policy ON public.order_state_history TO boilerplate_owner, boilerplate_app USING (
CASE
    WHEN (CURRENT_USER = 'boilerplate_owner'::name) THEN true
    ELSE ((current_setting('app.access_mode'::text, true) = 'admin'::text) OR ((current_setting('app.access_mode'::text, true) = 'vendor'::text) AND (vendor_id = (NULLIF(current_setting('app.vendor_id'::text, true), ''::text))::uuid)) OR ((current_setting('app.access_mode'::text, true) = 'customer'::text) AND (buyer_id = (NULLIF(current_setting('app.user_id'::text, true), ''::text))::uuid)))
END) WITH CHECK (
CASE
    WHEN (CURRENT_USER = 'boilerplate_owner'::name) THEN true
    ELSE ((current_setting('app.access_mode'::text, true) = 'admin'::text) OR ((current_setting('app.access_mode'::text, true) = 'vendor'::text) AND (vendor_id = (NULLIF(current_setting('app.vendor_id'::text, true), ''::text))::uuid)) OR ((current_setting('app.access_mode'::text, true) = 'customer'::text) AND (buyer_id = (NULLIF(current_setting('app.user_id'::text, true), ''::text))::uuid)))
END);


--
-- Name: orders; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.orders ENABLE ROW LEVEL SECURITY;

--
-- Name: orders orders_access_policy; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY orders_access_policy ON public.orders TO boilerplate_owner, boilerplate_app USING (
CASE
    WHEN (CURRENT_USER = 'boilerplate_owner'::name) THEN true
    ELSE ((current_setting('app.access_mode'::text, true) = 'admin'::text) OR ((current_setting('app.access_mode'::text, true) = 'customer'::text) AND (buyer_id = (NULLIF(current_setting('app.user_id'::text, true), ''::text))::uuid)))
END) WITH CHECK (
CASE
    WHEN (CURRENT_USER = 'boilerplate_owner'::name) THEN true
    ELSE ((current_setting('app.access_mode'::text, true) = 'admin'::text) OR ((current_setting('app.access_mode'::text, true) = 'customer'::text) AND (buyer_id = (NULLIF(current_setting('app.user_id'::text, true), ''::text))::uuid)))
END);


--
-- Name: outbox_events; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.outbox_events ENABLE ROW LEVEL SECURITY;

--
-- Name: outbox_events outbox_events_access_policy; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY outbox_events_access_policy ON public.outbox_events TO boilerplate_owner, boilerplate_app USING (
CASE
    WHEN (CURRENT_USER = 'boilerplate_owner'::name) THEN true
    ELSE ((current_setting('app.access_mode'::text, true) = 'admin'::text) OR (current_setting('app.access_mode'::text, true) = 'customer'::text) OR (current_setting('app.access_mode'::text, true) = 'vendor'::text))
END) WITH CHECK (
CASE
    WHEN (CURRENT_USER = 'boilerplate_owner'::name) THEN true
    ELSE ((current_setting('app.access_mode'::text, true) = 'admin'::text) OR (current_setting('app.access_mode'::text, true) = 'customer'::text) OR (current_setting('app.access_mode'::text, true) = 'vendor'::text))
END);


--
-- Name: payments; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.payments ENABLE ROW LEVEL SECURITY;

--
-- Name: payments payments_access_policy; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY payments_access_policy ON public.payments TO boilerplate_owner, boilerplate_app USING (
CASE
    WHEN (CURRENT_USER = 'boilerplate_owner'::name) THEN true
    ELSE ((current_setting('app.access_mode'::text, true) = 'admin'::text) OR ((current_setting('app.access_mode'::text, true) = 'customer'::text) AND (buyer_id = (NULLIF(current_setting('app.user_id'::text, true), ''::text))::uuid)))
END) WITH CHECK (
CASE
    WHEN (CURRENT_USER = 'boilerplate_owner'::name) THEN true
    ELSE ((current_setting('app.access_mode'::text, true) = 'admin'::text) OR ((current_setting('app.access_mode'::text, true) = 'customer'::text) AND (buyer_id = (NULLIF(current_setting('app.user_id'::text, true), ''::text))::uuid)))
END);


--
-- Name: payout_batches; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.payout_batches ENABLE ROW LEVEL SECURITY;

--
-- Name: payout_batches payout_batches_access_policy; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY payout_batches_access_policy ON public.payout_batches TO boilerplate_owner, boilerplate_app USING (
CASE
    WHEN (CURRENT_USER = 'boilerplate_owner'::name) THEN true
    ELSE (current_setting('app.access_mode'::text, true) = 'admin'::text)
END) WITH CHECK (
CASE
    WHEN (CURRENT_USER = 'boilerplate_owner'::name) THEN true
    ELSE (current_setting('app.access_mode'::text, true) = 'admin'::text)
END);


--
-- Name: payout_item_sub_orders; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.payout_item_sub_orders ENABLE ROW LEVEL SECURITY;

--
-- Name: payout_item_sub_orders payout_item_sub_orders_access_policy; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY payout_item_sub_orders_access_policy ON public.payout_item_sub_orders TO boilerplate_owner, boilerplate_app USING (
CASE
    WHEN (CURRENT_USER = 'boilerplate_owner'::name) THEN true
    ELSE ((current_setting('app.access_mode'::text, true) = 'admin'::text) OR ((current_setting('app.access_mode'::text, true) = 'vendor'::text) AND (vendor_id = (NULLIF(current_setting('app.vendor_id'::text, true), ''::text))::uuid)))
END) WITH CHECK (
CASE
    WHEN (CURRENT_USER = 'boilerplate_owner'::name) THEN true
    ELSE (current_setting('app.access_mode'::text, true) = 'admin'::text)
END);


--
-- Name: payout_items; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.payout_items ENABLE ROW LEVEL SECURITY;

--
-- Name: payout_items payout_items_access_policy; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY payout_items_access_policy ON public.payout_items TO boilerplate_owner, boilerplate_app USING (
CASE
    WHEN (CURRENT_USER = 'boilerplate_owner'::name) THEN true
    ELSE ((current_setting('app.access_mode'::text, true) = 'admin'::text) OR ((current_setting('app.access_mode'::text, true) = 'vendor'::text) AND (vendor_id = (NULLIF(current_setting('app.vendor_id'::text, true), ''::text))::uuid)))
END) WITH CHECK (
CASE
    WHEN (CURRENT_USER = 'boilerplate_owner'::name) THEN true
    ELSE (current_setting('app.access_mode'::text, true) = 'admin'::text)
END);


--
-- Name: platform_promotion_budgets; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.platform_promotion_budgets ENABLE ROW LEVEL SECURITY;

--
-- Name: platform_promotion_budgets platform_promotion_budgets_access_policy; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY platform_promotion_budgets_access_policy ON public.platform_promotion_budgets TO boilerplate_app USING (
CASE
    WHEN (CURRENT_USER = 'boilerplate_owner'::name) THEN true
    ELSE (current_setting('app.access_mode'::text, true) = 'admin'::text)
END) WITH CHECK (
CASE
    WHEN (CURRENT_USER = 'boilerplate_owner'::name) THEN true
    ELSE (current_setting('app.access_mode'::text, true) = 'admin'::text)
END);


--
-- Name: platform_vouchers; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.platform_vouchers ENABLE ROW LEVEL SECURITY;

--
-- Name: platform_vouchers platform_vouchers_access_policy; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY platform_vouchers_access_policy ON public.platform_vouchers TO boilerplate_owner, boilerplate_app USING (
CASE
    WHEN (CURRENT_USER = 'boilerplate_owner'::name) THEN true
    ELSE ((current_setting('app.access_mode'::text, true) = 'admin'::text) OR ((current_setting('app.access_mode'::text, true) = ANY (ARRAY['public'::text, 'customer'::text, 'visitor'::text])) AND (is_active = true) AND (deleted_at IS NULL) AND (starts_at <= now()) AND (expires_at > now())))
END) WITH CHECK (
CASE
    WHEN (CURRENT_USER = 'boilerplate_owner'::name) THEN true
    ELSE (current_setting('app.access_mode'::text, true) = 'admin'::text)
END);


--
-- Name: product_certifications; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.product_certifications ENABLE ROW LEVEL SECURITY;

--
-- Name: product_certifications product_certifications_access_policy; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY product_certifications_access_policy ON public.product_certifications TO boilerplate_owner, boilerplate_app USING (
CASE
    WHEN (CURRENT_USER = 'boilerplate_owner'::name) THEN true
    ELSE ((current_setting('app.access_mode'::text, true) = 'admin'::text) OR ((current_setting('app.access_mode'::text, true) = 'vendor'::text) AND (vendor_id = (NULLIF(current_setting('app.vendor_id'::text, true), ''::text))::uuid)) OR ((current_setting('app.access_mode'::text, true) = 'public'::text) AND is_current AND (status = 'VERIFIED'::text) AND (deleted_at IS NULL) AND (issued_at <= statement_timestamp()) AND (expires_at > statement_timestamp()) AND public.catalog_product_is_public(product_id)))
END) WITH CHECK (
CASE
    WHEN (CURRENT_USER = 'boilerplate_owner'::name) THEN true
    ELSE ((current_setting('app.access_mode'::text, true) = 'admin'::text) OR ((current_setting('app.access_mode'::text, true) = 'vendor'::text) AND (vendor_id = (NULLIF(current_setting('app.vendor_id'::text, true), ''::text))::uuid)))
END);


--
-- Name: product_images; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.product_images ENABLE ROW LEVEL SECURITY;

--
-- Name: product_images product_images_access_policy; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY product_images_access_policy ON public.product_images TO boilerplate_owner, boilerplate_app USING (
CASE
    WHEN (CURRENT_USER = 'boilerplate_owner'::name) THEN true
    ELSE ((current_setting('app.access_mode'::text, true) = 'admin'::text) OR ((current_setting('app.access_mode'::text, true) = 'vendor'::text) AND (EXISTS ( SELECT 1
       FROM public.products p
      WHERE ((p.id = product_images.product_id) AND (p.vendor_id = (NULLIF(current_setting('app.vendor_id'::text, true), ''::text))::uuid))))) OR ((current_setting('app.access_mode'::text, true) = 'public'::text) AND (deleted_at IS NULL) AND public.catalog_product_is_public(product_id) AND (EXISTS ( SELECT 1
       FROM public.media_assets m
      WHERE (m.id = product_images.asset_id)))))
END) WITH CHECK (
CASE
    WHEN (CURRENT_USER = 'boilerplate_owner'::name) THEN true
    ELSE ((current_setting('app.access_mode'::text, true) = 'admin'::text) OR ((current_setting('app.access_mode'::text, true) = 'vendor'::text) AND (EXISTS ( SELECT 1
       FROM public.products p
      WHERE ((p.id = product_images.product_id) AND (p.vendor_id = (NULLIF(current_setting('app.vendor_id'::text, true), ''::text))::uuid)))) AND (EXISTS ( SELECT 1
       FROM public.media_assets m
      WHERE ((m.id = product_images.asset_id) AND (m.vendor_id = (NULLIF(current_setting('app.vendor_id'::text, true), ''::text))::uuid) AND (m.deleted_at IS NULL))))))
END);


--
-- Name: product_interactions; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.product_interactions ENABLE ROW LEVEL SECURITY;

--
-- Name: product_interactions product_interactions_access_policy; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY product_interactions_access_policy ON public.product_interactions TO boilerplate_owner, boilerplate_app USING (
CASE
    WHEN (CURRENT_USER = 'boilerplate_owner'::name) THEN true
    ELSE ((current_setting('app.access_mode'::text, true) = 'admin'::text) OR ((current_setting('app.access_mode'::text, true) = 'customer'::text) AND (user_id = (NULLIF(current_setting('app.user_id'::text, true), ''::text))::uuid)) OR ((current_setting('app.access_mode'::text, true) = 'visitor'::text) AND (browsing_session_id = (NULLIF(current_setting('app.visitor_id'::text, true), ''::text))::uuid) AND public.browsing_session_is_active(browsing_session_id)))
END) WITH CHECK (
CASE
    WHEN (CURRENT_USER = 'boilerplate_owner'::name) THEN true
    ELSE ((current_setting('app.access_mode'::text, true) = 'admin'::text) OR ((current_setting('app.access_mode'::text, true) = 'customer'::text) AND (user_id = (NULLIF(current_setting('app.user_id'::text, true), ''::text))::uuid)) OR ((current_setting('app.access_mode'::text, true) = 'visitor'::text) AND (browsing_session_id = (NULLIF(current_setting('app.visitor_id'::text, true), ''::text))::uuid) AND public.browsing_session_is_active(browsing_session_id)))
END);


--
-- Name: product_variants; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.product_variants ENABLE ROW LEVEL SECURITY;

--
-- Name: product_variants product_variants_access_policy; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY product_variants_access_policy ON public.product_variants TO boilerplate_owner, boilerplate_app USING (
CASE
    WHEN (CURRENT_USER = 'boilerplate_owner'::name) THEN true
    ELSE ((current_setting('app.access_mode'::text, true) = 'admin'::text) OR ((current_setting('app.access_mode'::text, true) = 'vendor'::text) AND (vendor_id = (NULLIF(current_setting('app.vendor_id'::text, true), ''::text))::uuid)) OR ((current_setting('app.access_mode'::text, true) = 'public'::text) AND is_active AND (deleted_at IS NULL) AND (price_minor > 0) AND public.catalog_product_is_public(product_id)))
END) WITH CHECK (
CASE
    WHEN (CURRENT_USER = 'boilerplate_owner'::name) THEN true
    ELSE ((current_setting('app.access_mode'::text, true) = 'admin'::text) OR ((current_setting('app.access_mode'::text, true) = 'vendor'::text) AND (vendor_id = (NULLIF(current_setting('app.vendor_id'::text, true), ''::text))::uuid)))
END);


--
-- Name: products; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.products ENABLE ROW LEVEL SECURITY;

--
-- Name: products products_access_policy; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY products_access_policy ON public.products TO boilerplate_owner, boilerplate_app USING (
CASE
    WHEN (CURRENT_USER = 'boilerplate_owner'::name) THEN true
    ELSE ((current_setting('app.access_mode'::text, true) = 'admin'::text) OR ((current_setting('app.access_mode'::text, true) = 'vendor'::text) AND (vendor_id = (NULLIF(current_setting('app.vendor_id'::text, true), ''::text))::uuid)) OR ((current_setting('app.access_mode'::text, true) = 'public'::text) AND public.catalog_product_is_public(id)))
END) WITH CHECK (
CASE
    WHEN (CURRENT_USER = 'boilerplate_owner'::name) THEN true
    ELSE ((current_setting('app.access_mode'::text, true) = 'admin'::text) OR ((current_setting('app.access_mode'::text, true) = 'vendor'::text) AND (vendor_id = (NULLIF(current_setting('app.vendor_id'::text, true), ''::text))::uuid)))
END);


--
-- Name: products_reviews; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.products_reviews ENABLE ROW LEVEL SECURITY;

--
-- Name: products_reviews products_reviews_access_policy; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY products_reviews_access_policy ON public.products_reviews TO boilerplate_app USING (
CASE
    WHEN (CURRENT_USER = 'boilerplate_owner'::name) THEN true
    ELSE ((current_setting('app.access_mode'::text, true) = 'admin'::text) OR ((current_setting('app.access_mode'::text, true) = 'vendor'::text) AND (EXISTS ( SELECT 1
       FROM public.products p
      WHERE ((p.id = products_reviews.product_id) AND (p.vendor_id = (NULLIF(current_setting('app.vendor_id'::text, true), ''::text))::uuid))))) OR ((current_setting('app.access_mode'::text, true) = 'public'::text) AND (status = 'APPROVED'::text) AND (deleted_at IS NULL) AND public.catalog_product_is_public(product_id)))
END) WITH CHECK (
CASE
    WHEN (CURRENT_USER = 'boilerplate_owner'::name) THEN true
    ELSE ((current_setting('app.access_mode'::text, true) = 'admin'::text) OR ((current_setting('app.access_mode'::text, true) = 'vendor'::text) AND (EXISTS ( SELECT 1
       FROM public.products p
      WHERE ((p.id = products_reviews.product_id) AND (p.vendor_id = (NULLIF(current_setting('app.vendor_id'::text, true), ''::text))::uuid))))))
END);


--
-- Name: provinces; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.provinces ENABLE ROW LEVEL SECURITY;

--
-- Name: provinces provinces_access_policy; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY provinces_access_policy ON public.provinces TO boilerplate_owner, boilerplate_app USING (
CASE
    WHEN (CURRENT_USER = 'boilerplate_owner'::name) THEN true
    ELSE ((current_setting('app.access_mode'::text, true) = 'admin'::text) OR ((current_setting('app.access_mode'::text, true) = ANY (ARRAY['public'::text, 'vendor'::text])) AND (is_active = true) AND (EXISTS ( SELECT 1
       FROM public.regions r
      WHERE ((r.id = provinces.region_id) AND (r.is_active = true))))))
END) WITH CHECK ((current_setting('app.access_mode'::text, true) = 'admin'::text));


--
-- Name: refunds; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.refunds ENABLE ROW LEVEL SECURITY;

--
-- Name: refunds refunds_access_policy; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY refunds_access_policy ON public.refunds TO boilerplate_owner, boilerplate_app USING (
CASE
    WHEN (CURRENT_USER = 'boilerplate_owner'::name) THEN true
    ELSE ((current_setting('app.access_mode'::text, true) = 'admin'::text) OR ((current_setting('app.access_mode'::text, true) = 'vendor'::text) AND (vendor_id = (NULLIF(current_setting('app.vendor_id'::text, true), ''::text))::uuid)) OR ((current_setting('app.access_mode'::text, true) = 'customer'::text) AND (buyer_id = (NULLIF(current_setting('app.user_id'::text, true), ''::text))::uuid)))
END) WITH CHECK (
CASE
    WHEN (CURRENT_USER = 'boilerplate_owner'::name) THEN true
    ELSE (current_setting('app.access_mode'::text, true) = 'admin'::text)
END);


--
-- Name: regions; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.regions ENABLE ROW LEVEL SECURITY;

--
-- Name: regions regions_access_policy; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY regions_access_policy ON public.regions TO boilerplate_owner, boilerplate_app USING (
CASE
    WHEN (CURRENT_USER = 'boilerplate_owner'::name) THEN true
    ELSE ((current_setting('app.access_mode'::text, true) = 'admin'::text) OR ((current_setting('app.access_mode'::text, true) = ANY (ARRAY['public'::text, 'vendor'::text])) AND (is_active = true)))
END) WITH CHECK ((current_setting('app.access_mode'::text, true) = 'admin'::text));


--
-- Name: rto_assessments; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.rto_assessments ENABLE ROW LEVEL SECURITY;

--
-- Name: rto_assessments rto_assessments_access_policy; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY rto_assessments_access_policy ON public.rto_assessments TO boilerplate_owner, boilerplate_app USING (
CASE
    WHEN (CURRENT_USER = 'boilerplate_owner'::name) THEN true
    ELSE ((current_setting('app.access_mode'::text, true) = 'admin'::text) OR ((current_setting('app.access_mode'::text, true) = 'vendor'::text) AND (vendor_id = (NULLIF(current_setting('app.vendor_id'::text, true), ''::text))::uuid)))
END) WITH CHECK (
CASE
    WHEN (CURRENT_USER = 'boilerplate_owner'::name) THEN true
    ELSE (current_setting('app.access_mode'::text, true) = 'admin'::text)
END);


--
-- Name: sessions; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.sessions ENABLE ROW LEVEL SECURITY;

--
-- Name: sessions sessions_access_policy; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY sessions_access_policy ON public.sessions TO boilerplate_app USING ((current_setting('app.access_mode'::text, true) = 'admin'::text)) WITH CHECK ((current_setting('app.access_mode'::text, true) = 'admin'::text));


--
-- Name: shipments; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.shipments ENABLE ROW LEVEL SECURITY;

--
-- Name: shipments shipments_access_policy; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY shipments_access_policy ON public.shipments TO boilerplate_app USING (
CASE
    WHEN (CURRENT_USER = 'boilerplate_owner'::name) THEN true
    ELSE ((current_setting('app.access_mode'::text, true) = 'admin'::text) OR ((current_setting('app.access_mode'::text, true) = 'vendor'::text) AND (vendor_id = (NULLIF(current_setting('app.vendor_id'::text, true), ''::text))::uuid)) OR ((current_setting('app.access_mode'::text, true) = 'customer'::text) AND (EXISTS ( SELECT 1
       FROM public.orders o
      WHERE ((o.id = shipments.order_id) AND (o.buyer_id = (NULLIF(current_setting('app.user_id'::text, true), ''::text))::uuid))))))
END) WITH CHECK (
CASE
    WHEN (CURRENT_USER = 'boilerplate_owner'::name) THEN true
    ELSE ((current_setting('app.access_mode'::text, true) = 'admin'::text) OR ((current_setting('app.access_mode'::text, true) = 'vendor'::text) AND (vendor_id = (NULLIF(current_setting('app.vendor_id'::text, true), ''::text))::uuid)) OR ((current_setting('app.access_mode'::text, true) = 'customer'::text) AND (EXISTS ( SELECT 1
       FROM public.orders o
      WHERE ((o.id = shipments.order_id) AND (o.buyer_id = (NULLIF(current_setting('app.user_id'::text, true), ''::text))::uuid))))))
END);


--
-- Name: shipping_adjustments; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.shipping_adjustments ENABLE ROW LEVEL SECURITY;

--
-- Name: shipping_adjustments shipping_adjustments_access_policy; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY shipping_adjustments_access_policy ON public.shipping_adjustments TO boilerplate_owner, boilerplate_app USING (
CASE
    WHEN (CURRENT_USER = 'boilerplate_owner'::name) THEN true
    ELSE ((current_setting('app.access_mode'::text, true) = 'admin'::text) OR ((current_setting('app.access_mode'::text, true) = 'vendor'::text) AND (vendor_id = (NULLIF(current_setting('app.vendor_id'::text, true), ''::text))::uuid)))
END) WITH CHECK (
CASE
    WHEN (CURRENT_USER = 'boilerplate_owner'::name) THEN true
    ELSE (current_setting('app.access_mode'::text, true) = 'admin'::text)
END);


--
-- Name: stock_reservations; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.stock_reservations ENABLE ROW LEVEL SECURITY;

--
-- Name: stock_reservations stock_reservations_access_policy; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY stock_reservations_access_policy ON public.stock_reservations TO boilerplate_owner, boilerplate_app USING (
CASE
    WHEN (CURRENT_USER = 'boilerplate_owner'::name) THEN true
    ELSE ((current_setting('app.access_mode'::text, true) = 'admin'::text) OR ((current_setting('app.access_mode'::text, true) = 'vendor'::text) AND (vendor_id = (NULLIF(current_setting('app.vendor_id'::text, true), ''::text))::uuid)) OR ((current_setting('app.access_mode'::text, true) = 'customer'::text) AND (buyer_id = (NULLIF(current_setting('app.user_id'::text, true), ''::text))::uuid)))
END) WITH CHECK (
CASE
    WHEN (CURRENT_USER = 'boilerplate_owner'::name) THEN true
    ELSE ((current_setting('app.access_mode'::text, true) = 'admin'::text) OR ((current_setting('app.access_mode'::text, true) = 'customer'::text) AND (buyer_id = (NULLIF(current_setting('app.user_id'::text, true), ''::text))::uuid)))
END);


--
-- Name: stories; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.stories ENABLE ROW LEVEL SECURITY;

--
-- Name: stories stories_access_policy; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY stories_access_policy ON public.stories TO boilerplate_owner, boilerplate_app USING (
CASE
    WHEN (CURRENT_USER = 'boilerplate_owner'::name) THEN true
    ELSE ((current_setting('app.access_mode'::text, true) = 'admin'::text) OR ((current_setting('app.access_mode'::text, true) = 'public'::text) AND public.story_is_public(id)))
END) WITH CHECK ((current_setting('app.access_mode'::text, true) = 'admin'::text));


--
-- Name: sub_orders; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.sub_orders ENABLE ROW LEVEL SECURITY;

--
-- Name: sub_orders sub_orders_access_policy; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY sub_orders_access_policy ON public.sub_orders TO boilerplate_owner, boilerplate_app USING (
CASE
    WHEN (CURRENT_USER = 'boilerplate_owner'::name) THEN true
    ELSE ((current_setting('app.access_mode'::text, true) = 'admin'::text) OR ((current_setting('app.access_mode'::text, true) = 'vendor'::text) AND (vendor_id = (NULLIF(current_setting('app.vendor_id'::text, true), ''::text))::uuid)) OR ((current_setting('app.access_mode'::text, true) = 'customer'::text) AND (buyer_id = (NULLIF(current_setting('app.user_id'::text, true), ''::text))::uuid)))
END) WITH CHECK (
CASE
    WHEN (CURRENT_USER = 'boilerplate_owner'::name) THEN true
    ELSE ((current_setting('app.access_mode'::text, true) = 'admin'::text) OR ((current_setting('app.access_mode'::text, true) = 'vendor'::text) AND (vendor_id = (NULLIF(current_setting('app.vendor_id'::text, true), ''::text))::uuid)) OR ((current_setting('app.access_mode'::text, true) = 'customer'::text) AND (buyer_id = (NULLIF(current_setting('app.user_id'::text, true), ''::text))::uuid)))
END);


--
-- Name: support_ticket_messages; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.support_ticket_messages ENABLE ROW LEVEL SECURITY;

--
-- Name: support_ticket_messages support_ticket_messages_access_policy; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY support_ticket_messages_access_policy ON public.support_ticket_messages TO boilerplate_app USING (
CASE
    WHEN (CURRENT_USER = 'boilerplate_owner'::name) THEN true
    ELSE ((current_setting('app.access_mode'::text, true) = 'admin'::text) OR (EXISTS ( SELECT 1
       FROM public.support_tickets t
      WHERE ((t.id = support_ticket_messages.ticket_id) AND (((current_setting('app.access_mode'::text, true) = 'vendor'::text) AND (t.vendor_id = (NULLIF(current_setting('app.vendor_id'::text, true), ''::text))::uuid)) OR ((current_setting('app.access_mode'::text, true) = 'customer'::text) AND (t.customer_user_id = (NULLIF(current_setting('app.user_id'::text, true), ''::text))::uuid)))))))
END) WITH CHECK (
CASE
    WHEN (CURRENT_USER = 'boilerplate_owner'::name) THEN true
    ELSE ((current_setting('app.access_mode'::text, true) = 'admin'::text) OR (EXISTS ( SELECT 1
       FROM public.support_tickets t
      WHERE ((t.id = support_ticket_messages.ticket_id) AND (((current_setting('app.access_mode'::text, true) = 'vendor'::text) AND (t.vendor_id = (NULLIF(current_setting('app.vendor_id'::text, true), ''::text))::uuid)) OR ((current_setting('app.access_mode'::text, true) = 'customer'::text) AND (t.customer_user_id = (NULLIF(current_setting('app.user_id'::text, true), ''::text))::uuid)))))))
END);


--
-- Name: support_tickets; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.support_tickets ENABLE ROW LEVEL SECURITY;

--
-- Name: support_tickets support_tickets_access_policy; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY support_tickets_access_policy ON public.support_tickets TO boilerplate_app USING (
CASE
    WHEN (CURRENT_USER = 'boilerplate_owner'::name) THEN true
    ELSE ((current_setting('app.access_mode'::text, true) = 'admin'::text) OR ((current_setting('app.access_mode'::text, true) = 'vendor'::text) AND (vendor_id = (NULLIF(current_setting('app.vendor_id'::text, true), ''::text))::uuid)) OR ((current_setting('app.access_mode'::text, true) = 'customer'::text) AND (customer_user_id = (NULLIF(current_setting('app.user_id'::text, true), ''::text))::uuid)))
END) WITH CHECK (
CASE
    WHEN (CURRENT_USER = 'boilerplate_owner'::name) THEN true
    ELSE ((current_setting('app.access_mode'::text, true) = 'admin'::text) OR ((current_setting('app.access_mode'::text, true) = 'vendor'::text) AND (vendor_id = (NULLIF(current_setting('app.vendor_id'::text, true), ''::text))::uuid)) OR ((current_setting('app.access_mode'::text, true) = 'customer'::text) AND (customer_user_id = (NULLIF(current_setting('app.user_id'::text, true), ''::text))::uuid)))
END);


--
-- Name: tax_exports; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.tax_exports ENABLE ROW LEVEL SECURITY;

--
-- Name: tax_exports tax_exports_access_policy; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY tax_exports_access_policy ON public.tax_exports TO boilerplate_owner, boilerplate_app USING (
CASE
    WHEN (CURRENT_USER = 'boilerplate_owner'::name) THEN true
    ELSE (current_setting('app.access_mode'::text, true) = 'admin'::text)
END) WITH CHECK (
CASE
    WHEN (CURRENT_USER = 'boilerplate_owner'::name) THEN true
    ELSE (current_setting('app.access_mode'::text, true) = 'admin'::text)
END);


--
-- Name: tax_validation_issues; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.tax_validation_issues ENABLE ROW LEVEL SECURITY;

--
-- Name: tax_validation_issues tax_validation_issues_access_policy; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY tax_validation_issues_access_policy ON public.tax_validation_issues TO boilerplate_owner, boilerplate_app USING (
CASE
    WHEN (CURRENT_USER = 'boilerplate_owner'::name) THEN true
    ELSE (current_setting('app.access_mode'::text, true) = 'admin'::text)
END) WITH CHECK (
CASE
    WHEN (CURRENT_USER = 'boilerplate_owner'::name) THEN true
    ELSE (current_setting('app.access_mode'::text, true) = 'admin'::text)
END);


--
-- Name: user_addresses; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.user_addresses ENABLE ROW LEVEL SECURITY;

--
-- Name: user_addresses user_addresses_access_policy; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY user_addresses_access_policy ON public.user_addresses TO boilerplate_owner, boilerplate_app USING (
CASE
    WHEN (CURRENT_USER = 'boilerplate_owner'::name) THEN true
    ELSE ((current_setting('app.access_mode'::text, true) = 'admin'::text) OR ((current_setting('app.access_mode'::text, true) = 'customer'::text) AND (user_id = (NULLIF(current_setting('app.user_id'::text, true), ''::text))::uuid)))
END) WITH CHECK (
CASE
    WHEN (CURRENT_USER = 'boilerplate_owner'::name) THEN true
    ELSE ((current_setting('app.access_mode'::text, true) = 'admin'::text) OR ((current_setting('app.access_mode'::text, true) = 'customer'::text) AND (user_id = (NULLIF(current_setting('app.user_id'::text, true), ''::text))::uuid)))
END);


--
-- Name: user_bank_accounts; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.user_bank_accounts ENABLE ROW LEVEL SECURITY;

--
-- Name: user_bank_accounts user_bank_accounts_access_policy; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY user_bank_accounts_access_policy ON public.user_bank_accounts TO boilerplate_app USING (
CASE
    WHEN (CURRENT_USER = 'boilerplate_owner'::name) THEN true
    ELSE ((current_setting('app.access_mode'::text, true) = 'admin'::text) OR ((current_setting('app.access_mode'::text, true) = 'customer'::text) AND (user_id = (NULLIF(current_setting('app.user_id'::text, true), ''::text))::uuid)))
END) WITH CHECK (
CASE
    WHEN (CURRENT_USER = 'boilerplate_owner'::name) THEN true
    ELSE ((current_setting('app.access_mode'::text, true) = 'admin'::text) OR ((current_setting('app.access_mode'::text, true) = 'customer'::text) AND (user_id = (NULLIF(current_setting('app.user_id'::text, true), ''::text))::uuid)))
END);


--
-- Name: user_notifications; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.user_notifications ENABLE ROW LEVEL SECURITY;

--
-- Name: user_notifications user_notifications_access_policy; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY user_notifications_access_policy ON public.user_notifications TO boilerplate_owner, boilerplate_app USING (
CASE
    WHEN (CURRENT_USER = 'boilerplate_owner'::name) THEN true
    ELSE ((current_setting('app.access_mode'::text, true) = 'admin'::text) OR (current_setting('app.access_mode'::text, true) = 'vendor'::text) OR ((current_setting('app.access_mode'::text, true) = 'customer'::text) AND (user_id = (NULLIF(current_setting('app.user_id'::text, true), ''::text))::uuid)))
END) WITH CHECK (
CASE
    WHEN (CURRENT_USER = 'boilerplate_owner'::name) THEN true
    ELSE ((current_setting('app.access_mode'::text, true) = 'admin'::text) OR (current_setting('app.access_mode'::text, true) = 'vendor'::text) OR ((current_setting('app.access_mode'::text, true) = 'customer'::text) AND (user_id = (NULLIF(current_setting('app.user_id'::text, true), ''::text))::uuid)))
END);


--
-- Name: user_oauth_accounts; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.user_oauth_accounts ENABLE ROW LEVEL SECURITY;

--
-- Name: user_oauth_accounts user_oauth_accounts_access_policy; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY user_oauth_accounts_access_policy ON public.user_oauth_accounts TO boilerplate_app USING ((current_setting('app.access_mode'::text, true) = 'admin'::text)) WITH CHECK ((current_setting('app.access_mode'::text, true) = 'admin'::text));


--
-- Name: user_payment_cards; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.user_payment_cards ENABLE ROW LEVEL SECURITY;

--
-- Name: user_payment_cards user_payment_cards_access_policy; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY user_payment_cards_access_policy ON public.user_payment_cards TO boilerplate_app USING (
CASE
    WHEN (CURRENT_USER = 'boilerplate_owner'::name) THEN true
    ELSE ((current_setting('app.access_mode'::text, true) = 'admin'::text) OR ((current_setting('app.access_mode'::text, true) = 'customer'::text) AND (user_id = (NULLIF(current_setting('app.user_id'::text, true), ''::text))::uuid)))
END) WITH CHECK (
CASE
    WHEN (CURRENT_USER = 'boilerplate_owner'::name) THEN true
    ELSE ((current_setting('app.access_mode'::text, true) = 'admin'::text) OR ((current_setting('app.access_mode'::text, true) = 'customer'::text) AND (user_id = (NULLIF(current_setting('app.user_id'::text, true), ''::text))::uuid)))
END);


--
-- Name: users; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.users ENABLE ROW LEVEL SECURITY;

--
-- Name: users users_access_policy; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY users_access_policy ON public.users TO boilerplate_app USING (((current_setting('app.access_mode'::text, true) = 'admin'::text) OR ((current_setting('app.access_mode'::text, true) = 'vendor'::text) AND (vendor_id = (NULLIF(current_setting('app.vendor_id'::text, true), ''::text))::uuid)))) WITH CHECK (((current_setting('app.access_mode'::text, true) = 'admin'::text) OR ((current_setting('app.access_mode'::text, true) = 'vendor'::text) AND (vendor_id = (NULLIF(current_setting('app.vendor_id'::text, true), ''::text))::uuid))));


--
-- Name: vendor_ai_purchases; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.vendor_ai_purchases ENABLE ROW LEVEL SECURITY;

--
-- Name: vendor_ai_purchases vendor_ai_purchases_access_policy; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY vendor_ai_purchases_access_policy ON public.vendor_ai_purchases TO boilerplate_owner, boilerplate_app USING (
CASE
    WHEN (CURRENT_USER = 'boilerplate_owner'::name) THEN true
    ELSE ((current_setting('app.access_mode'::text, true) = 'admin'::text) OR ((current_setting('app.access_mode'::text, true) = 'vendor'::text) AND (vendor_id = (NULLIF(current_setting('app.vendor_id'::text, true), ''::text))::uuid)))
END) WITH CHECK (
CASE
    WHEN (CURRENT_USER = 'boilerplate_owner'::name) THEN true
    ELSE ((current_setting('app.access_mode'::text, true) = 'admin'::text) OR ((current_setting('app.access_mode'::text, true) = 'vendor'::text) AND (vendor_id = (NULLIF(current_setting('app.vendor_id'::text, true), ''::text))::uuid)))
END);


--
-- Name: vendor_ai_quotas; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.vendor_ai_quotas ENABLE ROW LEVEL SECURITY;

--
-- Name: vendor_ai_quotas vendor_ai_quotas_access_policy; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY vendor_ai_quotas_access_policy ON public.vendor_ai_quotas TO boilerplate_owner, boilerplate_app USING (
CASE
    WHEN (CURRENT_USER = 'boilerplate_owner'::name) THEN true
    ELSE ((current_setting('app.access_mode'::text, true) = 'admin'::text) OR ((current_setting('app.access_mode'::text, true) = 'vendor'::text) AND (vendor_id = (NULLIF(current_setting('app.vendor_id'::text, true), ''::text))::uuid)))
END) WITH CHECK (
CASE
    WHEN (CURRENT_USER = 'boilerplate_owner'::name) THEN true
    ELSE ((current_setting('app.access_mode'::text, true) = 'admin'::text) OR ((current_setting('app.access_mode'::text, true) = 'vendor'::text) AND (vendor_id = (NULLIF(current_setting('app.vendor_id'::text, true), ''::text))::uuid)))
END);


--
-- Name: vendor_application_documents vendor_app_docs_access_policy; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY vendor_app_docs_access_policy ON public.vendor_application_documents TO boilerplate_app USING (((current_setting('app.access_mode'::text, true) = 'admin'::text) OR ((current_setting('app.access_mode'::text, true) = 'customer'::text) AND (EXISTS ( SELECT 1
   FROM public.vendor_applications va
  WHERE ((va.id = vendor_application_documents.application_id) AND (va.applicant_user_id = (NULLIF(current_setting('app.user_id'::text, true), ''::text))::uuid))))))) WITH CHECK (((current_setting('app.access_mode'::text, true) = 'admin'::text) OR ((current_setting('app.access_mode'::text, true) = 'customer'::text) AND (EXISTS ( SELECT 1
   FROM public.vendor_applications va
  WHERE ((va.id = vendor_application_documents.application_id) AND (va.applicant_user_id = (NULLIF(current_setting('app.user_id'::text, true), ''::text))::uuid)))))));


--
-- Name: vendor_application_events vendor_app_events_access_policy; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY vendor_app_events_access_policy ON public.vendor_application_events TO boilerplate_app USING (((current_setting('app.access_mode'::text, true) = 'admin'::text) OR ((current_setting('app.access_mode'::text, true) = 'customer'::text) AND (EXISTS ( SELECT 1
   FROM public.vendor_applications va
  WHERE ((va.id = vendor_application_events.application_id) AND (va.applicant_user_id = (NULLIF(current_setting('app.user_id'::text, true), ''::text))::uuid))))))) WITH CHECK (((current_setting('app.access_mode'::text, true) = 'admin'::text) OR ((current_setting('app.access_mode'::text, true) = 'customer'::text) AND (actor_id = (NULLIF(current_setting('app.user_id'::text, true), ''::text))::uuid))));


--
-- Name: vendor_application_products vendor_app_prods_access_policy; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY vendor_app_prods_access_policy ON public.vendor_application_products TO boilerplate_app USING (((current_setting('app.access_mode'::text, true) = 'admin'::text) OR ((current_setting('app.access_mode'::text, true) = 'customer'::text) AND (EXISTS ( SELECT 1
   FROM public.vendor_applications va
  WHERE ((va.id = vendor_application_products.application_id) AND (va.applicant_user_id = (NULLIF(current_setting('app.user_id'::text, true), ''::text))::uuid))))))) WITH CHECK (((current_setting('app.access_mode'::text, true) = 'admin'::text) OR ((current_setting('app.access_mode'::text, true) = 'customer'::text) AND (EXISTS ( SELECT 1
   FROM public.vendor_applications va
  WHERE ((va.id = vendor_application_products.application_id) AND (va.applicant_user_id = (NULLIF(current_setting('app.user_id'::text, true), ''::text))::uuid)))))));


--
-- Name: vendor_application_documents; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.vendor_application_documents ENABLE ROW LEVEL SECURITY;

--
-- Name: vendor_application_events; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.vendor_application_events ENABLE ROW LEVEL SECURITY;

--
-- Name: vendor_application_products; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.vendor_application_products ENABLE ROW LEVEL SECURITY;

--
-- Name: vendor_applications; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.vendor_applications ENABLE ROW LEVEL SECURITY;

--
-- Name: vendor_applications vendor_applications_access_policy; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY vendor_applications_access_policy ON public.vendor_applications TO boilerplate_app USING (((current_setting('app.access_mode'::text, true) = 'admin'::text) OR ((current_setting('app.access_mode'::text, true) = 'customer'::text) AND (applicant_user_id = (NULLIF(current_setting('app.user_id'::text, true), ''::text))::uuid)))) WITH CHECK (((current_setting('app.access_mode'::text, true) = 'admin'::text) OR ((current_setting('app.access_mode'::text, true) = 'customer'::text) AND (applicant_user_id = (NULLIF(current_setting('app.user_id'::text, true), ''::text))::uuid))));


--
-- Name: vendor_certifications; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.vendor_certifications ENABLE ROW LEVEL SECURITY;

--
-- Name: vendor_certifications vendor_certifications_access_policy; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY vendor_certifications_access_policy ON public.vendor_certifications TO boilerplate_app USING (
CASE
    WHEN (CURRENT_USER = 'boilerplate_owner'::name) THEN true
    ELSE ((current_setting('app.access_mode'::text, true) = 'admin'::text) OR ((current_setting('app.access_mode'::text, true) = 'vendor'::text) AND (vendor_id = (NULLIF(current_setting('app.vendor_id'::text, true), ''::text))::uuid)) OR ((current_setting('app.access_mode'::text, true) = 'public'::text) AND (status = 'VERIFIED'::text) AND is_current AND (deleted_at IS NULL) AND (expires_at > now())))
END) WITH CHECK (
CASE
    WHEN (CURRENT_USER = 'boilerplate_owner'::name) THEN true
    ELSE ((current_setting('app.access_mode'::text, true) = 'admin'::text) OR ((current_setting('app.access_mode'::text, true) = 'vendor'::text) AND (vendor_id = (NULLIF(current_setting('app.vendor_id'::text, true), ''::text))::uuid)))
END);


--
-- Name: vendor_collection_products; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.vendor_collection_products ENABLE ROW LEVEL SECURITY;

--
-- Name: vendor_collection_products vendor_collection_products_access_policy; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY vendor_collection_products_access_policy ON public.vendor_collection_products TO boilerplate_app USING (((current_setting('app.access_mode'::text, true) = 'admin'::text) OR (EXISTS ( SELECT 1
   FROM public.vendor_collections c
  WHERE (c.id = vendor_collection_products.collection_id))))) WITH CHECK (((current_setting('app.access_mode'::text, true) = 'admin'::text) OR (EXISTS ( SELECT 1
   FROM public.vendor_collections c
  WHERE ((c.id = vendor_collection_products.collection_id) AND (current_setting('app.access_mode'::text, true) = 'vendor'::text) AND (c.vendor_id = (NULLIF(current_setting('app.vendor_id'::text, true), ''::text))::uuid))))));


--
-- Name: vendor_collections; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.vendor_collections ENABLE ROW LEVEL SECURITY;

--
-- Name: vendor_collections vendor_collections_access_policy; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY vendor_collections_access_policy ON public.vendor_collections TO boilerplate_app USING (((current_setting('app.access_mode'::text, true) = 'admin'::text) OR ((current_setting('app.access_mode'::text, true) = 'vendor'::text) AND (vendor_id = (NULLIF(current_setting('app.vendor_id'::text, true), ''::text))::uuid)) OR ((current_setting('app.access_mode'::text, true) = 'public'::text) AND (is_active = true) AND (deleted_at IS NULL) AND (EXISTS ( SELECT 1
   FROM public.vendors v
  WHERE ((v.id = vendor_collections.vendor_id) AND (v.is_active = true) AND (v.deleted_at IS NULL) AND (v.operational_status = 'READY_FOR_SALE'::text))))))) WITH CHECK (((current_setting('app.access_mode'::text, true) = 'admin'::text) OR ((current_setting('app.access_mode'::text, true) = 'vendor'::text) AND (vendor_id = (NULLIF(current_setting('app.vendor_id'::text, true), ''::text))::uuid))));


--
-- Name: vendor_ledger_entries; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.vendor_ledger_entries ENABLE ROW LEVEL SECURITY;

--
-- Name: vendor_ledger_entries vendor_ledger_entries_access_policy; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY vendor_ledger_entries_access_policy ON public.vendor_ledger_entries TO boilerplate_owner, boilerplate_app USING (
CASE
    WHEN (CURRENT_USER = 'boilerplate_owner'::name) THEN true
    ELSE ((current_setting('app.access_mode'::text, true) = 'admin'::text) OR ((current_setting('app.access_mode'::text, true) = 'vendor'::text) AND (vendor_id = (NULLIF(current_setting('app.vendor_id'::text, true), ''::text))::uuid)))
END) WITH CHECK (
CASE
    WHEN (CURRENT_USER = 'boilerplate_owner'::name) THEN true
    ELSE (current_setting('app.access_mode'::text, true) = 'admin'::text)
END);


--
-- Name: vendor_memberships; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.vendor_memberships ENABLE ROW LEVEL SECURITY;

--
-- Name: vendor_memberships vendor_memberships_access_policy; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY vendor_memberships_access_policy ON public.vendor_memberships TO boilerplate_app USING (((current_setting('app.access_mode'::text, true) = 'admin'::text) OR ((current_setting('app.access_mode'::text, true) = 'vendor'::text) AND (vendor_id = (NULLIF(current_setting('app.vendor_id'::text, true), ''::text))::uuid)) OR ((current_setting('app.access_mode'::text, true) = 'customer'::text) AND (user_id = (NULLIF(current_setting('app.user_id'::text, true), ''::text))::uuid)))) WITH CHECK (((current_setting('app.access_mode'::text, true) = 'admin'::text) OR ((current_setting('app.access_mode'::text, true) = 'vendor'::text) AND (vendor_id = (NULLIF(current_setting('app.vendor_id'::text, true), ''::text))::uuid))));


--
-- Name: vendor_payout_accounts; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.vendor_payout_accounts ENABLE ROW LEVEL SECURITY;

--
-- Name: vendor_payout_accounts vendor_payout_accounts_access_policy; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY vendor_payout_accounts_access_policy ON public.vendor_payout_accounts TO boilerplate_owner, boilerplate_app USING (
CASE
    WHEN (CURRENT_USER = 'boilerplate_owner'::name) THEN true
    ELSE ((current_setting('app.access_mode'::text, true) = 'admin'::text) OR ((current_setting('app.access_mode'::text, true) = 'vendor'::text) AND (vendor_id = (NULLIF(current_setting('app.vendor_id'::text, true), ''::text))::uuid)))
END) WITH CHECK (
CASE
    WHEN (CURRENT_USER = 'boilerplate_owner'::name) THEN true
    ELSE ((current_setting('app.access_mode'::text, true) = 'admin'::text) OR ((current_setting('app.access_mode'::text, true) = 'vendor'::text) AND (vendor_id = (NULLIF(current_setting('app.vendor_id'::text, true), ''::text))::uuid)))
END);


--
-- Name: vendor_suspensions; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.vendor_suspensions ENABLE ROW LEVEL SECURITY;

--
-- Name: vendor_suspensions vendor_suspensions_access_policy; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY vendor_suspensions_access_policy ON public.vendor_suspensions TO boilerplate_app USING (
CASE
    WHEN (CURRENT_USER = 'boilerplate_owner'::name) THEN true
    ELSE (current_setting('app.access_mode'::text, true) = 'admin'::text)
END) WITH CHECK (
CASE
    WHEN (CURRENT_USER = 'boilerplate_owner'::name) THEN true
    ELSE (current_setting('app.access_mode'::text, true) = 'admin'::text)
END);


--
-- Name: vendor_vouchers; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.vendor_vouchers ENABLE ROW LEVEL SECURITY;

--
-- Name: vendor_vouchers vendor_vouchers_access_policy; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY vendor_vouchers_access_policy ON public.vendor_vouchers TO boilerplate_app USING (((current_setting('app.access_mode'::text, true) = 'admin'::text) OR ((current_setting('app.access_mode'::text, true) = 'vendor'::text) AND (vendor_id = (NULLIF(current_setting('app.vendor_id'::text, true), ''::text))::uuid)) OR ((current_setting('app.access_mode'::text, true) = 'public'::text) AND (is_active = true) AND (deleted_at IS NULL) AND (starts_at <= now()) AND (expires_at > now()) AND (EXISTS ( SELECT 1
   FROM public.vendors v
  WHERE ((v.id = vendor_vouchers.vendor_id) AND (v.is_active = true) AND (v.deleted_at IS NULL) AND (v.operational_status = 'READY_FOR_SALE'::text))))))) WITH CHECK (((current_setting('app.access_mode'::text, true) = 'admin'::text) OR ((current_setting('app.access_mode'::text, true) = 'vendor'::text) AND (vendor_id = (NULLIF(current_setting('app.vendor_id'::text, true), ''::text))::uuid))));


--
-- Name: vendors; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.vendors ENABLE ROW LEVEL SECURITY;

--
-- Name: vendors vendors_access_policy; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY vendors_access_policy ON public.vendors TO boilerplate_owner, boilerplate_app USING (
CASE
    WHEN (CURRENT_USER = 'boilerplate_owner'::name) THEN true
    ELSE ((current_setting('app.access_mode'::text, true) = 'admin'::text) OR ((current_setting('app.access_mode'::text, true) = 'vendor'::text) AND (id = (NULLIF(current_setting('app.vendor_id'::text, true), ''::text))::uuid)) OR ((current_setting('app.access_mode'::text, true) = ANY (ARRAY['public'::text, 'customer'::text])) AND (is_active = true) AND (deleted_at IS NULL)))
END) WITH CHECK (
CASE
    WHEN (CURRENT_USER = 'boilerplate_owner'::name) THEN true
    ELSE ((current_setting('app.access_mode'::text, true) = 'admin'::text) OR ((current_setting('app.access_mode'::text, true) = 'vendor'::text) AND (id = (NULLIF(current_setting('app.vendor_id'::text, true), ''::text))::uuid)))
END);


--
-- Name: wards; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.wards ENABLE ROW LEVEL SECURITY;

--
-- Name: wards wards_access_policy; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY wards_access_policy ON public.wards TO boilerplate_app USING (((current_setting('app.access_mode'::text, true) = 'admin'::text) OR ((current_setting('app.access_mode'::text, true) = 'public'::text) AND (is_active = true) AND (EXISTS ( SELECT 1
   FROM public.provinces p
  WHERE ((p.id = wards.province_id) AND (p.is_active = true))))))) WITH CHECK ((current_setting('app.access_mode'::text, true) = 'admin'::text));


--
-- Name: webhook_events; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.webhook_events ENABLE ROW LEVEL SECURITY;

--
-- Name: webhook_events webhook_events_access_policy; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY webhook_events_access_policy ON public.webhook_events TO boilerplate_owner, boilerplate_app USING (
CASE
    WHEN (CURRENT_USER = 'boilerplate_owner'::name) THEN true
    ELSE (current_setting('app.access_mode'::text, true) = 'admin'::text)
END) WITH CHECK (
CASE
    WHEN (CURRENT_USER = 'boilerplate_owner'::name) THEN true
    ELSE (current_setting('app.access_mode'::text, true) = 'admin'::text)
END);


--
-- Name: SCHEMA public; Type: ACL; Schema: -; Owner: -
--

GRANT USAGE ON SCHEMA public TO boilerplate_app;
GRANT USAGE ON SCHEMA public TO boilerplate_readonly;


--
-- Name: FUNCTION banner_is_public(banner_id uuid); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.banner_is_public(banner_id uuid) FROM PUBLIC;
GRANT ALL ON FUNCTION public.banner_is_public(banner_id uuid) TO boilerplate_app;


--
-- Name: FUNCTION browsing_session_is_active(session_id uuid); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.browsing_session_is_active(session_id uuid) FROM PUBLIC;
GRANT ALL ON FUNCTION public.browsing_session_is_active(session_id uuid) TO boilerplate_app;


--
-- Name: FUNCTION catalog_category_is_public(category_id uuid); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.catalog_category_is_public(category_id uuid) FROM PUBLIC;
GRANT ALL ON FUNCTION public.catalog_category_is_public(category_id uuid) TO boilerplate_app;


--
-- Name: FUNCTION catalog_product_is_public(product_id uuid); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.catalog_product_is_public(product_id uuid) FROM PUBLIC;
GRANT ALL ON FUNCTION public.catalog_product_is_public(product_id uuid) TO boilerplate_app;


--
-- Name: FUNCTION flash_sale_product_is_public(entry_id uuid); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.flash_sale_product_is_public(entry_id uuid) FROM PUBLIC;
GRANT ALL ON FUNCTION public.flash_sale_product_is_public(entry_id uuid) TO boilerplate_app;


--
-- Name: FUNCTION media_assets_vendor_guard(); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.media_assets_vendor_guard() FROM PUBLIC;


--
-- Name: FUNCTION product_certifications_vendor_guard(); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.product_certifications_vendor_guard() FROM PUBLIC;


--
-- Name: FUNCTION product_reviews_vendor_reply_guard(); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.product_reviews_vendor_reply_guard() FROM PUBLIC;


--
-- Name: FUNCTION product_reviews_vendor_write_guard(); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.product_reviews_vendor_write_guard() FROM PUBLIC;


--
-- Name: FUNCTION products_vendor_status_guard(); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.products_vendor_status_guard() FROM PUBLIC;


--
-- Name: FUNCTION purge_browsing_data(batch_size integer); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.purge_browsing_data(batch_size integer) FROM PUBLIC;
GRANT ALL ON FUNCTION public.purge_browsing_data(batch_size integer) TO boilerplate_app;


--
-- Name: FUNCTION story_is_public(story_id uuid); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.story_is_public(story_id uuid) FROM PUBLIC;
GRANT ALL ON FUNCTION public.story_is_public(story_id uuid) TO boilerplate_app;


--
-- Name: FUNCTION support_tickets_escalation_guard(); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.support_tickets_escalation_guard() FROM PUBLIC;


--
-- Name: FUNCTION vendor_certifications_vendor_guard(); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.vendor_certifications_vendor_guard() FROM PUBLIC;


--
-- Name: FUNCTION vendor_certifications_vendor_insert_guard(); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.vendor_certifications_vendor_insert_guard() FROM PUBLIC;


--
-- Name: TABLE audit_logs; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE public.audit_logs TO boilerplate_app;
GRANT SELECT ON TABLE public.audit_logs TO boilerplate_readonly;


--
-- Name: TABLE banks; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT,INSERT,UPDATE ON TABLE public.banks TO boilerplate_app;
GRANT SELECT ON TABLE public.banks TO boilerplate_readonly;


--
-- Name: TABLE banners; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT,INSERT,UPDATE ON TABLE public.banners TO boilerplate_app;
GRANT SELECT ON TABLE public.banners TO boilerplate_readonly;


--
-- Name: TABLE browsing_sessions; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT,INSERT,UPDATE ON TABLE public.browsing_sessions TO boilerplate_app;
GRANT SELECT ON TABLE public.browsing_sessions TO boilerplate_readonly;


--
-- Name: TABLE carrier_call_logs; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE public.carrier_call_logs TO boilerplate_app;
GRANT SELECT ON TABLE public.carrier_call_logs TO boilerplate_readonly;


--
-- Name: TABLE carrier_reconciliations; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE public.carrier_reconciliations TO boilerplate_app;
GRANT SELECT ON TABLE public.carrier_reconciliations TO boilerplate_readonly;


--
-- Name: TABLE cart_items; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE public.cart_items TO boilerplate_app;
GRANT SELECT ON TABLE public.cart_items TO boilerplate_readonly;


--
-- Name: TABLE cart_vendor_vouchers; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE public.cart_vendor_vouchers TO boilerplate_app;
GRANT SELECT ON TABLE public.cart_vendor_vouchers TO boilerplate_readonly;


--
-- Name: TABLE carts; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE public.carts TO boilerplate_app;
GRANT SELECT ON TABLE public.carts TO boilerplate_readonly;


--
-- Name: TABLE categories; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT,INSERT,UPDATE ON TABLE public.categories TO boilerplate_app;
GRANT SELECT ON TABLE public.categories TO boilerplate_readonly;


--
-- Name: TABLE chat_conversations; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE public.chat_conversations TO boilerplate_app;
GRANT SELECT ON TABLE public.chat_conversations TO boilerplate_readonly;


--
-- Name: TABLE chat_messages; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE public.chat_messages TO boilerplate_app;
GRANT SELECT ON TABLE public.chat_messages TO boilerplate_readonly;


--
-- Name: TABLE dispute_evidence; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE public.dispute_evidence TO boilerplate_app;
GRANT SELECT ON TABLE public.dispute_evidence TO boilerplate_readonly;


--
-- Name: TABLE disputes; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE public.disputes TO boilerplate_app;
GRANT SELECT ON TABLE public.disputes TO boilerplate_readonly;


--
-- Name: TABLE financial_ledger_entries; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE public.financial_ledger_entries TO boilerplate_app;
GRANT SELECT ON TABLE public.financial_ledger_entries TO boilerplate_readonly;


--
-- Name: SEQUENCE financial_ledger_entries_sequence_no_seq; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT,USAGE ON SEQUENCE public.financial_ledger_entries_sequence_no_seq TO boilerplate_app;


--
-- Name: TABLE flash_sale_products; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT,INSERT,UPDATE ON TABLE public.flash_sale_products TO boilerplate_app;
GRANT SELECT ON TABLE public.flash_sale_products TO boilerplate_readonly;


--
-- Name: TABLE flash_sales; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT,INSERT,UPDATE ON TABLE public.flash_sales TO boilerplate_app;
GRANT SELECT ON TABLE public.flash_sales TO boilerplate_readonly;


--
-- Name: TABLE home_section_products; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE public.home_section_products TO boilerplate_app;
GRANT SELECT ON TABLE public.home_section_products TO boilerplate_readonly;


--
-- Name: TABLE home_sections; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE public.home_sections TO boilerplate_app;
GRANT SELECT ON TABLE public.home_sections TO boilerplate_readonly;


--
-- Name: TABLE media_assets; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT,INSERT,UPDATE ON TABLE public.media_assets TO boilerplate_app;
GRANT SELECT ON TABLE public.media_assets TO boilerplate_readonly;


--
-- Name: TABLE order_items; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE public.order_items TO boilerplate_app;
GRANT SELECT ON TABLE public.order_items TO boilerplate_readonly;


--
-- Name: TABLE order_state_history; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE public.order_state_history TO boilerplate_app;
GRANT SELECT ON TABLE public.order_state_history TO boilerplate_readonly;


--
-- Name: TABLE orders; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE public.orders TO boilerplate_app;
GRANT SELECT ON TABLE public.orders TO boilerplate_readonly;


--
-- Name: TABLE outbox_events; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE public.outbox_events TO boilerplate_app;
GRANT SELECT ON TABLE public.outbox_events TO boilerplate_readonly;


--
-- Name: TABLE payments; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE public.payments TO boilerplate_app;
GRANT SELECT ON TABLE public.payments TO boilerplate_readonly;


--
-- Name: TABLE payout_batches; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE public.payout_batches TO boilerplate_app;
GRANT SELECT ON TABLE public.payout_batches TO boilerplate_readonly;


--
-- Name: TABLE payout_item_sub_orders; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE public.payout_item_sub_orders TO boilerplate_app;
GRANT SELECT ON TABLE public.payout_item_sub_orders TO boilerplate_readonly;


--
-- Name: TABLE payout_items; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE public.payout_items TO boilerplate_app;
GRANT SELECT ON TABLE public.payout_items TO boilerplate_readonly;


--
-- Name: TABLE platform_promotion_budgets; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE public.platform_promotion_budgets TO boilerplate_app;
GRANT SELECT ON TABLE public.platform_promotion_budgets TO boilerplate_readonly;


--
-- Name: TABLE platform_vouchers; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE public.platform_vouchers TO boilerplate_app;
GRANT SELECT ON TABLE public.platform_vouchers TO boilerplate_readonly;


--
-- Name: TABLE product_certifications; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT,INSERT,UPDATE ON TABLE public.product_certifications TO boilerplate_app;
GRANT SELECT ON TABLE public.product_certifications TO boilerplate_readonly;


--
-- Name: TABLE product_images; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT,INSERT,UPDATE ON TABLE public.product_images TO boilerplate_app;
GRANT SELECT ON TABLE public.product_images TO boilerplate_readonly;


--
-- Name: TABLE product_interactions; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT,INSERT ON TABLE public.product_interactions TO boilerplate_app;
GRANT SELECT ON TABLE public.product_interactions TO boilerplate_readonly;


--
-- Name: TABLE product_variants; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT,INSERT,UPDATE ON TABLE public.product_variants TO boilerplate_app;
GRANT SELECT ON TABLE public.product_variants TO boilerplate_readonly;


--
-- Name: TABLE products; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT,INSERT,UPDATE ON TABLE public.products TO boilerplate_app;
GRANT SELECT ON TABLE public.products TO boilerplate_readonly;


--
-- Name: TABLE products_reviews; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE public.products_reviews TO boilerplate_app;
GRANT SELECT ON TABLE public.products_reviews TO boilerplate_readonly;


--
-- Name: TABLE provinces; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT,INSERT,UPDATE ON TABLE public.provinces TO boilerplate_app;
GRANT SELECT ON TABLE public.provinces TO boilerplate_readonly;


--
-- Name: TABLE refunds; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE public.refunds TO boilerplate_app;
GRANT SELECT ON TABLE public.refunds TO boilerplate_readonly;


--
-- Name: TABLE regions; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT,INSERT,UPDATE ON TABLE public.regions TO boilerplate_app;
GRANT SELECT ON TABLE public.regions TO boilerplate_readonly;


--
-- Name: TABLE rto_assessments; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE public.rto_assessments TO boilerplate_app;
GRANT SELECT ON TABLE public.rto_assessments TO boilerplate_readonly;


--
-- Name: TABLE sessions; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE public.sessions TO boilerplate_app;
GRANT SELECT ON TABLE public.sessions TO boilerplate_readonly;


--
-- Name: TABLE shipments; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE public.shipments TO boilerplate_app;
GRANT SELECT ON TABLE public.shipments TO boilerplate_readonly;


--
-- Name: TABLE shipping_adjustments; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE public.shipping_adjustments TO boilerplate_app;
GRANT SELECT ON TABLE public.shipping_adjustments TO boilerplate_readonly;


--
-- Name: TABLE stock_reservations; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE public.stock_reservations TO boilerplate_app;
GRANT SELECT ON TABLE public.stock_reservations TO boilerplate_readonly;


--
-- Name: TABLE stories; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT,INSERT,UPDATE ON TABLE public.stories TO boilerplate_app;
GRANT SELECT ON TABLE public.stories TO boilerplate_readonly;


--
-- Name: TABLE sub_orders; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE public.sub_orders TO boilerplate_app;
GRANT SELECT ON TABLE public.sub_orders TO boilerplate_readonly;


--
-- Name: TABLE support_ticket_messages; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE public.support_ticket_messages TO boilerplate_app;
GRANT SELECT ON TABLE public.support_ticket_messages TO boilerplate_readonly;


--
-- Name: TABLE support_tickets; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE public.support_tickets TO boilerplate_app;
GRANT SELECT ON TABLE public.support_tickets TO boilerplate_readonly;


--
-- Name: TABLE tax_exports; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE public.tax_exports TO boilerplate_app;
GRANT SELECT ON TABLE public.tax_exports TO boilerplate_readonly;


--
-- Name: TABLE tax_validation_issues; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE public.tax_validation_issues TO boilerplate_app;
GRANT SELECT ON TABLE public.tax_validation_issues TO boilerplate_readonly;


--
-- Name: TABLE user_addresses; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE public.user_addresses TO boilerplate_app;
GRANT SELECT ON TABLE public.user_addresses TO boilerplate_readonly;


--
-- Name: TABLE user_bank_accounts; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE public.user_bank_accounts TO boilerplate_app;
GRANT SELECT ON TABLE public.user_bank_accounts TO boilerplate_readonly;


--
-- Name: TABLE user_notifications; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE public.user_notifications TO boilerplate_app;
GRANT SELECT ON TABLE public.user_notifications TO boilerplate_readonly;


--
-- Name: TABLE user_oauth_accounts; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE public.user_oauth_accounts TO boilerplate_app;
GRANT SELECT ON TABLE public.user_oauth_accounts TO boilerplate_readonly;


--
-- Name: TABLE user_payment_cards; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE public.user_payment_cards TO boilerplate_app;
GRANT SELECT ON TABLE public.user_payment_cards TO boilerplate_readonly;


--
-- Name: TABLE users; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE public.users TO boilerplate_app;
GRANT SELECT ON TABLE public.users TO boilerplate_readonly;


--
-- Name: TABLE vendor_ai_purchases; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE public.vendor_ai_purchases TO boilerplate_app;
GRANT SELECT ON TABLE public.vendor_ai_purchases TO boilerplate_readonly;


--
-- Name: TABLE vendor_ai_quotas; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE public.vendor_ai_quotas TO boilerplate_app;
GRANT SELECT ON TABLE public.vendor_ai_quotas TO boilerplate_readonly;


--
-- Name: TABLE vendor_application_documents; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE public.vendor_application_documents TO boilerplate_app;
GRANT SELECT ON TABLE public.vendor_application_documents TO boilerplate_readonly;


--
-- Name: TABLE vendor_application_events; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE public.vendor_application_events TO boilerplate_app;
GRANT SELECT ON TABLE public.vendor_application_events TO boilerplate_readonly;


--
-- Name: SEQUENCE vendor_application_events_id_seq; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT,USAGE ON SEQUENCE public.vendor_application_events_id_seq TO boilerplate_app;


--
-- Name: TABLE vendor_application_products; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE public.vendor_application_products TO boilerplate_app;
GRANT SELECT ON TABLE public.vendor_application_products TO boilerplate_readonly;


--
-- Name: TABLE vendor_applications; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE public.vendor_applications TO boilerplate_app;
GRANT SELECT ON TABLE public.vendor_applications TO boilerplate_readonly;


--
-- Name: TABLE vendor_certifications; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE public.vendor_certifications TO boilerplate_app;
GRANT SELECT ON TABLE public.vendor_certifications TO boilerplate_readonly;


--
-- Name: TABLE vendor_collection_products; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE public.vendor_collection_products TO boilerplate_app;
GRANT SELECT ON TABLE public.vendor_collection_products TO boilerplate_readonly;


--
-- Name: TABLE vendor_collections; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE public.vendor_collections TO boilerplate_app;
GRANT SELECT ON TABLE public.vendor_collections TO boilerplate_readonly;


--
-- Name: TABLE vendor_ledger_entries; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE public.vendor_ledger_entries TO boilerplate_app;
GRANT SELECT ON TABLE public.vendor_ledger_entries TO boilerplate_readonly;


--
-- Name: SEQUENCE vendor_ledger_entries_sequence_no_seq; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT,USAGE ON SEQUENCE public.vendor_ledger_entries_sequence_no_seq TO boilerplate_app;


--
-- Name: TABLE vendor_memberships; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE public.vendor_memberships TO boilerplate_app;
GRANT SELECT ON TABLE public.vendor_memberships TO boilerplate_readonly;


--
-- Name: TABLE vendor_payout_accounts; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE public.vendor_payout_accounts TO boilerplate_app;
GRANT SELECT ON TABLE public.vendor_payout_accounts TO boilerplate_readonly;


--
-- Name: TABLE vendor_suspensions; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE public.vendor_suspensions TO boilerplate_app;
GRANT SELECT ON TABLE public.vendor_suspensions TO boilerplate_readonly;


--
-- Name: TABLE vendor_vouchers; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE public.vendor_vouchers TO boilerplate_app;
GRANT SELECT ON TABLE public.vendor_vouchers TO boilerplate_readonly;


--
-- Name: TABLE vendors; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT,INSERT,UPDATE ON TABLE public.vendors TO boilerplate_app;
GRANT SELECT ON TABLE public.vendors TO boilerplate_readonly;


--
-- Name: TABLE wards; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT,INSERT,UPDATE ON TABLE public.wards TO boilerplate_app;
GRANT SELECT ON TABLE public.wards TO boilerplate_readonly;


--
-- Name: TABLE webhook_events; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE public.webhook_events TO boilerplate_app;
GRANT SELECT ON TABLE public.webhook_events TO boilerplate_readonly;


--
-- Name: DEFAULT PRIVILEGES FOR TABLES; Type: DEFAULT ACL; Schema: public; Owner: -
--

ALTER DEFAULT PRIVILEGES FOR ROLE boilerplate_owner IN SCHEMA public GRANT SELECT,INSERT,DELETE,UPDATE ON TABLES TO boilerplate_app;
ALTER DEFAULT PRIVILEGES FOR ROLE boilerplate_owner IN SCHEMA public GRANT SELECT ON TABLES TO boilerplate_readonly;


--
-- PostgreSQL database dump complete
--

\unrestrict xgFhcwfcwiDNS3imUEQ2pJrvR3TniGJlMnIfJsLY66lC4Uk98wxw94Pq8tUhrqU

