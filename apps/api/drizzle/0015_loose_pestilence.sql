CREATE TABLE "banks" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"code" text NOT NULL,
	"name" text NOT NULL,
	"short_name" text NOT NULL,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"is_active" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "uq_banks_code" UNIQUE("code"),
	CONSTRAINT "ck_banks_code" CHECK (length(btrim("banks"."code")) > 0),
	CONSTRAINT "ck_banks_name" CHECK (length(btrim("banks"."name")) > 0),
	CONSTRAINT "ck_banks_short_name" CHECK (length(btrim("banks"."short_name")) > 0),
	CONSTRAINT "ck_banks_sort_order" CHECK ("banks"."sort_order" >= 0)
);
--> statement-breakpoint
CREATE TABLE "wards" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"code" text NOT NULL,
	"name" text NOT NULL,
	"province_id" uuid NOT NULL,
	"is_active" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "uq_wards_code" UNIQUE("code"),
	CONSTRAINT "ck_wards_code" CHECK (length(btrim("wards"."code")) > 0),
	CONSTRAINT "ck_wards_name" CHECK (length(btrim("wards"."name")) > 0)
);
--> statement-breakpoint
ALTER TABLE "vendor_applications" ADD COLUMN "bank_code" text;--> statement-breakpoint
ALTER TABLE "wards" ADD CONSTRAINT "wards_province_id_provinces_id_fk" FOREIGN KEY ("province_id") REFERENCES "public"."provinces"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "idx_banks_public_order" ON "banks" USING btree ("sort_order","id") WHERE "banks"."is_active" = true;--> statement-breakpoint
CREATE INDEX "idx_wards_province_id" ON "wards" USING btree ("province_id");--> statement-breakpoint
CREATE INDEX "idx_wards_public_name" ON "wards" USING btree ("province_id","name","id") WHERE "wards"."is_active" = true;--> statement-breakpoint

-- RLS, hand-written below the generated DDL (rule 03-database-drizzle.md F1).
-- Both ENABLE and FORCE: without FORCE the migration role, which owns every
-- table, bypasses its own policy (AGENTS.md §4). Exactly one policy per table,
-- because two PERMISSIVE policies are OR-ed together.
-- Reference data, so `public` reads the active rows and only `admin` writes;
-- `public` has no WITH CHECK at all, which makes the mode read-only.
ALTER TABLE public.wards ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE public.wards FORCE ROW LEVEL SECURITY;
--> statement-breakpoint

CREATE POLICY wards_access_policy
ON public.wards
FOR ALL
TO boilerplate_app
USING (
  current_setting('app.access_mode', true) = 'admin'
  OR (
    current_setting('app.access_mode', true) = 'public'
    AND is_active = true
    AND EXISTS (
      SELECT 1
      FROM public.provinces p
      WHERE p.id = wards.province_id
        AND p.is_active = true
    )
  )
)
WITH CHECK (
  current_setting('app.access_mode', true) = 'admin'
);

--> statement-breakpoint
ALTER TABLE public.banks ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE public.banks FORCE ROW LEVEL SECURITY;
--> statement-breakpoint

CREATE POLICY banks_access_policy
ON public.banks
FOR ALL
TO boilerplate_app
USING (
  current_setting('app.access_mode', true) = 'admin'
  OR (
    current_setting('app.access_mode', true) = 'public'
    AND is_active = true
  )
)
WITH CHECK (
  current_setting('app.access_mode', true) = 'admin'
);

--> statement-breakpoint

-- `updated_at` is maintained by a trigger, not by the writer: an UPDATE that
-- forgets the column would otherwise leave a stale timestamp behind.
CREATE TRIGGER trg_wards_updated_at
BEFORE UPDATE ON public.wards
FOR EACH ROW
EXECUTE FUNCTION public.set_homepage_updated_at();

--> statement-breakpoint
CREATE TRIGGER trg_banks_updated_at
BEFORE UPDATE ON public.banks
FOR EACH ROW
EXECUTE FUNCTION public.set_homepage_updated_at();

--> statement-breakpoint

-- Reference data is deactivated, never hard-deleted by the runtime role: a
-- deleted ward or bank would orphan the applications that point at it.
-- 99-grants.sql carries the same revoke for every run after this migration.
REVOKE DELETE
ON TABLE
  public.wards,
  public.banks
FROM boilerplate_app;
