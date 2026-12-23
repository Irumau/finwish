CREATE TABLE "recurring_records" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"type" varchar(10) NOT NULL,
	"bucket_type" varchar(20) NOT NULL,
	"category" varchar(50) NOT NULL,
	"description" text,
	"amount" numeric(12, 2) NOT NULL,
	"currency" varchar(3) NOT NULL,
	"frequency" varchar(10) NOT NULL,
	"start_date" date NOT NULL,
	"next_date" date NOT NULL,
	"time_zone" varchar(64) NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "chk_recurring_records_amount_positive" CHECK ("recurring_records"."amount" > 0)
);
--> statement-breakpoint
ALTER TABLE "financial_records" ADD COLUMN "recurring_id" uuid;--> statement-breakpoint
ALTER TABLE "financial_records" ADD COLUMN "occurrence_date" date;--> statement-breakpoint
ALTER TABLE "financial_records" ADD COLUMN "is_automatic" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "recurring_records" ADD CONSTRAINT "recurring_records_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "idx_recurring_records_user_next" ON "recurring_records" USING btree ("user_id","next_date");--> statement-breakpoint
CREATE INDEX "idx_recurring_records_next" ON "recurring_records" USING btree ("next_date");--> statement-breakpoint
ALTER TABLE "financial_records" ADD CONSTRAINT "financial_records_recurring_id_recurring_records_id_fk" FOREIGN KEY ("recurring_id") REFERENCES "public"."recurring_records"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "uq_financial_records_occurrence" ON "financial_records" USING btree ("recurring_id","occurrence_date");