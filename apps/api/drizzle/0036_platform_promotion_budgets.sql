-- Q35 (plan/09 §7.1): the promotion budget is one platform-wide figure per
-- month, not a budget per voucher (the Figma shows a single total card, and no
-- voucher modal has a budget field; DR-0042). Reaching the ceiling only warns;
-- it never stops a voucher.
--
-- `month` is the first day of the month the budget covers, in the platform's
-- calendar. Storing a real `date` rather than text lets the dashboard join it
-- against `date_trunc('month', ...)`; the CHECK keeps every row on a month
-- boundary so two rows cannot describe the same month. Admin-only: no other
-- mode has a reason to read the ceiling.
--
-- Down (by hand): DROP TABLE public.platform_promotion_budgets;

CREATE TABLE IF NOT EXISTS "platform_promotion_budgets" (
	"month" date PRIMARY KEY NOT NULL,
	"amount_minor" bigint NOT NULL,
	"updated_by_user_id" uuid NOT NULL REFERENCES "users"("id") ON DELETE RESTRICT,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "ck_platform_promotion_budgets_month_start" CHECK ("month" = date_trunc('month', "month")::date),
	CONSTRAINT "ck_platform_promotion_budgets_amount_non_negative" CHECK ("amount_minor" >= 0)
);--> statement-breakpoint

CREATE INDEX IF NOT EXISTS "idx_platform_promotion_budgets_updated_by" ON "platform_promotion_budgets" ("updated_by_user_id");--> statement-breakpoint

ALTER TABLE public.platform_promotion_budgets ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE public.platform_promotion_budgets FORCE ROW LEVEL SECURITY;--> statement-breakpoint

DROP POLICY IF EXISTS platform_promotion_budgets_access_policy ON public.platform_promotion_budgets;--> statement-breakpoint
CREATE POLICY platform_promotion_budgets_access_policy
ON public.platform_promotion_budgets
FOR ALL
TO boilerplate_app
USING (
  CASE WHEN current_user = 'boilerplate_owner' THEN true ELSE
    current_setting('app.access_mode', true) = 'admin'
  END
)
WITH CHECK (
  CASE WHEN current_user = 'boilerplate_owner' THEN true ELSE
    current_setting('app.access_mode', true) = 'admin'
  END
);--> statement-breakpoint

GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.platform_promotion_budgets TO boilerplate_app;--> statement-breakpoint
GRANT SELECT ON TABLE public.platform_promotion_budgets TO boilerplate_readonly;
