CREATE TABLE "absence_alert" (
	"id" text PRIMARY KEY NOT NULL,
	"student_id" text NOT NULL,
	"course_id" text NOT NULL,
	"session_id" text,
	"threshold" integer NOT NULL,
	"rate" integer NOT NULL,
	"triggered_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "absence_justification" (
	"id" text PRIMARY KEY NOT NULL,
	"attendance_id" text NOT NULL,
	"student_id" text NOT NULL,
	"object_key" text NOT NULL,
	"file_name" text NOT NULL,
	"content_type" text NOT NULL,
	"size" integer NOT NULL,
	"status" text DEFAULT 'PENDING' NOT NULL,
	"reason" text,
	"submitted_at" timestamp with time zone DEFAULT now() NOT NULL,
	"reviewed_at" timestamp with time zone,
	"reviewed_by_id" text,
	CONSTRAINT "absence_justification_attendance_id_unique" UNIQUE("attendance_id")
);
--> statement-breakpoint
CREATE TABLE "app_notification" (
	"id" text PRIMARY KEY NOT NULL,
	"user_id" text NOT NULL,
	"type" text NOT NULL,
	"title" text NOT NULL,
	"message" text NOT NULL,
	"related_entity_id" text,
	"read_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "attendance_record" ADD COLUMN "mode" text DEFAULT 'MANUAL' NOT NULL;--> statement-breakpoint
ALTER TABLE "user" ADD COLUMN "registration_number" text;--> statement-breakpoint
ALTER TABLE "academic_group" ADD COLUMN "specialization" text;--> statement-breakpoint
ALTER TABLE "academic_group" ADD COLUMN "level" text;--> statement-breakpoint
ALTER TABLE "academic_group" ADD COLUMN "section" text;--> statement-breakpoint
ALTER TABLE "material" ADD COLUMN "category" text DEFAULT 'COURSE' NOT NULL;--> statement-breakpoint
ALTER TABLE "class_session" ADD COLUMN "session_type" text DEFAULT 'LECTURE' NOT NULL;--> statement-breakpoint
ALTER TABLE "class_session" ADD COLUMN "semester" text DEFAULT 'S1' NOT NULL;--> statement-breakpoint
ALTER TABLE "class_session" ADD COLUMN "is_published" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "class_session" ADD COLUMN "qr_token" text;--> statement-breakpoint
ALTER TABLE "class_session" ADD COLUMN "qr_expires_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "course" ADD COLUMN "level" text;--> statement-breakpoint
ALTER TABLE "course" ADD COLUMN "teaching_hours" integer;--> statement-breakpoint
ALTER TABLE "course" ADD COLUMN "absence_threshold" integer DEFAULT 20 NOT NULL;--> statement-breakpoint
ALTER TABLE "absence_alert" ADD CONSTRAINT "absence_alert_student_id_user_id_fk" FOREIGN KEY ("student_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "absence_alert" ADD CONSTRAINT "absence_alert_course_id_course_id_fk" FOREIGN KEY ("course_id") REFERENCES "public"."course"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "absence_alert" ADD CONSTRAINT "absence_alert_session_id_class_session_id_fk" FOREIGN KEY ("session_id") REFERENCES "public"."class_session"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "absence_justification" ADD CONSTRAINT "absence_justification_attendance_id_attendance_record_id_fk" FOREIGN KEY ("attendance_id") REFERENCES "public"."attendance_record"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "absence_justification" ADD CONSTRAINT "absence_justification_student_id_user_id_fk" FOREIGN KEY ("student_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "absence_justification" ADD CONSTRAINT "absence_justification_reviewed_by_id_user_id_fk" FOREIGN KEY ("reviewed_by_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app_notification" ADD CONSTRAINT "app_notification_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "absence_alert_student_course_idx" ON "absence_alert" USING btree ("student_id","course_id");--> statement-breakpoint
CREATE INDEX "absence_alert_studentId_idx" ON "absence_alert" USING btree ("student_id");--> statement-breakpoint
CREATE INDEX "absence_justification_studentId_idx" ON "absence_justification" USING btree ("student_id");--> statement-breakpoint
CREATE INDEX "absence_justification_status_idx" ON "absence_justification" USING btree ("status");--> statement-breakpoint
CREATE INDEX "app_notification_userId_idx" ON "app_notification" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "app_notification_createdAt_idx" ON "app_notification" USING btree ("created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "user_registration_number_idx" ON "user" USING btree ("registration_number");--> statement-breakpoint
CREATE UNIQUE INDEX "class_session_qrToken_idx" ON "class_session" USING btree ("qr_token");