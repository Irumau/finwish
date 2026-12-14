CREATE TABLE "related_offers" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"product_id" uuid NOT NULL,
	"country" char(2) NOT NULL,
	"provider_id" varchar(30) NOT NULL,
	"store_name" varchar(100) NOT NULL,
	"title" varchar(500) NOT NULL,
	"url" text NOT NULL,
	"image_url" text,
	"price" numeric(12, 2) NOT NULL,
	"currency" varchar(3) NOT NULL,
	"price_in_main" numeric(12, 2) NOT NULL,
	"diff_pct" numeric(7, 4) NOT NULL,
	"computed_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "related_offers" ADD CONSTRAINT "related_offers_product_id_products_id_fk" FOREIGN KEY ("product_id") REFERENCES "public"."products"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "idx_related_offers_product_country" ON "related_offers" USING btree ("product_id","country","diff_pct");