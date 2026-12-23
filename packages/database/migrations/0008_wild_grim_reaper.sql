CREATE TABLE "price_alerts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"wishlist_item_id" uuid NOT NULL,
	"kind" varchar(10) NOT NULL,
	"price" numeric(12, 2) NOT NULL,
	"currency" varchar(3) NOT NULL,
	"desired_price" numeric(12, 2),
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "price_alerts_email" boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE "product_price_history" ADD COLUMN "currency" varchar(3);--> statement-breakpoint
ALTER TABLE "price_alerts" ADD CONSTRAINT "price_alerts_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "price_alerts" ADD CONSTRAINT "price_alerts_wishlist_item_id_wishlist_items_id_fk" FOREIGN KEY ("wishlist_item_id") REFERENCES "public"."wishlist_items"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "idx_price_alerts_item_created" ON "price_alerts" USING btree ("wishlist_item_id","created_at" DESC NULLS LAST);--> statement-breakpoint
CREATE INDEX "idx_price_alerts_user" ON "price_alerts" USING btree ("user_id");