CREATE TABLE "department_workload_settings" (
	"id" text PRIMARY KEY NOT NULL,
	"department_id" text NOT NULL,
	"td_weight" real,
	"tp_weight" real,
	"session_duration_hours" real DEFAULT 1.5 NOT NULL,
	"updated_by_id" text NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "preference_campaign" (
	"id" text PRIMARY KEY NOT NULL,
	"department_id" text NOT NULL,
	"semester" text NOT NULL,
	"title" text NOT NULL,
	"starts_at" timestamp with time zone NOT NULL,
	"closes_at" timestamp with time zone NOT NULL,
	"status" text DEFAULT 'DRAFT' NOT NULL,
	"opened_at" timestamp with time zone,
	"closed_at" timestamp with time zone,
	"validated_at" timestamp with time zone,
	"created_by_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "teacher_preference" (
	"id" text PRIMARY KEY NOT NULL,
	"campaign_id" text NOT NULL,
	"teacher_id" text NOT NULL,
	"course_id" text NOT NULL,
	"session_type" text NOT NULL,
	"specialization" text NOT NULL,
	"level" text NOT NULL,
	"rank" integer NOT NULL,
	"preferred_slots" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"unavailable_slots" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"remarks" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "teacher_workload_profile" (
	"id" text PRIMARY KEY NOT NULL,
	"department_id" text NOT NULL,
	"teacher_id" text NOT NULL,
	"grade" text NOT NULL,
	"employment_type" text DEFAULT 'PERMANENT' NOT NULL,
	"reference_hours" real,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "teaching_need" (
	"id" text PRIMARY KEY NOT NULL,
	"campaign_id" text NOT NULL,
	"department_id" text NOT NULL,
	"course_id" text NOT NULL,
	"session_type" text NOT NULL,
	"specialization" text NOT NULL,
	"level" text NOT NULL,
	"section" text NOT NULL,
	"group_id" text,
	"quantity" integer DEFAULT 1 NOT NULL,
	"notes" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "workload_allocation" (
	"id" text PRIMARY KEY NOT NULL,
	"campaign_id" text NOT NULL,
	"need_id" text NOT NULL,
	"teacher_id" text NOT NULL,
	"assigned_count" integer DEFAULT 1 NOT NULL,
	"is_substitute" boolean DEFAULT false NOT NULL,
	"status" text DEFAULT 'DRAFT' NOT NULL,
	"assigned_by_id" text NOT NULL,
	"validated_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "department_workload_settings" ADD CONSTRAINT "department_workload_settings_department_id_department_id_fk" FOREIGN KEY ("department_id") REFERENCES "public"."department"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "department_workload_settings" ADD CONSTRAINT "department_workload_settings_updated_by_id_user_id_fk" FOREIGN KEY ("updated_by_id") REFERENCES "public"."user"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "preference_campaign" ADD CONSTRAINT "preference_campaign_department_id_department_id_fk" FOREIGN KEY ("department_id") REFERENCES "public"."department"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "preference_campaign" ADD CONSTRAINT "preference_campaign_created_by_id_user_id_fk" FOREIGN KEY ("created_by_id") REFERENCES "public"."user"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "teacher_preference" ADD CONSTRAINT "teacher_preference_campaign_id_preference_campaign_id_fk" FOREIGN KEY ("campaign_id") REFERENCES "public"."preference_campaign"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "teacher_preference" ADD CONSTRAINT "teacher_preference_teacher_id_user_id_fk" FOREIGN KEY ("teacher_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "teacher_preference" ADD CONSTRAINT "teacher_preference_course_id_course_id_fk" FOREIGN KEY ("course_id") REFERENCES "public"."course"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "teacher_workload_profile" ADD CONSTRAINT "teacher_workload_profile_department_id_department_id_fk" FOREIGN KEY ("department_id") REFERENCES "public"."department"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "teacher_workload_profile" ADD CONSTRAINT "teacher_workload_profile_teacher_id_user_id_fk" FOREIGN KEY ("teacher_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "teaching_need" ADD CONSTRAINT "teaching_need_campaign_id_preference_campaign_id_fk" FOREIGN KEY ("campaign_id") REFERENCES "public"."preference_campaign"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "teaching_need" ADD CONSTRAINT "teaching_need_department_id_department_id_fk" FOREIGN KEY ("department_id") REFERENCES "public"."department"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "teaching_need" ADD CONSTRAINT "teaching_need_course_id_course_id_fk" FOREIGN KEY ("course_id") REFERENCES "public"."course"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "teaching_need" ADD CONSTRAINT "teaching_need_group_id_academic_group_id_fk" FOREIGN KEY ("group_id") REFERENCES "public"."academic_group"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "workload_allocation" ADD CONSTRAINT "workload_allocation_campaign_id_preference_campaign_id_fk" FOREIGN KEY ("campaign_id") REFERENCES "public"."preference_campaign"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "workload_allocation" ADD CONSTRAINT "workload_allocation_need_id_teaching_need_id_fk" FOREIGN KEY ("need_id") REFERENCES "public"."teaching_need"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "workload_allocation" ADD CONSTRAINT "workload_allocation_teacher_id_user_id_fk" FOREIGN KEY ("teacher_id") REFERENCES "public"."user"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "workload_allocation" ADD CONSTRAINT "workload_allocation_assigned_by_id_user_id_fk" FOREIGN KEY ("assigned_by_id") REFERENCES "public"."user"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "department_workload_settings_department_uidx" ON "department_workload_settings" USING btree ("department_id");--> statement-breakpoint
CREATE INDEX "preference_campaign_department_idx" ON "preference_campaign" USING btree ("department_id");--> statement-breakpoint
CREATE INDEX "preference_campaign_status_idx" ON "preference_campaign" USING btree ("status");--> statement-breakpoint
CREATE UNIQUE INDEX "teacher_preference_campaign_teacher_rank_uidx" ON "teacher_preference" USING btree ("campaign_id","teacher_id","rank");--> statement-breakpoint
CREATE INDEX "teacher_preference_campaign_idx" ON "teacher_preference" USING btree ("campaign_id");--> statement-breakpoint
CREATE INDEX "teacher_preference_teacher_idx" ON "teacher_preference" USING btree ("teacher_id");--> statement-breakpoint
CREATE UNIQUE INDEX "teacher_workload_profile_department_teacher_uidx" ON "teacher_workload_profile" USING btree ("department_id","teacher_id");--> statement-breakpoint
CREATE INDEX "teacher_workload_profile_teacher_idx" ON "teacher_workload_profile" USING btree ("teacher_id");--> statement-breakpoint
CREATE INDEX "teaching_need_campaign_idx" ON "teaching_need" USING btree ("campaign_id");--> statement-breakpoint
CREATE INDEX "teaching_need_department_idx" ON "teaching_need" USING btree ("department_id");--> statement-breakpoint
CREATE INDEX "teaching_need_course_idx" ON "teaching_need" USING btree ("course_id");--> statement-breakpoint
CREATE UNIQUE INDEX "workload_allocation_need_teacher_uidx" ON "workload_allocation" USING btree ("need_id","teacher_id");--> statement-breakpoint
CREATE INDEX "workload_allocation_campaign_idx" ON "workload_allocation" USING btree ("campaign_id");--> statement-breakpoint
CREATE INDEX "workload_allocation_teacher_idx" ON "workload_allocation" USING btree ("teacher_id");