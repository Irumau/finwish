-- Custom SQL migration file, put your code below! --

CREATE EXTENSION IF NOT EXISTS btree_gist;
--> statement-breakpoint
ALTER TABLE "budgets"
  ADD CONSTRAINT "chk_budgets_period_order" CHECK ("period_end" >= "period_start");
--> statement-breakpoint
ALTER TABLE "budgets"
  ADD CONSTRAINT "budgets_no_overlap"
  EXCLUDE USING gist (
    "user_id" WITH =,
    "category" WITH =,
    daterange("period_start", "period_end", '[]') WITH &&
  );