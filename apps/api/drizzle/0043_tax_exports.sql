-- plan/10 step 3e, Q54, DR-0047. "Kê khai thuế" (Figma 287:11690, 312:17781,
-- 312:18046) and "Kiểm tra dữ liệu báo cáo thuế" (Figma 504:51341).
--
--   tax_exports            one export run for a quarter ('YYYY-Qn'). Q54: only
--                          Excel this wave, so the CHECK admits EXCEL alone;
--                          widen it by migration when the accountant supplies
--                          the XML template (TODO(tax-xml-format)). The file
--                          lives in object storage; this row keeps its key.
--   tax_validation_issues  a data problem found on one vendor for one quarter:
--                          tax id, CCCD, bank account or address. One OPEN issue
--                          per (vendor, quarter, field, code); resolving or
--                          ignoring it stamps the actor, ignoring needs a note.
--                          `detail` is shown to staff: it must describe the
--                          problem, never repeat a CCCD or account number.
--
-- Both are platform-staff data (the finance desk): admin-mode RLS only, even
-- though the issues carry vendor_id — a vendor has no screen for them.
--
-- Down (by hand): DROP TABLE tax_validation_issues, tax_exports;

CREATE TABLE IF NOT EXISTS "tax_exports" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"period_quarter" text NOT NULL,
	"format" text DEFAULT 'EXCEL' NOT NULL,
	"status" text DEFAULT 'PENDING' NOT NULL,
	"vendor_count" integer DEFAULT 0 NOT NULL,
	"storage_key" text,
	"file_name" text,
	"error_message" text,
	"requested_by_user_id" uuid NOT NULL REFERENCES "users"("id") ON DELETE RESTRICT,
	"completed_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "ck_tax_exports_period_quarter" CHECK ("period_quarter" ~ '^[0-9]{4}-Q[1-4]$'),
	CONSTRAINT "ck_tax_exports_format" CHECK ("format" IN ('EXCEL')),
	CONSTRAINT "ck_tax_exports_status" CHECK ("status" IN ('PENDING', 'COMPLETED', 'FAILED')),
	CONSTRAINT "ck_tax_exports_vendor_count" CHECK ("vendor_count" >= 0),
	CONSTRAINT "ck_tax_exports_completed" CHECK (
		("status" = 'PENDING' AND "completed_at" IS NULL)
		OR ("status" = 'COMPLETED' AND "completed_at" IS NOT NULL AND "storage_key" IS NOT NULL)
		OR ("status" = 'FAILED' AND "completed_at" IS NOT NULL AND length(btrim(coalesce("error_message", ''))) > 0)
	)
);--> statement-breakpoint

CREATE INDEX IF NOT EXISTS "idx_tax_exports_period" ON "tax_exports" ("period_quarter", "created_at");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_tax_exports_requested_by" ON "tax_exports" ("requested_by_user_id");--> statement-breakpoint

CREATE TABLE IF NOT EXISTS "tax_validation_issues" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"period_quarter" text NOT NULL,
	"vendor_id" uuid NOT NULL REFERENCES "vendors"("id") ON DELETE RESTRICT,
	"field" text NOT NULL,
	"issue_code" text NOT NULL,
	"severity" text DEFAULT 'ERROR' NOT NULL,
	"status" text DEFAULT 'OPEN' NOT NULL,
	"detail" text,
	"resolution_note" text,
	"resolved_at" timestamp with time zone,
	"resolved_by_user_id" uuid REFERENCES "users"("id") ON DELETE RESTRICT,
	"detected_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "ck_tax_validation_issues_period_quarter" CHECK ("period_quarter" ~ '^[0-9]{4}-Q[1-4]$'),
	CONSTRAINT "ck_tax_validation_issues_field" CHECK ("field" IN ('TAX_ID', 'CCCD', 'BANK_ACCOUNT', 'ADDRESS')),
	CONSTRAINT "ck_tax_validation_issues_code" CHECK ("issue_code" ~ '^[A-Z][A-Z0-9_]*$'),
	CONSTRAINT "ck_tax_validation_issues_severity" CHECK ("severity" IN ('ERROR', 'WARNING')),
	CONSTRAINT "ck_tax_validation_issues_status" CHECK ("status" IN ('OPEN', 'RESOLVED', 'IGNORED')),
	CONSTRAINT "ck_tax_validation_issues_resolution" CHECK (
		("resolved_at" IS NULL) = ("resolved_by_user_id" IS NULL)
		AND (("status" = 'OPEN') = ("resolved_at" IS NULL))
	),
	CONSTRAINT "ck_tax_validation_issues_ignore_note" CHECK (
		"status" <> 'IGNORED' OR length(btrim(coalesce("resolution_note", ''))) > 0
	)
);--> statement-breakpoint

CREATE UNIQUE INDEX IF NOT EXISTS "uq_tax_validation_issues_open" ON "tax_validation_issues" ("vendor_id", "period_quarter", "field", "issue_code") WHERE "status" = 'OPEN';--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_tax_validation_issues_period_status" ON "tax_validation_issues" ("period_quarter", "status");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_tax_validation_issues_vendor" ON "tax_validation_issues" ("vendor_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_tax_validation_issues_resolved_by" ON "tax_validation_issues" ("resolved_by_user_id") WHERE "resolved_by_user_id" IS NOT NULL;--> statement-breakpoint

CREATE TRIGGER trg_tax_validation_issues_updated_at
BEFORE UPDATE ON public.tax_validation_issues
FOR EACH ROW
EXECUTE FUNCTION public.set_homepage_updated_at();--> statement-breakpoint

ALTER TABLE public.tax_exports ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE public.tax_exports FORCE ROW LEVEL SECURITY;--> statement-breakpoint
DROP POLICY IF EXISTS tax_exports_access_policy ON public.tax_exports;--> statement-breakpoint
CREATE POLICY tax_exports_access_policy
ON public.tax_exports
FOR ALL
TO boilerplate_app, boilerplate_owner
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

ALTER TABLE public.tax_validation_issues ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE public.tax_validation_issues FORCE ROW LEVEL SECURITY;--> statement-breakpoint
DROP POLICY IF EXISTS tax_validation_issues_access_policy ON public.tax_validation_issues;--> statement-breakpoint
CREATE POLICY tax_validation_issues_access_policy
ON public.tax_validation_issues
FOR ALL
TO boilerplate_app, boilerplate_owner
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

GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.tax_exports, public.tax_validation_issues TO boilerplate_app;--> statement-breakpoint
GRANT SELECT ON TABLE public.tax_exports, public.tax_validation_issues TO boilerplate_readonly;
