ALTER TABLE "wishlist_items" ADD COLUMN "manual_title" varchar(500);--> statement-breakpoint
ALTER TABLE "wishlist_items" ADD COLUMN "manual_price" numeric(12, 2);--> statement-breakpoint
ALTER TABLE "wishlist_items" ADD COLUMN "manual_currency" varchar(3);--> statement-breakpoint
ALTER TABLE "wishlist_items" ADD CONSTRAINT "chk_wishlist_manual_price_positive" CHECK ("wishlist_items"."manual_price" IS NULL OR "wishlist_items"."manual_price" > 0);