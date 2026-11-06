-- DR-0053 (plan/11 step 1). The bank account a shop is paid into becomes a
-- versioned table instead of four columns on `vendor_applications`.
--
--   - One row per version of the account: PENDING_OTP (a change waiting for the
--     emailed code), ACTIVE, SUPERSEDED, CANCELLED, EXPIRED. The CHECKs tie
--     each status to its timestamp.
--   - Partial unique indexes: at most one ACTIVE and one PENDING_OTP row per
--     shop.
--   - RLS: `admin` reads and writes everything; `vendor` reads and writes rows
--     of its own shop. DELETE is denied outside admin mode through
--     deny_non_admin_delete() (0040), the same pattern as 0044.
--   - Backfill: one ACTIVE row for each shop from its latest ACCEPTED
--     application, with the same selection `FinancePayoutsRepository.
--     findBeneficiaries` used, so the next payout batch pays the same people.
--     Rows whose bank is not in the catalogue or whose account number is not
--     6-19 digits after stripping whitespace cannot satisfy the constraints and
--     are left out; they keep reading as "no account" until the owner nominates
--     one through the new flow.
--
-- Down (by hand): DROP TABLE vendor_payout_accounts;

CREATE TABLE IF NOT EXISTS "vendor_payout_accounts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"vendor_id" uuid NOT NULL REFERENCES "vendors"("id") ON DELETE RESTRICT,
	"bank_code" text NOT NULL REFERENCES "banks"("code") ON DELETE RESTRICT,
	"bank_name" text NOT NULL,
	"account_number" text NOT NULL,
	"account_holder" text NOT NULL,
	"status" text NOT NULL,
	"source_application_id" uuid REFERENCES "vendor_applications"("id") ON DELETE RESTRICT,
	"requested_by_user_id" uuid REFERENCES "users"("id") ON DELETE RESTRICT,
	"expires_at" timestamp with time zone,
	"otp_send_count" integer DEFAULT 0 NOT NULL,
	"activated_at" timestamp with time zone,
	"superseded_at" timestamp with time zone,
	"cancelled_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "ck_vendor_payout_accounts_status" CHECK ("status" IN ('PENDING_OTP', 'ACTIVE', 'SUPERSEDED', 'CANCELLED', 'EXPIRED')),
	CONSTRAINT "ck_vendor_payout_accounts_account_number" CHECK ("account_number" ~ '^[0-9]{6,19}$'),
	CONSTRAINT "ck_vendor_payout_accounts_holder" CHECK (length(btrim("account_holder")) BETWEEN 2 AND 100),
	CONSTRAINT "ck_vendor_payout_accounts_send_count" CHECK ("otp_send_count" >= 0),
	CONSTRAINT "ck_vendor_payout_accounts_pending_expiry" CHECK ("status" <> 'PENDING_OTP' OR "expires_at" IS NOT NULL),
	CONSTRAINT "ck_vendor_payout_accounts_lifecycle" CHECK (
		("status" NOT IN ('ACTIVE', 'SUPERSEDED') OR "activated_at" IS NOT NULL)
		AND (("status" = 'SUPERSEDED') = ("superseded_at" IS NOT NULL))
		AND (("status" = 'CANCELLED') = ("cancelled_at" IS NOT NULL))
	)
);--> statement-breakpoint

CREATE UNIQUE INDEX IF NOT EXISTS "uq_vendor_payout_accounts_active" ON "vendor_payout_accounts" ("vendor_id") WHERE "status" = 'ACTIVE';--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "uq_vendor_payout_accounts_pending" ON "vendor_payout_accounts" ("vendor_id") WHERE "status" = 'PENDING_OTP';--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_vendor_payout_accounts_vendor_created" ON "vendor_payout_accounts" ("vendor_id", "created_at");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_vendor_payout_accounts_bank" ON "vendor_payout_accounts" ("bank_code");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_vendor_payout_accounts_source_application" ON "vendor_payout_accounts" ("source_application_id") WHERE "source_application_id" IS NOT NULL;--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_vendor_payout_accounts_requested_by" ON "vendor_payout_accounts" ("requested_by_user_id") WHERE "requested_by_user_id" IS NOT NULL;--> statement-breakpoint

CREATE TRIGGER trg_vendor_payout_accounts_updated_at
BEFORE UPDATE ON public.vendor_payout_accounts
FOR EACH ROW
EXECUTE FUNCTION public.set_homepage_updated_at();--> statement-breakpoint

CREATE TRIGGER trg_vendor_payout_accounts_deny_non_admin_delete
BEFORE DELETE ON public.vendor_payout_accounts
FOR EACH ROW
EXECUTE FUNCTION public.deny_non_admin_delete();--> statement-breakpoint

ALTER TABLE public.vendor_payout_accounts ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE public.vendor_payout_accounts FORCE ROW LEVEL SECURITY;--> statement-breakpoint
DROP POLICY IF EXISTS vendor_payout_accounts_access_policy ON public.vendor_payout_accounts;--> statement-breakpoint
CREATE POLICY vendor_payout_accounts_access_policy
ON public.vendor_payout_accounts
FOR ALL
TO boilerplate_app, boilerplate_owner
USING (
  CASE WHEN current_user = 'boilerplate_owner' THEN true ELSE
    current_setting('app.access_mode', true) = 'admin'
    OR (
      current_setting('app.access_mode', true) = 'vendor'
      AND vendor_id = NULLIF(current_setting('app.vendor_id', true), '')::uuid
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
);--> statement-breakpoint

INSERT INTO "vendor_payout_accounts" (
	"vendor_id", "bank_code", "bank_name", "account_number", "account_holder",
	"status", "source_application_id", "activated_at"
)
SELECT DISTINCT ON (va."approved_vendor_id")
	va."approved_vendor_id",
	va."bank_code",
	coalesce(va."bank_name", b."name"),
	regexp_replace(va."bank_account_number", '\s', '', 'g'),
	btrim(va."bank_account_holder"),
	'ACTIVE',
	va."id",
	coalesce(va."reviewed_at", va."updated_at", now())
FROM "vendor_applications" va
JOIN "banks" b ON b."code" = va."bank_code"
WHERE va."status" = 'ACCEPTED'
	AND va."approved_vendor_id" IS NOT NULL
	AND va."bank_account_number" IS NOT NULL
	AND regexp_replace(va."bank_account_number", '\s', '', 'g') ~ '^[0-9]{6,19}$'
	AND length(btrim(coalesce(va."bank_account_holder", ''))) BETWEEN 2 AND 100
ORDER BY va."approved_vendor_id", va."reviewed_at" DESC NULLS LAST, va."updated_at" DESC
ON CONFLICT DO NOTHING;--> statement-breakpoint

DO $$
DECLARE
	skipped integer;
BEGIN
	SELECT count(DISTINCT va."approved_vendor_id") INTO skipped
	FROM "vendor_applications" va
	WHERE va."status" = 'ACCEPTED'
		AND va."approved_vendor_id" IS NOT NULL
		AND NOT EXISTS (
			SELECT 1 FROM "vendor_payout_accounts" pa WHERE pa."vendor_id" = va."approved_vendor_id"
		);
	IF skipped > 0 THEN
		RAISE NOTICE '0046: % approved shop(s) have no payout account after backfill (bank not in catalogue or account number not 6-19 digits); the owner must nominate one.', skipped;
	END IF;
END $$;
