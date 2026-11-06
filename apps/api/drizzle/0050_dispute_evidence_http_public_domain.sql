-- Dispute evidence photos live under the public media domain. In production that
-- is https, but the local stack serves MinIO over http (R2_PUBLIC_DOMAIN=
-- http://localhost:9000/...), and the intake filter dropped those photos
-- without a trace. The column now accepts http(s); the application only lets an
-- http URL through when it starts with the configured R2_PUBLIC_DOMAIN
-- (dispute-intake.ts), so an arbitrary http link is still refused.

ALTER TABLE "dispute_evidence" DROP CONSTRAINT IF EXISTS "ck_dispute_evidence_url";--> statement-breakpoint
ALTER TABLE "dispute_evidence" ADD CONSTRAINT "ck_dispute_evidence_url" CHECK ("external_url" IS NULL OR "external_url" ~ '^https?://');
