CREATE TABLE "budget_settings" (
	"user_id" uuid PRIMARY KEY NOT NULL,
	"mode" varchar(10) DEFAULT 'LIGHT' NOT NULL,
	"needs_percent" integer DEFAULT 50 NOT NULL,
	"wants_percent" integer DEFAULT 30 NOT NULL,
	"groups" jsonb DEFAULT '{}'::jsonb NOT NULL,
	CONSTRAINT "chk_budget_settings_percents" CHECK ("budget_settings"."needs_percent" >= 0 and "budget_settings"."wants_percent" >= 0 and "budget_settings"."needs_percent" + "budget_settings"."wants_percent" <= 100)
);
--> statement-breakpoint
ALTER TABLE "budgets" ALTER COLUMN "period_end" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "budget_settings" ADD CONSTRAINT "budget_settings_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;