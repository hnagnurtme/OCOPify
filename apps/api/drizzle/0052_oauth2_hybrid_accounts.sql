-- 0052_oauth2_hybrid_accounts.sql
-- Google OAuth2 Hybrid Authentication:
--   * users.password_hash becomes nullable so OAuth-only users are distinguishable
--     from users who have configured a password (no fake random passwords).
--   * user_oauth_accounts links external OIDC identities by immutable (provider, sub).
--   * Row Level Security is ENABLED + FORCED with a single admin-only policy,
--     matching the sessions table (ADR-0003).

ALTER TABLE "users" ALTER COLUMN "password_hash" DROP NOT NULL;--> statement-breakpoint

CREATE TABLE "user_oauth_accounts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"provider" text NOT NULL,
	"provider_account_id" text NOT NULL,
	"provider_email" text NOT NULL,
	"linked_at" timestamp with time zone DEFAULT now() NOT NULL,
	"last_used_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "uq_user_oauth_accounts_provider_account" UNIQUE("provider", "provider_account_id"),
	CONSTRAINT "uq_user_oauth_accounts_user_provider" UNIQUE("user_id", "provider"),
	CONSTRAINT "ck_user_oauth_accounts_provider" CHECK ("provider" IN ('GOOGLE'))
);--> statement-breakpoint

ALTER TABLE "user_oauth_accounts"
	ADD CONSTRAINT "user_oauth_accounts_user_id_users_id_fk"
	FOREIGN KEY ("user_id") REFERENCES "public"."users"("id")
	ON DELETE cascade ON UPDATE no action;--> statement-breakpoint

CREATE INDEX "idx_user_oauth_accounts_user_id"
	ON "user_oauth_accounts" USING btree ("user_id");--> statement-breakpoint

-- ===========================================================================
-- Row Level Security (hand-written per docs/rules/03-database-drizzle.md F1).
-- Single policy only, ENABLE + FORCE, admin-only (same posture as sessions).
-- ===========================================================================
ALTER TABLE "user_oauth_accounts" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "user_oauth_accounts" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY "user_oauth_accounts_access_policy" ON "user_oauth_accounts"
	FOR ALL
	TO boilerplate_app
	USING (current_setting('app.access_mode', true) = 'admin')
	WITH CHECK (current_setting('app.access_mode', true) = 'admin');
