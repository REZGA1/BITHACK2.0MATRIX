CREATE TABLE IF NOT EXISTS "faculty" (
  "id" text PRIMARY KEY NOT NULL,
  "name" text NOT NULL,
  "created_at" timestamp DEFAULT now() NOT NULL,
  "updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "faculty_name_idx" ON "faculty" USING btree ("name");
--> statement-breakpoint
ALTER TABLE "department" ADD COLUMN IF NOT EXISTS "faculty_id" text REFERENCES "faculty"("id") ON DELETE RESTRICT;
--> statement-breakpoint
ALTER TABLE "user" ADD COLUMN IF NOT EXISTS "faculty_id" text REFERENCES "faculty"("id") ON DELETE SET NULL;
--> statement-breakpoint
DROP INDEX IF EXISTS "user_single_doyen_idx";
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "user_facultyId_idx" ON "user" USING btree ("faculty_id");
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "user_doyen_faculty_idx"
  ON "user" USING btree ("faculty_id")
  WHERE "role" = 'DOYEN' AND "faculty_id" IS NOT NULL;
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "user_single_unassigned_doyen_idx"
  ON "user" USING btree ("role")
  WHERE "role" = 'DOYEN' AND "faculty_id" IS NULL;
