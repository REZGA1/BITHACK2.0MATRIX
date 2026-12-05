CREATE TABLE IF NOT EXISTS "teacher_absence" (
  "id" text PRIMARY KEY NOT NULL,
  "department_id" text NOT NULL REFERENCES "department"("id") ON DELETE CASCADE,
  "teacher_id" text NOT NULL REFERENCES "user"("id") ON DELETE RESTRICT,
  "starts_at" timestamptz NOT NULL,
  "ends_at" timestamptz NOT NULL,
  "reason" text NOT NULL,
  "substitute_teacher_id" text REFERENCES "user"("id") ON DELETE SET NULL,
  "recorded_by_id" text NOT NULL REFERENCES "user"("id") ON DELETE RESTRICT,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT "teacher_absence_time_check" CHECK ("starts_at" < "ends_at")
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "teacher_absence_department_idx"
  ON "teacher_absence" USING btree ("department_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "teacher_absence_teacher_dates_idx"
  ON "teacher_absence" USING btree ("teacher_id", "starts_at", "ends_at");
