CREATE TABLE "audit_logs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"actor_id" uuid,
	"vendor_id" uuid,
	"action" text NOT NULL,
	"resource_type" text NOT NULL,
	"resource_id" text,
	"ip_address" text,
	"before_state" jsonb,
	"after_state" jsonb,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "sessions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"family_id" uuid NOT NULL,
	"token_hash" text NOT NULL,
	"parent_id" uuid,
	"used_at" timestamp with time zone,
	"revoked_at" timestamp with time zone,
	"expires_at" timestamp with time zone NOT NULL,
	"user_agent" text,
	"ip_address" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "uq_sessions_token_hash" UNIQUE("token_hash")
);
--> statement-breakpoint
CREATE TABLE "users" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"email" text NOT NULL,
	"password_hash" text NOT NULL,
	"full_name" text NOT NULL,
	"role" text DEFAULT 'CUSTOMER' NOT NULL,
	"vendor_id" uuid,
	"is_active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone,
	CONSTRAINT "uq_users_email" UNIQUE("email"),
	CONSTRAINT "ck_users_role" CHECK ("users"."role" IN ('PLATFORM_ADMIN', 'VENDOR_ADMIN', 'VENDOR_STAFF', 'CUSTOMER')),
	CONSTRAINT "ck_users_vendor_role" CHECK (("users"."role" IN ('VENDOR_ADMIN', 'VENDOR_STAFF')) = ("users"."vendor_id" IS NOT NULL))
);
--> statement-breakpoint
CREATE TABLE "vendors" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" text NOT NULL,
	"slug" text NOT NULL,
	"is_active" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone,
	CONSTRAINT "uq_vendors_slug" UNIQUE("slug")
);
--> statement-breakpoint
ALTER TABLE "audit_logs" ADD CONSTRAINT "audit_logs_actor_id_users_id_fk" FOREIGN KEY ("actor_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "audit_logs" ADD CONSTRAINT "audit_logs_vendor_id_vendors_id_fk" FOREIGN KEY ("vendor_id") REFERENCES "public"."vendors"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sessions" ADD CONSTRAINT "sessions_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sessions" ADD CONSTRAINT "sessions_parent_id_sessions_id_fk" FOREIGN KEY ("parent_id") REFERENCES "public"."sessions"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "users" ADD CONSTRAINT "users_vendor_id_vendors_id_fk" FOREIGN KEY ("vendor_id") REFERENCES "public"."vendors"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "idx_audit_logs_vendor_id" ON "audit_logs" USING btree ("vendor_id");--> statement-breakpoint
CREATE INDEX "idx_audit_logs_actor_id" ON "audit_logs" USING btree ("actor_id");--> statement-breakpoint
CREATE INDEX "idx_audit_logs_created_at" ON "audit_logs" USING btree ("created_at");--> statement-breakpoint
CREATE INDEX "idx_sessions_family_id" ON "sessions" USING btree ("family_id");--> statement-breakpoint
CREATE INDEX "idx_sessions_user_id" ON "sessions" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "idx_users_vendor_id" ON "users" USING btree ("vendor_id");--> statement-breakpoint
CREATE INDEX "idx_vendors_is_active" ON "vendors" USING btree ("is_active");--> statement-breakpoint
CREATE INDEX "idx_vendors_deleted_at" ON "vendors" USING btree ("deleted_at") WHERE deleted_at IS NULL;--> statement-breakpoint
-- ===========================================================================
-- Row Level Security. Hand-written below the generated DDL, which
-- docs/rules/03-database-drizzle.md F1 explicitly allows for policies.
--
-- Exactly ONE policy per table. Two PERMISSIVE policies would be OR'd together
-- by Postgres, so a "vendor" policy and a "public" policy side by side would
-- let a vendor portal session also see every other vendor's published rows —
-- the leak recorded in ADR 0003.
--
-- FORCE is as important as ENABLE: without it the table owner bypasses its own
-- policies, and the role that runs the migrations owns every table here.
-- ===========================================================================

ALTER TABLE "vendors" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "vendors" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY "vendors_access_policy" ON "vendors"
  FOR ALL
  TO boilerplate_app
  USING (
    current_setting('app.access_mode', true) = 'admin'
    OR (
      current_setting('app.access_mode', true) = 'vendor'
      AND "id" = NULLIF(current_setting('app.vendor_id', true), '')::uuid
    )
    OR (
      -- Storefront: an active shop is public, an inactive one does not exist.
      current_setting('app.access_mode', true) = 'public'
      AND "is_active" = true
      AND "deleted_at" IS NULL
    )
  )
  WITH CHECK (
    -- No 'public' branch, deliberately: public access is read-only, absolutely.
    current_setting('app.access_mode', true) = 'admin'
    OR (
      current_setting('app.access_mode', true) = 'vendor'
      AND "id" = NULLIF(current_setting('app.vendor_id', true), '')::uuid
    )
  );--> statement-breakpoint

ALTER TABLE "users" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "users" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY "users_access_policy" ON "users"
  FOR ALL
  TO boilerplate_app
  USING (
    current_setting('app.access_mode', true) = 'admin'
    OR (
      current_setting('app.access_mode', true) = 'vendor'
      AND "vendor_id" = NULLIF(current_setting('app.vendor_id', true), '')::uuid
    )
  )
  WITH CHECK (
    current_setting('app.access_mode', true) = 'admin'
    OR (
      current_setting('app.access_mode', true) = 'vendor'
      AND "vendor_id" = NULLIF(current_setting('app.vendor_id', true), '')::uuid
    )
  );--> statement-breakpoint

-- sessions has no vendor_id and no published state: it is reachable only from
-- the auth flow, which runs in 'admin' mode with an explicit reason. Any other
-- caller sees an empty table, which is the intent.
ALTER TABLE "sessions" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "sessions" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY "sessions_access_policy" ON "sessions"
  FOR ALL
  TO boilerplate_app
  USING (current_setting('app.access_mode', true) = 'admin')
  WITH CHECK (current_setting('app.access_mode', true) = 'admin');--> statement-breakpoint

ALTER TABLE "audit_logs" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "audit_logs" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY "audit_logs_access_policy" ON "audit_logs"
  FOR ALL
  TO boilerplate_app
  USING (
    current_setting('app.access_mode', true) = 'admin'
    OR (
      current_setting('app.access_mode', true) = 'vendor'
      AND "vendor_id" = NULLIF(current_setting('app.vendor_id', true), '')::uuid
    )
  )
  WITH CHECK (
    -- An audit entry is written by the actor's own context, and a vendor may
    -- never write a row attributed to a different vendor.
    current_setting('app.access_mode', true) = 'admin'
    OR (
      current_setting('app.access_mode', true) = 'vendor'
      AND "vendor_id" = NULLIF(current_setting('app.vendor_id', true), '')::uuid
    )
  );
