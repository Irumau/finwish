DROP INDEX "idx_price_alerts_user";--> statement-breakpoint
ALTER TABLE "price_alerts" ADD COLUMN "saved_price" numeric(12, 2);--> statement-breakpoint
ALTER TABLE "price_alerts" ADD COLUMN "read_at" timestamp with time zone;--> statement-breakpoint
CREATE INDEX "idx_price_alerts_user_created" ON "price_alerts" USING btree ("user_id","created_at" DESC NULLS LAST);--> statement-breakpoint
-- Los avisos que ya salieron por correo no son novedad
UPDATE "price_alerts" SET "read_at" = "created_at";
