ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "gender" text;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "date_of_birth" text;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "avatar_url" text;--> statement-breakpoint
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'ck_users_gender') THEN
    ALTER TABLE "users" ADD CONSTRAINT "ck_users_gender" CHECK ("gender" IS NULL OR "gender" IN ('MALE', 'FEMALE', 'OTHER'));
  END IF;
END $$;--> statement-breakpoint

ALTER TABLE "user_addresses" ADD COLUMN IF NOT EXISTS "address_type" text DEFAULT 'HOME' NOT NULL;--> statement-breakpoint
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'ck_user_addresses_address_type') THEN
    ALTER TABLE "user_addresses" ADD CONSTRAINT "ck_user_addresses_address_type" CHECK ("address_type" IN ('HOME', 'OFFICE'));
  END IF;
END $$;--> statement-breakpoint

CREATE TABLE IF NOT EXISTS "user_bank_accounts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
	"bank_code" text NOT NULL,
	"bank_name" text NOT NULL,
	"account_number_masked" text NOT NULL,
	"last4" text NOT NULL,
	"account_holder_name" text NOT NULL,
	"branch_name" text,
	"is_default" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone,
	CONSTRAINT "ck_user_bank_accounts_bank_code" CHECK (length(btrim("bank_code")) > 0),
	CONSTRAINT "ck_user_bank_accounts_bank_name" CHECK (length(btrim("bank_name")) > 0),
	CONSTRAINT "ck_user_bank_accounts_account_holder_name" CHECK (length(btrim("account_holder_name")) > 0)
);--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_user_bank_accounts_user_id" ON "user_bank_accounts" ("user_id");--> statement-breakpoint

CREATE TABLE IF NOT EXISTS "user_payment_cards" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
	"card_brand" text NOT NULL,
	"card_number_masked" text NOT NULL,
	"last4" text NOT NULL,
	"expiry_date" text NOT NULL,
	"cardholder_name" text NOT NULL,
	"billing_address" text,
	"is_default" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone,
	CONSTRAINT "ck_user_payment_cards_card_brand" CHECK (length(btrim("card_brand")) > 0),
	CONSTRAINT "ck_user_payment_cards_last4" CHECK (length(btrim("last4")) = 4),
	CONSTRAINT "ck_user_payment_cards_cardholder_name" CHECK (length(btrim("cardholder_name")) > 0)
);--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_user_payment_cards_user_id" ON "user_payment_cards" ("user_id");--> statement-breakpoint

GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE "user_bank_accounts" TO boilerplate_app;--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE "user_payment_cards" TO boilerplate_app;--> statement-breakpoint

ALTER TABLE public.user_bank_accounts ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE public.user_bank_accounts FORCE ROW LEVEL SECURITY;--> statement-breakpoint

CREATE POLICY user_bank_accounts_access_policy
ON public.user_bank_accounts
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
);--> statement-breakpoint

ALTER TABLE public.user_payment_cards ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE public.user_payment_cards FORCE ROW LEVEL SECURITY;--> statement-breakpoint

CREATE POLICY user_payment_cards_access_policy
ON public.user_payment_cards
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
