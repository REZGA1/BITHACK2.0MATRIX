CREATE TABLE "department_settings" (
	"department_id" text PRIMARY KEY NOT NULL,
	"td_weight" double precision,
	"tp_weight" double precision,
	"reference_workload_by_grade" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"teacher_absence_grace_minutes" integer DEFAULT 15 NOT NULL,
	"preference_reminder_days" integer DEFAULT 2 NOT NULL,
	"updated_by_id" text,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "exam_invigilator" (
	"id" text PRIMARY KEY NOT NULL,
	"exam_id" text NOT NULL,
	"teacher_id" text NOT NULL,
	"room_id" text,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "teacher_absence" (
	"id" text PRIMARY KEY NOT NULL,
	"session_id" text NOT NULL,
	"teacher_id" text NOT NULL,
	"origin" text NOT NULL,
	"status" text NOT NULL,
	"declared_reason" text,
	"regularization_reason" text,
	"attachment_object_key" text,
	"attachment_file_name" text,
	"attachment_content_type" text,
	"attachment_size" integer,
	"declared_at" timestamp with time zone,
	"detected_at" timestamp with time zone,
	"regularized_at" timestamp with time zone,
	"decided_by_id" text,
	"decided_at" timestamp with time zone,
	"decision_reason" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "teaching_assignment" (
	"id" text PRIMARY KEY NOT NULL,
	"campaign_id" text,
	"teacher_id" text NOT NULL,
	"course_id" text NOT NULL,
	"group_id" text NOT NULL,
	"department_id" text NOT NULL,
	"session_type" text NOT NULL,
	"origin" text DEFAULT 'PREFERENCE' NOT NULL,
	"status" text DEFAULT 'PROPOSED' NOT NULL,
	"session_id" text,
	"created_by_id" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "teaching_campaign" (
	"id" text PRIMARY KEY NOT NULL,
	"department_id" text NOT NULL,
	"semester" text NOT NULL,
	"label" text,
	"opens_at" timestamp with time zone NOT NULL,
	"closes_at" timestamp with time zone NOT NULL,
	"status" text DEFAULT 'DRAFT' NOT NULL,
	"reminder_sent_at" timestamp with time zone,
	"created_by_id" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "teaching_need" (
	"id" text PRIMARY KEY NOT NULL,
	"campaign_id" text NOT NULL,
	"course_id" text NOT NULL,
	"group_id" text,
	"session_type" text NOT NULL,
	"expected_count" integer DEFAULT 1 NOT NULL
);
--> statement-breakpoint
CREATE TABLE "teaching_preference" (
	"id" text PRIMARY KEY NOT NULL,
	"campaign_id" text NOT NULL,
	"teacher_id" text NOT NULL,
	"submitted_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "teaching_preference_choice" (
	"id" text PRIMARY KEY NOT NULL,
	"preference_id" text NOT NULL,
	"rank" integer NOT NULL,
	"course_id" text NOT NULL,
	"specialization" text NOT NULL,
	"level" text NOT NULL,
	"session_type" text NOT NULL,
	"preferred_slots" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"unavailable_slots" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"remarks" text
);
--> statement-breakpoint
ALTER TABLE "user" ADD COLUMN "teacher_status" text DEFAULT 'PERMANENT' NOT NULL;--> statement-breakpoint
ALTER TABLE "user" ADD COLUMN "grade" text;--> statement-breakpoint
ALTER TABLE "department_settings" ADD CONSTRAINT "department_settings_department_id_department_id_fk" FOREIGN KEY ("department_id") REFERENCES "public"."department"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "exam_invigilator" ADD CONSTRAINT "exam_invigilator_exam_id_exam_id_fk" FOREIGN KEY ("exam_id") REFERENCES "public"."exam"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "exam_invigilator" ADD CONSTRAINT "exam_invigilator_teacher_id_user_id_fk" FOREIGN KEY ("teacher_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "exam_invigilator" ADD CONSTRAINT "exam_invigilator_room_id_room_id_fk" FOREIGN KEY ("room_id") REFERENCES "public"."room"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "teacher_absence" ADD CONSTRAINT "teacher_absence_session_id_class_session_id_fk" FOREIGN KEY ("session_id") REFERENCES "public"."class_session"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "teacher_absence" ADD CONSTRAINT "teacher_absence_teacher_id_user_id_fk" FOREIGN KEY ("teacher_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "teacher_absence" ADD CONSTRAINT "teacher_absence_decided_by_id_user_id_fk" FOREIGN KEY ("decided_by_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "teaching_assignment" ADD CONSTRAINT "teaching_assignment_campaign_id_teaching_campaign_id_fk" FOREIGN KEY ("campaign_id") REFERENCES "public"."teaching_campaign"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "teaching_assignment" ADD CONSTRAINT "teaching_assignment_teacher_id_user_id_fk" FOREIGN KEY ("teacher_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "teaching_assignment" ADD CONSTRAINT "teaching_assignment_course_id_course_id_fk" FOREIGN KEY ("course_id") REFERENCES "public"."course"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "teaching_assignment" ADD CONSTRAINT "teaching_assignment_group_id_academic_group_id_fk" FOREIGN KEY ("group_id") REFERENCES "public"."academic_group"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "teaching_assignment" ADD CONSTRAINT "teaching_assignment_department_id_department_id_fk" FOREIGN KEY ("department_id") REFERENCES "public"."department"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "teaching_assignment" ADD CONSTRAINT "teaching_assignment_created_by_id_user_id_fk" FOREIGN KEY ("created_by_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "teaching_campaign" ADD CONSTRAINT "teaching_campaign_department_id_department_id_fk" FOREIGN KEY ("department_id") REFERENCES "public"."department"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "teaching_campaign" ADD CONSTRAINT "teaching_campaign_created_by_id_user_id_fk" FOREIGN KEY ("created_by_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "teaching_need" ADD CONSTRAINT "teaching_need_campaign_id_teaching_campaign_id_fk" FOREIGN KEY ("campaign_id") REFERENCES "public"."teaching_campaign"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "teaching_need" ADD CONSTRAINT "teaching_need_course_id_course_id_fk" FOREIGN KEY ("course_id") REFERENCES "public"."course"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "teaching_need" ADD CONSTRAINT "teaching_need_group_id_academic_group_id_fk" FOREIGN KEY ("group_id") REFERENCES "public"."academic_group"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "teaching_preference" ADD CONSTRAINT "teaching_preference_campaign_id_teaching_campaign_id_fk" FOREIGN KEY ("campaign_id") REFERENCES "public"."teaching_campaign"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "teaching_preference" ADD CONSTRAINT "teaching_preference_teacher_id_user_id_fk" FOREIGN KEY ("teacher_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "teaching_preference_choice" ADD CONSTRAINT "teaching_preference_choice_preference_id_teaching_preference_id_fk" FOREIGN KEY ("preference_id") REFERENCES "public"."teaching_preference"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "teaching_preference_choice" ADD CONSTRAINT "teaching_preference_choice_course_id_course_id_fk" FOREIGN KEY ("course_id") REFERENCES "public"."course"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "exam_invigilator_unique_idx" ON "exam_invigilator" USING btree ("exam_id","teacher_id","room_id");--> statement-breakpoint
CREATE INDEX "exam_invigilator_teacher_idx" ON "exam_invigilator" USING btree ("teacher_id");--> statement-breakpoint
CREATE UNIQUE INDEX "teacher_absence_session_idx" ON "teacher_absence" USING btree ("session_id");--> statement-breakpoint
CREATE INDEX "teacher_absence_teacher_idx" ON "teacher_absence" USING btree ("teacher_id");--> statement-breakpoint
CREATE INDEX "teacher_absence_status_idx" ON "teacher_absence" USING btree ("status");--> statement-breakpoint
CREATE INDEX "teaching_assignment_teacher_idx" ON "teaching_assignment" USING btree ("teacher_id");--> statement-breakpoint
CREATE INDEX "teaching_assignment_department_idx" ON "teaching_assignment" USING btree ("department_id");--> statement-breakpoint
CREATE INDEX "teaching_assignment_campaign_idx" ON "teaching_assignment" USING btree ("campaign_id");--> statement-breakpoint
CREATE UNIQUE INDEX "teaching_assignment_session_idx" ON "teaching_assignment" USING btree ("session_id");--> statement-breakpoint
CREATE INDEX "teaching_campaign_department_idx" ON "teaching_campaign" USING btree ("department_id");--> statement-breakpoint
CREATE INDEX "teaching_campaign_status_idx" ON "teaching_campaign" USING btree ("status");--> statement-breakpoint
CREATE INDEX "teaching_need_campaign_idx" ON "teaching_need" USING btree ("campaign_id");--> statement-breakpoint
CREATE UNIQUE INDEX "teaching_need_unique_idx" ON "teaching_need" USING btree ("campaign_id","course_id","group_id","session_type");--> statement-breakpoint
CREATE UNIQUE INDEX "teaching_preference_campaign_teacher_idx" ON "teaching_preference" USING btree ("campaign_id","teacher_id");--> statement-breakpoint
CREATE INDEX "teaching_preference_teacher_idx" ON "teaching_preference" USING btree ("teacher_id");--> statement-breakpoint
CREATE UNIQUE INDEX "teaching_preference_choice_rank_idx" ON "teaching_preference_choice" USING btree ("preference_id","rank");--> statement-breakpoint
CREATE INDEX "teaching_preference_choice_course_idx" ON "teaching_preference_choice" USING btree ("course_id");