-- DR-0043 (plan/10 §1): platform staff split into desks. Every staff account
-- keeps role = 'PLATFORM_ADMIN', so RLS mode `admin` and every check that picks
-- an access mode from the role stay as they are. The desk narrows what CASL
-- grants:
--
--   NULL        full platform admin, keeps `manage all`
--   COMPLIANCE  Ban Kiểm duyệt   (Figma 222:11156)
--   FINANCE     Kế toán Sàn      (Figma 282:9561)
--   DISPUTE     Cán bộ Phân xử   (Figma 314:19043)
--
-- text + CHECK rather than an enum, as for `role` (docs/rules/03 B6). A desk on
-- a non-platform account would mean nothing, so the second CHECK refuses it.
-- Existing rows are untouched: every current admin stays a full admin.

ALTER TABLE "users" ADD COLUMN "platform_desk" text;--> statement-breakpoint
ALTER TABLE "users" ADD CONSTRAINT "ck_users_platform_desk" CHECK ("users"."platform_desk" IS NULL OR "users"."platform_desk" IN ('COMPLIANCE', 'FINANCE', 'DISPUTE'));--> statement-breakpoint
ALTER TABLE "users" ADD CONSTRAINT "ck_users_platform_desk_role" CHECK ("users"."platform_desk" IS NULL OR "users"."role" = 'PLATFORM_ADMIN');
