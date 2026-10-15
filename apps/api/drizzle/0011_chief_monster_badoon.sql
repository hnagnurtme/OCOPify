CREATE TABLE "products_reviews" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"product_id" uuid NOT NULL,
	"variant_id" uuid,
	"user_id" uuid,
	"reviewer_name" text NOT NULL,
	"reviewer_avatar_url" text,
	"rating" integer NOT NULL,
	"content" text NOT NULL,
	"media" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"is_verified_purchase" boolean DEFAULT true NOT NULL,
	"helpful_count" integer DEFAULT 0 NOT NULL,
	"vendor_reply" text,
	"vendor_reply_at" timestamp with time zone,
	"status" text DEFAULT 'APPROVED' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone,
	CONSTRAINT "ck_product_reviews_rating" CHECK ("products_reviews"."rating" >= 1 AND "products_reviews"."rating" <= 5),
	CONSTRAINT "ck_product_reviews_content" CHECK (length(btrim("products_reviews"."content")) > 0)
);
--> statement-breakpoint
ALTER TABLE "products_reviews" ADD CONSTRAINT "products_reviews_product_id_products_id_fk" FOREIGN KEY ("product_id") REFERENCES "public"."products"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "products_reviews" ADD CONSTRAINT "products_reviews_variant_id_product_variants_id_fk" FOREIGN KEY ("variant_id") REFERENCES "public"."product_variants"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "products_reviews" ADD CONSTRAINT "products_reviews_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "idx_product_reviews_product_id" ON "products_reviews" USING btree ("product_id");--> statement-breakpoint
CREATE INDEX "idx_product_reviews_rating" ON "products_reviews" USING btree ("product_id","rating");--> statement-breakpoint
CREATE INDEX "idx_product_reviews_status_created" ON "products_reviews" USING btree ("product_id","status","created_at");