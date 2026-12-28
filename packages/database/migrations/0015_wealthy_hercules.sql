ALTER TABLE "users" ADD COLUMN "region_confirmed_at" timestamp with time zone;--> statement-breakpoint
-- Solo se les pregunta a las cuentas de Google que siguen con los valores de fábrica
UPDATE "users" SET "region_confirmed_at" = coalesce("created_at", now()) WHERE NOT ("google_sub" IS NOT NULL AND "country_code" = 'US' AND "currency_code" = 'USD');
