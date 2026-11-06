-- `chat_messages.reactions` is declared in schema/chat.ts and read by every
-- message query, but 0030 shipped without it, so GET .../messages fails with
-- `column "reactions" does not exist`. Additive and idempotent: one jsonb array
-- of reaction objects (ChatMessageReaction) per message, empty by default.
ALTER TABLE "chat_messages"
  ADD COLUMN IF NOT EXISTS "reactions" jsonb DEFAULT '[]'::jsonb NOT NULL;
