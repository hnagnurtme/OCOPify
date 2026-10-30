CREATE TABLE IF NOT EXISTS "user_notifications" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
	"category" text DEFAULT 'ORDER' NOT NULL,
	"title" text NOT NULL,
	"content" text NOT NULL,
	"action_type" text DEFAULT 'VIEW_ORDER' NOT NULL,
	"action_link" text NOT NULL,
	"reference_id" text,
	"is_read" boolean DEFAULT false NOT NULL,
	"read_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "ck_user_notifications_category" CHECK ("category" IN ('ORDER', 'PROMOTION', 'SYSTEM')),
	CONSTRAINT "ck_user_notifications_action_type" CHECK ("action_type" IN ('VIEW_ORDER', 'USE_VOUCHER', 'EXPLORE_VENDOR')),
	CONSTRAINT "ck_user_notifications_title" CHECK (length(btrim("title")) > 0),
	CONSTRAINT "ck_user_notifications_content" CHECK (length(btrim("content")) > 0),
	CONSTRAINT "ck_user_notifications_action_link" CHECK (length(btrim("action_link")) > 0)
);--> statement-breakpoint

CREATE INDEX IF NOT EXISTS "idx_user_notifications_user_created" ON "user_notifications" ("user_id", "created_at");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_user_notifications_user_unread" ON "user_notifications" ("user_id", "is_read") WHERE "is_read" = false;--> statement-breakpoint

ALTER TABLE public.user_notifications ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE public.user_notifications FORCE ROW LEVEL SECURITY;--> statement-breakpoint

DROP POLICY IF EXISTS user_notifications_access_policy ON public.user_notifications;--> statement-breakpoint
CREATE POLICY user_notifications_access_policy
ON public.user_notifications
FOR ALL
TO boilerplate_app, boilerplate_owner
USING (
  CASE WHEN current_user = 'boilerplate_owner' THEN true ELSE
    current_setting('app.access_mode', true) = 'admin'
    OR current_setting('app.access_mode', true) = 'vendor'
    OR (
      current_setting('app.access_mode', true) = 'customer'
      AND user_id = NULLIF(current_setting('app.user_id', true), '')::uuid
    )
  END
)
WITH CHECK (
  CASE WHEN current_user = 'boilerplate_owner' THEN true ELSE
    current_setting('app.access_mode', true) = 'admin'
    OR current_setting('app.access_mode', true) = 'vendor'
    OR (
      current_setting('app.access_mode', true) = 'customer'
      AND user_id = NULLIF(current_setting('app.user_id', true), '')::uuid
    )
  END
);--> statement-breakpoint

GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.user_notifications TO boilerplate_app;--> statement-breakpoint
GRANT SELECT ON TABLE public.user_notifications TO boilerplate_readonly;
