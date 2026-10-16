ALTER TABLE "vendor_applications" ADD COLUMN "hotline_zalo_enabled" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "vendor_applications" ADD COLUMN "pickup_address_province" text;--> statement-breakpoint
ALTER TABLE "vendor_applications" ADD COLUMN "pickup_address_district" text;--> statement-breakpoint
ALTER TABLE "vendor_applications" ADD COLUMN "pickup_address_ward" text;