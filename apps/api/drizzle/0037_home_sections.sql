-- Q39 (plan/09 §7.1): the "Phân khu Nổi bật" tab of /admin/storefront (Figma
-- 449:23138). A section is a block on the home page with a name, a display
-- type, a cap on how many items it shows, a selection mode, a position and a
-- visible/hidden switch. Only the manual selection mode exists for now, and its
-- products are listed in `home_section_products`.
--
--   display_type  CAROUSEL    horizontally scrolling product row
--                 FLASH_SALE  countdown block; rendered from the active flash
--                             sale, so its product list is not used
--                 BRAND_LIST  featured vendors (`vendors.is_featured`); likewise
--                             does not use the product list
--
-- `max_items` is capped at 50 so a typo cannot make the home page load an
-- unbounded list; the Figma example is 15. The cap is on what a section may
-- ask to show, not on how many products may be attached: the API trims at read.
--
-- RLS follows the banners pattern: admin writes, public reads only what is
-- published. The product list is public only while its section is published
-- AND the product itself is public (`catalog_product_is_public`, 0006), so a
-- product that went offline, or whose vendor was suspended, drops out of the
-- block with no further bookkeeping. Deleting a section really deletes it
-- (Figma: "loại bỏ hoàn toàn"), taking its product rows with it.
--
-- Down (by hand): DROP TABLE public.home_section_products;
--                 DROP TABLE public.home_sections;

CREATE TABLE IF NOT EXISTS "home_sections" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"title" text NOT NULL,
	"display_type" text NOT NULL,
	"max_items" integer NOT NULL,
	"selection_mode" text DEFAULT 'MANUAL' NOT NULL,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"is_published" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "ck_home_sections_title" CHECK (length(btrim("title")) > 0),
	CONSTRAINT "ck_home_sections_display_type" CHECK ("display_type" IN ('CAROUSEL', 'FLASH_SALE', 'BRAND_LIST')),
	CONSTRAINT "ck_home_sections_max_items" CHECK ("max_items" BETWEEN 1 AND 50),
	CONSTRAINT "ck_home_sections_selection_mode" CHECK ("selection_mode" IN ('MANUAL')),
	CONSTRAINT "ck_home_sections_sort_order" CHECK ("sort_order" >= 0)
);--> statement-breakpoint

CREATE INDEX IF NOT EXISTS "idx_home_sections_published_sort" ON "home_sections" ("is_published", "sort_order");--> statement-breakpoint

CREATE TABLE IF NOT EXISTS "home_section_products" (
	"section_id" uuid NOT NULL REFERENCES "home_sections"("id") ON DELETE CASCADE,
	"product_id" uuid NOT NULL REFERENCES "products"("id") ON DELETE CASCADE,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "pk_home_section_products" PRIMARY KEY ("section_id", "product_id"),
	CONSTRAINT "ck_home_section_products_sort_order" CHECK ("sort_order" >= 0)
);--> statement-breakpoint

CREATE INDEX IF NOT EXISTS "idx_home_section_products_section_sort" ON "home_section_products" ("section_id", "sort_order");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_home_section_products_product_id" ON "home_section_products" ("product_id");--> statement-breakpoint

CREATE TRIGGER trg_home_sections_updated_at
BEFORE UPDATE ON public.home_sections
FOR EACH ROW
EXECUTE FUNCTION public.set_homepage_updated_at();--> statement-breakpoint

ALTER TABLE public.home_sections ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE public.home_sections FORCE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE public.home_section_products ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE public.home_section_products FORCE ROW LEVEL SECURITY;--> statement-breakpoint

DROP POLICY IF EXISTS home_sections_access_policy ON public.home_sections;--> statement-breakpoint
CREATE POLICY home_sections_access_policy
ON public.home_sections
FOR ALL
TO boilerplate_app
USING (
  CASE WHEN current_user = 'boilerplate_owner' THEN true ELSE
    current_setting('app.access_mode', true) = 'admin'
    OR (current_setting('app.access_mode', true) = 'public' AND is_published = true)
  END
)
WITH CHECK (
  CASE WHEN current_user = 'boilerplate_owner' THEN true ELSE
    current_setting('app.access_mode', true) = 'admin'
  END
);--> statement-breakpoint

-- The EXISTS below runs under the caller's own rights, so in public mode it
-- sees only published sections: no separate "is the section published" check
-- is needed, and none can drift from the policy above.
DROP POLICY IF EXISTS home_section_products_access_policy ON public.home_section_products;--> statement-breakpoint
CREATE POLICY home_section_products_access_policy
ON public.home_section_products
FOR ALL
TO boilerplate_app
USING (
  CASE WHEN current_user = 'boilerplate_owner' THEN true ELSE
    current_setting('app.access_mode', true) = 'admin'
    OR (
      current_setting('app.access_mode', true) = 'public'
      AND EXISTS (
        SELECT 1 FROM public.home_sections s
        WHERE s.id = home_section_products.section_id AND s.is_published = true
      )
      AND public.catalog_product_is_public(product_id)
    )
  END
)
WITH CHECK (
  CASE WHEN current_user = 'boilerplate_owner' THEN true ELSE
    current_setting('app.access_mode', true) = 'admin'
  END
);--> statement-breakpoint

GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.home_sections TO boilerplate_app;--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.home_section_products TO boilerplate_app;--> statement-breakpoint
GRANT SELECT ON TABLE public.home_sections TO boilerplate_readonly;--> statement-breakpoint
GRANT SELECT ON TABLE public.home_section_products TO boilerplate_readonly;
