CREATE TABLE "academic_calendar_entry" (
	"id" text PRIMARY KEY NOT NULL,
	"department_id" text,
	"name" text NOT NULL,
	"type" text NOT NULL,
	"starts_at" timestamp with time zone NOT NULL,
	"ends_at" timestamp with time zone NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "debt_session_choice" (
	"id" text PRIMARY KEY NOT NULL,
	"debt_id" text NOT NULL,
	"session_id" text NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "student_debt" (
	"id" text PRIMARY KEY NOT NULL,
	"student_id" text NOT NULL,
	"course_id" text NOT NULL,
	"group_id" text NOT NULL,
	"semester" text DEFAULT 'S1' NOT NULL,
	"status" text DEFAULT 'ACTIVE' NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "exclusion_decision" (
	"id" text PRIMARY KEY NOT NULL,
	"student_id" text NOT NULL,
	"department_id" text NOT NULL,
	"status" text DEFAULT 'PROPOSED' NOT NULL,
	"reason" text,
	"decision_number" text NOT NULL,
	"verification_code" text NOT NULL,
	"issued_at" timestamp with time zone,
	"decided_by_id" text,
	"document_object_key" text NOT NULL,
	"file_name" text NOT NULL,
	"content_type" text DEFAULT 'application/pdf' NOT NULL,
	"size" integer NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "exam" (
	"id" text PRIMARY KEY NOT NULL,
	"course_id" text NOT NULL,
	"group_id" text NOT NULL,
	"starts_at" timestamp with time zone NOT NULL,
	"ends_at" timestamp with time zone NOT NULL,
	"semester" text DEFAULT 'S1' NOT NULL,
	"status" text DEFAULT 'SCHEDULED' NOT NULL,
	"is_published" boolean DEFAULT false NOT NULL,
	"notes" text,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "exam_room" (
	"id" text PRIMARY KEY NOT NULL,
	"exam_id" text NOT NULL,
	"room_id" text NOT NULL,
	"section" text,
	"subgroup" text,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "notification_preference" (
	"user_id" text PRIMARY KEY NOT NULL,
	"email_enabled" boolean DEFAULT true NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
DROP INDEX "absence_alert_student_course_idx";--> statement-breakpoint
ALTER TABLE "course" ALTER COLUMN "absence_threshold" SET DEFAULT 5;--> statement-breakpoint
ALTER TABLE "absence_alert" ADD COLUMN "level" text DEFAULT 'EXCEEDED' NOT NULL;--> statement-breakpoint
ALTER TABLE "user" ADD COLUMN "subgroup" text;--> statement-breakpoint
ALTER TABLE "department" ADD COLUMN "faculty" text;--> statement-breakpoint
ALTER TABLE "class_session" ADD COLUMN "replacement_teacher_id" text;--> statement-breakpoint
ALTER TABLE "class_session" ADD COLUMN "week_parity" text DEFAULT 'ALL' NOT NULL;--> statement-breakpoint
ALTER TABLE "class_session" ADD COLUMN "subgroup" text;--> statement-breakpoint
ALTER TABLE "class_session" ADD COLUMN "original_session_id" text;--> statement-breakpoint
ALTER TABLE "class_session" ADD COLUMN "attendance_opened_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "class_session" ADD COLUMN "attendance_closed_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "class_session" ADD COLUMN "teacher_absence_presumed_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "course" ADD COLUMN "count_absences" boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE "course" ADD COLUMN "count_lectures" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "academic_calendar_entry" ADD CONSTRAINT "academic_calendar_entry_department_id_department_id_fk" FOREIGN KEY ("department_id") REFERENCES "public"."department"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "debt_session_choice" ADD CONSTRAINT "debt_session_choice_debt_id_student_debt_id_fk" FOREIGN KEY ("debt_id") REFERENCES "public"."student_debt"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "debt_session_choice" ADD CONSTRAINT "debt_session_choice_session_id_class_session_id_fk" FOREIGN KEY ("session_id") REFERENCES "public"."class_session"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "student_debt" ADD CONSTRAINT "student_debt_student_id_user_id_fk" FOREIGN KEY ("student_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "student_debt" ADD CONSTRAINT "student_debt_course_id_course_id_fk" FOREIGN KEY ("course_id") REFERENCES "public"."course"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "student_debt" ADD CONSTRAINT "student_debt_group_id_academic_group_id_fk" FOREIGN KEY ("group_id") REFERENCES "public"."academic_group"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "exclusion_decision" ADD CONSTRAINT "exclusion_decision_student_id_user_id_fk" FOREIGN KEY ("student_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "exclusion_decision" ADD CONSTRAINT "exclusion_decision_department_id_department_id_fk" FOREIGN KEY ("department_id") REFERENCES "public"."department"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "exclusion_decision" ADD CONSTRAINT "exclusion_decision_decided_by_id_user_id_fk" FOREIGN KEY ("decided_by_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "exam" ADD CONSTRAINT "exam_course_id_course_id_fk" FOREIGN KEY ("course_id") REFERENCES "public"."course"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "exam" ADD CONSTRAINT "exam_group_id_academic_group_id_fk" FOREIGN KEY ("group_id") REFERENCES "public"."academic_group"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "exam_room" ADD CONSTRAINT "exam_room_exam_id_exam_id_fk" FOREIGN KEY ("exam_id") REFERENCES "public"."exam"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "exam_room" ADD CONSTRAINT "exam_room_room_id_room_id_fk" FOREIGN KEY ("room_id") REFERENCES "public"."room"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "notification_preference" ADD CONSTRAINT "notification_preference_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "academic_calendar_entry_startsAt_idx" ON "academic_calendar_entry" USING btree ("starts_at");--> statement-breakpoint
CREATE UNIQUE INDEX "debt_session_choice_debt_session_idx" ON "debt_session_choice" USING btree ("debt_id","session_id");--> statement-breakpoint
CREATE INDEX "debt_session_choice_sessionId_idx" ON "debt_session_choice" USING btree ("session_id");--> statement-breakpoint
CREATE UNIQUE INDEX "student_debt_student_course_group_semester_idx" ON "student_debt" USING btree ("student_id","course_id","group_id","semester");--> statement-breakpoint
CREATE INDEX "student_debt_studentId_idx" ON "student_debt" USING btree ("student_id");--> statement-breakpoint
CREATE INDEX "student_debt_groupId_idx" ON "student_debt" USING btree ("group_id");--> statement-breakpoint
CREATE UNIQUE INDEX "exclusion_decision_number_idx" ON "exclusion_decision" USING btree ("decision_number");--> statement-breakpoint
CREATE UNIQUE INDEX "exclusion_decision_verification_idx" ON "exclusion_decision" USING btree ("verification_code");--> statement-breakpoint
CREATE INDEX "exclusion_decision_studentId_idx" ON "exclusion_decision" USING btree ("student_id");--> statement-breakpoint
CREATE INDEX "exam_courseId_idx" ON "exam" USING btree ("course_id");--> statement-breakpoint
CREATE INDEX "exam_groupId_idx" ON "exam" USING btree ("group_id");--> statement-breakpoint
CREATE INDEX "exam_startsAt_idx" ON "exam" USING btree ("starts_at");--> statement-breakpoint
CREATE UNIQUE INDEX "exam_course_group_start_idx" ON "exam" USING btree ("course_id","group_id","starts_at");--> statement-breakpoint
CREATE INDEX "exam_room_examId_idx" ON "exam_room" USING btree ("exam_id");--> statement-breakpoint
CREATE INDEX "exam_room_roomId_idx" ON "exam_room" USING btree ("room_id");--> statement-breakpoint
ALTER TABLE "class_session" ADD CONSTRAINT "class_session_replacement_teacher_id_user_id_fk" FOREIGN KEY ("replacement_teacher_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "class_session" ADD CONSTRAINT "class_session_original_session_id_class_session_id_fk" FOREIGN KEY ("original_session_id") REFERENCES "public"."class_session"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "absence_alert_student_course_level_idx" ON "absence_alert" USING btree ("student_id","course_id","level");--> statement-breakpoint
CREATE INDEX "app_notification_user_unread_idx" ON "app_notification" USING btree ("user_id","read_at");--> statement-breakpoint
CREATE INDEX "class_session_replacement_teacher_idx" ON "class_session" USING btree ("replacement_teacher_id");--> statement-breakpoint
CREATE INDEX "class_session_original_session_idx" ON "class_session" USING btree ("original_session_id");