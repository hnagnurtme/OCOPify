CREATE TABLE "vendor_application_documents" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"application_id" uuid NOT NULL,
	"document_type" text NOT NULL,
	"storage_key" text NOT NULL,
	"file_name" text NOT NULL,
	"mime_type" text NOT NULL,
	"file_size_bytes" bigint NOT NULL,
	"uploaded_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "ck_vendor_app_doc_type" CHECK ("vendor_application_documents"."document_type" IN ('BUSINESS_LICENSE', 'TAX_CERTIFICATE', 'CCCD_FRONT', 'CCCD_BACK', 'OCOP_CERTIFICATE', 'STORE_LOGO', 'STORE_COVER', 'OTHER'))
);
--> statement-breakpoint
CREATE TABLE "vendor_application_events" (
	"id" bigserial PRIMARY KEY NOT NULL,
	"application_id" uuid NOT NULL,
	"actor_id" uuid NOT NULL,
	"event_type" text NOT NULL,
	"payload" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "vendor_application_products" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"application_id" uuid NOT NULL,
	"product_name" text NOT NULL,
	"star_rating" integer NOT NULL,
	"certificate_number" text NOT NULL,
	"issuing_authority" text NOT NULL,
	"issued_date" timestamp with time zone NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"document_file_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "ck_vendor_app_products_star" CHECK ("vendor_application_products"."star_rating" >= 3 AND "vendor_application_products"."star_rating" <= 5)
);
--> statement-breakpoint
CREATE TABLE "vendor_applications" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"applicant_user_id" uuid NOT NULL,
	"status" text DEFAULT 'DRAFT' NOT NULL,
	"entity_type" text NOT NULL,
	"legal_name" text NOT NULL,
	"brand_name" text,
	"tax_id" text NOT NULL,
	"hotline" text NOT NULL,
	"legal_rep_name" text NOT NULL,
	"legal_rep_cccd" text NOT NULL,
	"address_province" text NOT NULL,
	"address_district" text NOT NULL,
	"address_ward" text NOT NULL,
	"address_detail" text NOT NULL,
	"pickup_address_detail" text,
	"bank_name" text,
	"bank_account_number" text,
	"bank_account_holder" text,
	"submitted_at" timestamp with time zone,
	"review_due_at" timestamp with time zone,
	"reviewed_by_user_id" uuid,
	"reviewed_at" timestamp with time zone,
	"rejection_reason" text,
	"need_info_message" text,
	"requested_changes" jsonb,
	"approved_vendor_id" uuid,
	"previous_application_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "ck_vendor_applications_status" CHECK ("vendor_applications"."status" IN ('DRAFT', 'SUBMITTED', 'NEED_INFO', 'RESUBMITTED', 'ACCEPTED', 'REJECTED', 'WITHDRAWN')),
	CONSTRAINT "ck_vendor_applications_entity_type" CHECK ("vendor_applications"."entity_type" IN ('COOPERATIVE', 'SME', 'COOPERATIVE_GROUP', 'HOUSEHOLD_BUSINESS'))
);
--> statement-breakpoint
CREATE TABLE "vendor_memberships" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"vendor_id" uuid NOT NULL,
	"role" text DEFAULT 'OWNER' NOT NULL,
	"status" text DEFAULT 'ACTIVE' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "ck_vendor_memberships_role" CHECK ("vendor_memberships"."role" IN ('OWNER', 'ADMIN', 'STAFF')),
	CONSTRAINT "ck_vendor_memberships_status" CHECK ("vendor_memberships"."status" IN ('ACTIVE', 'SUSPENDED', 'REVOKED'))
);
--> statement-breakpoint
ALTER TABLE "vendors" ADD COLUMN "display_name" text;--> statement-breakpoint
ALTER TABLE "vendors" ADD COLUMN "entity_type" text;--> statement-breakpoint
ALTER TABLE "vendors" ADD COLUMN "tax_id" text;--> statement-breakpoint
ALTER TABLE "vendors" ADD COLUMN "hotline" text;--> statement-breakpoint
ALTER TABLE "vendors" ADD COLUMN "legal_representative_name" text;--> statement-breakpoint
ALTER TABLE "vendors" ADD COLUMN "address_province" text;--> statement-breakpoint
ALTER TABLE "vendors" ADD COLUMN "address_district" text;--> statement-breakpoint
ALTER TABLE "vendors" ADD COLUMN "address_ward" text;--> statement-breakpoint
ALTER TABLE "vendors" ADD COLUMN "address_detail" text;--> statement-breakpoint
ALTER TABLE "vendors" ADD COLUMN "operational_status" text DEFAULT 'ONBOARDING' NOT NULL;--> statement-breakpoint
ALTER TABLE "vendor_application_documents" ADD CONSTRAINT "vendor_application_documents_application_id_vendor_applications_id_fk" FOREIGN KEY ("application_id") REFERENCES "public"."vendor_applications"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "vendor_application_events" ADD CONSTRAINT "vendor_application_events_application_id_vendor_applications_id_fk" FOREIGN KEY ("application_id") REFERENCES "public"."vendor_applications"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "vendor_application_events" ADD CONSTRAINT "vendor_application_events_actor_id_users_id_fk" FOREIGN KEY ("actor_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "vendor_application_products" ADD CONSTRAINT "vendor_application_products_application_id_vendor_applications_id_fk" FOREIGN KEY ("application_id") REFERENCES "public"."vendor_applications"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "vendor_application_products" ADD CONSTRAINT "vendor_application_products_document_file_id_vendor_application_documents_id_fk" FOREIGN KEY ("document_file_id") REFERENCES "public"."vendor_application_documents"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "vendor_applications" ADD CONSTRAINT "vendor_applications_applicant_user_id_users_id_fk" FOREIGN KEY ("applicant_user_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "vendor_applications" ADD CONSTRAINT "vendor_applications_reviewed_by_user_id_users_id_fk" FOREIGN KEY ("reviewed_by_user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "vendor_applications" ADD CONSTRAINT "vendor_applications_approved_vendor_id_vendors_id_fk" FOREIGN KEY ("approved_vendor_id") REFERENCES "public"."vendors"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "vendor_memberships" ADD CONSTRAINT "vendor_memberships_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "vendor_memberships" ADD CONSTRAINT "vendor_memberships_vendor_id_vendors_id_fk" FOREIGN KEY ("vendor_id") REFERENCES "public"."vendors"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "idx_vendor_app_documents_app_id" ON "vendor_application_documents" USING btree ("application_id");--> statement-breakpoint
CREATE INDEX "idx_vendor_app_events_app_id" ON "vendor_application_events" USING btree ("application_id");--> statement-breakpoint
CREATE INDEX "idx_vendor_app_products_app_id" ON "vendor_application_products" USING btree ("application_id");--> statement-breakpoint
CREATE INDEX "idx_vendor_applications_applicant" ON "vendor_applications" USING btree ("applicant_user_id");--> statement-breakpoint
CREATE INDEX "idx_vendor_applications_status" ON "vendor_applications" USING btree ("status");--> statement-breakpoint
CREATE INDEX "idx_vendor_applications_review_due" ON "vendor_applications" USING btree ("review_due_at");--> statement-breakpoint
CREATE INDEX "idx_vendor_applications_tax_id" ON "vendor_applications" USING btree ("tax_id");--> statement-breakpoint
CREATE UNIQUE INDEX "uq_vendor_memberships_user_vendor" ON "vendor_memberships" USING btree ("user_id","vendor_id");--> statement-breakpoint
CREATE INDEX "idx_vendor_memberships_vendor_id" ON "vendor_memberships" USING btree ("vendor_id");--> statement-breakpoint
CREATE INDEX "idx_vendor_memberships_user_id" ON "vendor_memberships" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "idx_vendors_tax_id" ON "vendors" USING btree ("tax_id");--> statement-breakpoint
ALTER TABLE "vendors" ADD CONSTRAINT "ck_vendors_operational_status" CHECK ("vendors"."operational_status" IN ('ONBOARDING', 'READY_FOR_SALE', 'OFFLINE'));

--> statement-breakpoint
-- ===========================================================================
-- ROW LEVEL SECURITY FOR VENDOR ONBOARDING
-- ===========================================================================

ALTER TABLE "vendor_memberships" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "vendor_memberships" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY "vendor_memberships_access_policy" ON "vendor_memberships"
  FOR ALL
  TO boilerplate_app
  USING (
    current_setting('app.access_mode', true) = 'admin'
    OR (
      current_setting('app.access_mode', true) = 'vendor'
      AND "vendor_id" = NULLIF(current_setting('app.vendor_id', true), '')::uuid
    )
    OR (
      current_setting('app.access_mode', true) = 'customer'
      AND "user_id" = NULLIF(current_setting('app.user_id', true), '')::uuid
    )
  )
  WITH CHECK (
    current_setting('app.access_mode', true) = 'admin'
    OR (
      current_setting('app.access_mode', true) = 'vendor'
      AND "vendor_id" = NULLIF(current_setting('app.vendor_id', true), '')::uuid
    )
  );--> statement-breakpoint

ALTER TABLE "vendor_applications" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "vendor_applications" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY "vendor_applications_access_policy" ON "vendor_applications"
  FOR ALL
  TO boilerplate_app
  USING (
    current_setting('app.access_mode', true) = 'admin'
    OR (
      current_setting('app.access_mode', true) = 'customer'
      AND "applicant_user_id" = NULLIF(current_setting('app.user_id', true), '')::uuid
    )
  )
  WITH CHECK (
    current_setting('app.access_mode', true) = 'admin'
    OR (
      current_setting('app.access_mode', true) = 'customer'
      AND "applicant_user_id" = NULLIF(current_setting('app.user_id', true), '')::uuid
    )
  );--> statement-breakpoint

ALTER TABLE "vendor_application_documents" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "vendor_application_documents" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY "vendor_app_docs_access_policy" ON "vendor_application_documents"
  FOR ALL
  TO boilerplate_app
  USING (
    current_setting('app.access_mode', true) = 'admin'
    OR (
      current_setting('app.access_mode', true) = 'customer'
      AND EXISTS (
        SELECT 1 FROM "vendor_applications" va
        WHERE va.id = "vendor_application_documents"."application_id"
          AND va.applicant_user_id = NULLIF(current_setting('app.user_id', true), '')::uuid
      )
    )
  )
  WITH CHECK (
    current_setting('app.access_mode', true) = 'admin'
    OR (
      current_setting('app.access_mode', true) = 'customer'
      AND EXISTS (
        SELECT 1 FROM "vendor_applications" va
        WHERE va.id = "vendor_application_documents"."application_id"
          AND va.applicant_user_id = NULLIF(current_setting('app.user_id', true), '')::uuid
      )
    )
  );--> statement-breakpoint

ALTER TABLE "vendor_application_products" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "vendor_application_products" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY "vendor_app_prods_access_policy" ON "vendor_application_products"
  FOR ALL
  TO boilerplate_app
  USING (
    current_setting('app.access_mode', true) = 'admin'
    OR (
      current_setting('app.access_mode', true) = 'customer'
      AND EXISTS (
        SELECT 1 FROM "vendor_applications" va
        WHERE va.id = "vendor_application_products"."application_id"
          AND va.applicant_user_id = NULLIF(current_setting('app.user_id', true), '')::uuid
      )
    )
  )
  WITH CHECK (
    current_setting('app.access_mode', true) = 'admin'
    OR (
      current_setting('app.access_mode', true) = 'customer'
      AND EXISTS (
        SELECT 1 FROM "vendor_applications" va
        WHERE va.id = "vendor_application_products"."application_id"
          AND va.applicant_user_id = NULLIF(current_setting('app.user_id', true), '')::uuid
      )
    )
  );--> statement-breakpoint

ALTER TABLE "vendor_application_events" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "vendor_application_events" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY "vendor_app_events_access_policy" ON "vendor_application_events"
  FOR ALL
  TO boilerplate_app
  USING (
    current_setting('app.access_mode', true) = 'admin'
    OR (
      current_setting('app.access_mode', true) = 'customer'
      AND EXISTS (
        SELECT 1 FROM "vendor_applications" va
        WHERE va.id = "vendor_application_events"."application_id"
          AND va.applicant_user_id = NULLIF(current_setting('app.user_id', true), '')::uuid
      )
    )
  )
  WITH CHECK (
    current_setting('app.access_mode', true) = 'admin'
    OR (
      current_setting('app.access_mode', true) = 'customer'
      AND "actor_id" = NULLIF(current_setting('app.user_id', true), '')::uuid
    )
  );