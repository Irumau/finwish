CREATE TABLE "offer_searches" (
	"cache_key" char(64) PRIMARY KEY NOT NULL,
	"provider" varchar(30) NOT NULL,
	"country" char(2) NOT NULL,
	"query" text NOT NULL,
	"status" varchar(10) NOT NULL,
	"main_price" numeric(12, 2),
	"main_currency" varchar(3),
	"searched_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
CREATE TABLE "product_offers" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"search_key" char(64) NOT NULL,
	"store_name" varchar(100) NOT NULL,
	"title" varchar(500) NOT NULL,
	"url" text NOT NULL,
	"image_url" text,
	"price" numeric(12, 2) NOT NULL,
	"currency" varchar(3) NOT NULL,
	"created_at" timestamp with time zone DEFAULT now()
);
--> statement-breakpoint
ALTER TABLE "product_offers" ADD CONSTRAINT "product_offers_search_key_offer_searches_cache_key_fk" FOREIGN KEY ("search_key") REFERENCES "public"."offer_searches"("cache_key") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "idx_offer_searches_searched_at" ON "offer_searches" USING btree ("searched_at");--> statement-breakpoint
CREATE INDEX "idx_product_offers_search_key" ON "product_offers" USING btree ("search_key");