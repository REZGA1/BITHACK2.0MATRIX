CREATE TABLE "attendance_record" (
	"id" text PRIMARY KEY NOT NULL,
	"session_id" text NOT NULL,
	"student_id" text NOT NULL,
	"status" text NOT NULL,
	"recorded_by_id" text,
	"recorded_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "progress_grade" (
	"id" text PRIMARY KEY NOT NULL,
	"student_id" text NOT NULL,
	"course_code" text NOT NULL,
	"course_name" text NOT NULL,
	"grade" numeric(4, 2) NOT NULL,
	"credits" integer NOT NULL,
	"semester" text NOT NULL,
	"academic_year" text NOT NULL,
	"source" text DEFAULT 'PROGRES' NOT NULL,
	"synced_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "material" (
	"id" text PRIMARY KEY NOT NULL,
	"course_id" text NOT NULL,
	"group_id" text NOT NULL,
	"title" text NOT NULL,
	"description" text,
	"created_by_id" text NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "material_version" (
	"id" text PRIMARY KEY NOT NULL,
	"material_id" text NOT NULL,
	"version" integer NOT NULL,
	"object_key" text NOT NULL,
	"file_name" text NOT NULL,
	"content_type" text NOT NULL,
	"size" integer NOT NULL,
	"uploaded_by_id" text NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "class_session" (
	"id" text PRIMARY KEY NOT NULL,
	"course_id" text NOT NULL,
	"teacher_id" text NOT NULL,
	"group_id" text NOT NULL,
	"room_id" text NOT NULL,
	"starts_at" timestamp with time zone NOT NULL,
	"ends_at" timestamp with time zone NOT NULL,
	"status" text DEFAULT 'SCHEDULED' NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "class_session_time_check" CHECK ("class_session"."starts_at" < "class_session"."ends_at")
);
--> statement-breakpoint
CREATE TABLE "course" (
	"id" text PRIMARY KEY NOT NULL,
	"code" text NOT NULL,
	"name" text NOT NULL,
	"department_id" text NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "room" (
	"id" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"building" text,
	"capacity" integer,
	"department_id" text,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "attendance_record" ADD CONSTRAINT "attendance_record_session_id_class_session_id_fk" FOREIGN KEY ("session_id") REFERENCES "public"."class_session"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "attendance_record" ADD CONSTRAINT "attendance_record_student_id_user_id_fk" FOREIGN KEY ("student_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "attendance_record" ADD CONSTRAINT "attendance_record_recorded_by_id_user_id_fk" FOREIGN KEY ("recorded_by_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "progress_grade" ADD CONSTRAINT "progress_grade_student_id_user_id_fk" FOREIGN KEY ("student_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "material" ADD CONSTRAINT "material_course_id_course_id_fk" FOREIGN KEY ("course_id") REFERENCES "public"."course"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "material" ADD CONSTRAINT "material_group_id_academic_group_id_fk" FOREIGN KEY ("group_id") REFERENCES "public"."academic_group"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "material" ADD CONSTRAINT "material_created_by_id_user_id_fk" FOREIGN KEY ("created_by_id") REFERENCES "public"."user"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "material_version" ADD CONSTRAINT "material_version_material_id_material_id_fk" FOREIGN KEY ("material_id") REFERENCES "public"."material"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "material_version" ADD CONSTRAINT "material_version_uploaded_by_id_user_id_fk" FOREIGN KEY ("uploaded_by_id") REFERENCES "public"."user"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "class_session" ADD CONSTRAINT "class_session_course_id_course_id_fk" FOREIGN KEY ("course_id") REFERENCES "public"."course"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "class_session" ADD CONSTRAINT "class_session_teacher_id_user_id_fk" FOREIGN KEY ("teacher_id") REFERENCES "public"."user"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "class_session" ADD CONSTRAINT "class_session_group_id_academic_group_id_fk" FOREIGN KEY ("group_id") REFERENCES "public"."academic_group"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "class_session" ADD CONSTRAINT "class_session_room_id_room_id_fk" FOREIGN KEY ("room_id") REFERENCES "public"."room"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "course" ADD CONSTRAINT "course_department_id_department_id_fk" FOREIGN KEY ("department_id") REFERENCES "public"."department"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "room" ADD CONSTRAINT "room_department_id_department_id_fk" FOREIGN KEY ("department_id") REFERENCES "public"."department"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "attendance_record_session_student_idx" ON "attendance_record" USING btree ("session_id","student_id");--> statement-breakpoint
CREATE INDEX "attendance_record_studentId_idx" ON "attendance_record" USING btree ("student_id");--> statement-breakpoint
CREATE INDEX "attendance_record_sessionId_idx" ON "attendance_record" USING btree ("session_id");--> statement-breakpoint
CREATE UNIQUE INDEX "progress_grade_student_course_idx" ON "progress_grade" USING btree ("student_id","course_code","semester","academic_year");--> statement-breakpoint
CREATE INDEX "progress_grade_studentId_idx" ON "progress_grade" USING btree ("student_id");--> statement-breakpoint
CREATE INDEX "material_courseId_idx" ON "material" USING btree ("course_id");--> statement-breakpoint
CREATE INDEX "material_groupId_idx" ON "material" USING btree ("group_id");--> statement-breakpoint
CREATE UNIQUE INDEX "material_version_material_version_idx" ON "material_version" USING btree ("material_id","version");--> statement-breakpoint
CREATE UNIQUE INDEX "material_version_objectKey_idx" ON "material_version" USING btree ("object_key");--> statement-breakpoint
CREATE INDEX "material_version_materialId_idx" ON "material_version" USING btree ("material_id");--> statement-breakpoint
CREATE INDEX "class_session_courseId_idx" ON "class_session" USING btree ("course_id");--> statement-breakpoint
CREATE INDEX "class_session_teacherId_idx" ON "class_session" USING btree ("teacher_id");--> statement-breakpoint
CREATE INDEX "class_session_groupId_idx" ON "class_session" USING btree ("group_id");--> statement-breakpoint
CREATE INDEX "class_session_roomId_idx" ON "class_session" USING btree ("room_id");--> statement-breakpoint
CREATE INDEX "class_session_startsAt_idx" ON "class_session" USING btree ("starts_at");--> statement-breakpoint
CREATE UNIQUE INDEX "course_department_code_idx" ON "course" USING btree ("department_id","code");--> statement-breakpoint
CREATE INDEX "course_departmentId_idx" ON "course" USING btree ("department_id");--> statement-breakpoint
CREATE UNIQUE INDEX "room_name_idx" ON "room" USING btree ("name");--> statement-breakpoint
CREATE EXTENSION IF NOT EXISTS btree_gist;--> statement-breakpoint
ALTER TABLE "class_session" ADD CONSTRAINT "class_session_teacher_no_overlap" EXCLUDE USING gist ("teacher_id" WITH =, tstzrange("starts_at", "ends_at", '[)') WITH &&) WHERE ("status" <> 'CANCELLED');--> statement-breakpoint
ALTER TABLE "class_session" ADD CONSTRAINT "class_session_room_no_overlap" EXCLUDE USING gist ("room_id" WITH =, tstzrange("starts_at", "ends_at", '[)') WITH &&) WHERE ("status" <> 'CANCELLED');--> statement-breakpoint
ALTER TABLE "class_session" ADD CONSTRAINT "class_session_group_no_overlap" EXCLUDE USING gist ("group_id" WITH =, tstzrange("starts_at", "ends_at", '[)') WITH &&) WHERE ("status" <> 'CANCELLED');