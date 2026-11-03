CREATE TABLE IF NOT EXISTS "chat_conversations" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"customer_id" uuid NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
	"vendor_id" uuid NOT NULL REFERENCES "vendors"("id") ON DELETE CASCADE,
	"last_product_id" uuid REFERENCES "products"("id") ON DELETE SET NULL,
	"last_message_preview" text DEFAULT '' NOT NULL,
	"last_message_at" timestamp with time zone DEFAULT now() NOT NULL,
	"customer_unread_count" integer DEFAULT 0 NOT NULL,
	"vendor_unread_count" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "uq_chat_conversations_customer_vendor" UNIQUE ("customer_id", "vendor_id"),
	CONSTRAINT "ck_chat_conversations_customer_unread" CHECK ("customer_unread_count" >= 0),
	CONSTRAINT "ck_chat_conversations_vendor_unread" CHECK ("vendor_unread_count" >= 0)
);--> statement-breakpoint

CREATE INDEX IF NOT EXISTS "idx_chat_conversations_customer_last_msg" ON "chat_conversations" ("customer_id", "last_message_at");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_chat_conversations_vendor_last_msg" ON "chat_conversations" ("vendor_id", "last_message_at");--> statement-breakpoint

CREATE TABLE IF NOT EXISTS "chat_messages" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"conversation_id" uuid NOT NULL REFERENCES "chat_conversations"("id") ON DELETE CASCADE,
	"sender_role" text NOT NULL,
	"sender_user_id" uuid NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
	"message_type" text DEFAULT 'TEXT' NOT NULL,
	"content" text,
	"sticker_id" text,
	"media_urls" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"product_payload" jsonb,
	"order_code_ref" text,
	"is_read" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "ck_chat_messages_sender_role" CHECK ("sender_role" IN ('CUSTOMER', 'VENDOR')),
	CONSTRAINT "ck_chat_messages_message_type" CHECK ("message_type" IN ('TEXT', 'IMAGE', 'STICKER', 'PRODUCT_CARD'))
);--> statement-breakpoint

CREATE INDEX IF NOT EXISTS "idx_chat_messages_conversation_created" ON "chat_messages" ("conversation_id", "created_at");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_chat_messages_unread" ON "chat_messages" ("conversation_id", "is_read");--> statement-breakpoint

ALTER TABLE public.chat_conversations ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE public.chat_conversations FORCE ROW LEVEL SECURITY;--> statement-breakpoint

ALTER TABLE public.chat_messages ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE public.chat_messages FORCE ROW LEVEL SECURITY;--> statement-breakpoint

DROP POLICY IF EXISTS chat_conversations_access_policy ON public.chat_conversations;--> statement-breakpoint
CREATE POLICY chat_conversations_access_policy
ON public.chat_conversations
FOR ALL
TO boilerplate_app, boilerplate_owner
USING (
  CASE WHEN current_user = 'boilerplate_owner' THEN true ELSE
    current_setting('app.access_mode', true) = 'admin'
    OR (
      current_setting('app.access_mode', true) = 'vendor'
      AND vendor_id = NULLIF(current_setting('app.vendor_id', true), '')::uuid
    )
    OR (
      current_setting('app.access_mode', true) = 'customer'
      AND customer_id = NULLIF(current_setting('app.user_id', true), '')::uuid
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
    OR (
      current_setting('app.access_mode', true) = 'customer'
      AND customer_id = NULLIF(current_setting('app.user_id', true), '')::uuid
    )
  END
);--> statement-breakpoint

DROP POLICY IF EXISTS chat_messages_access_policy ON public.chat_messages;--> statement-breakpoint
CREATE POLICY chat_messages_access_policy
ON public.chat_messages
FOR ALL
TO boilerplate_app, boilerplate_owner
USING (
  CASE WHEN current_user = 'boilerplate_owner' THEN true ELSE
    current_setting('app.access_mode', true) = 'admin'
    OR EXISTS (
      SELECT 1 FROM public.chat_conversations c
      WHERE c.id = conversation_id
      AND (
        (
          current_setting('app.access_mode', true) = 'vendor'
          AND c.vendor_id = NULLIF(current_setting('app.vendor_id', true), '')::uuid
        )
        OR (
          current_setting('app.access_mode', true) = 'customer'
          AND c.customer_id = NULLIF(current_setting('app.user_id', true), '')::uuid
        )
      )
    )
  END
)
WITH CHECK (
  CASE WHEN current_user = 'boilerplate_owner' THEN true ELSE
    current_setting('app.access_mode', true) = 'admin'
    OR EXISTS (
      SELECT 1 FROM public.chat_conversations c
      WHERE c.id = conversation_id
      AND (
        (
          current_setting('app.access_mode', true) = 'vendor'
          AND c.vendor_id = NULLIF(current_setting('app.vendor_id', true), '')::uuid
        )
        OR (
          current_setting('app.access_mode', true) = 'customer'
          AND c.customer_id = NULLIF(current_setting('app.user_id', true), '')::uuid
        )
      )
    )
  END
);--> statement-breakpoint

GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.chat_conversations TO boilerplate_app;--> statement-breakpoint
GRANT SELECT ON TABLE public.chat_conversations TO boilerplate_readonly;--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.chat_messages TO boilerplate_app;--> statement-breakpoint
GRANT SELECT ON TABLE public.chat_messages TO boilerplate_readonly;
