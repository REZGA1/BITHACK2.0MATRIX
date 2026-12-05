-- A3 / C-02 / D-04 room metadata.
-- The linked demo branch already contains a `status` column on `room` that was
-- not tracked by an earlier migration, so every column is added defensively.
ALTER TABLE "room" ADD COLUMN IF NOT EXISTS "type" text DEFAULT 'TD' NOT NULL;--> statement-breakpoint
ALTER TABLE "room" ADD COLUMN IF NOT EXISTS "status" text DEFAULT 'AVAILABLE' NOT NULL;--> statement-breakpoint
ALTER TABLE "room" ADD COLUMN IF NOT EXISTS "equipment" text;--> statement-breakpoint
ALTER TABLE "room" ADD COLUMN IF NOT EXISTS "attributed_by_id" text;--> statement-breakpoint
ALTER TABLE "room" ADD COLUMN IF NOT EXISTS "attributed_at" timestamp with time zone;--> statement-breakpoint
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'room_attributed_by_id_user_id_fk'
  ) THEN
    ALTER TABLE "room"
      ADD CONSTRAINT "room_attributed_by_id_user_id_fk"
      FOREIGN KEY ("attributed_by_id") REFERENCES "public"."user"("id")
      ON DELETE set null ON UPDATE no action;
  END IF;
END $$;
