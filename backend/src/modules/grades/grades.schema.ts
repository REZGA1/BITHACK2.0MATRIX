import {
  index,
  integer,
  numeric,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
} from 'drizzle-orm/pg-core';
import { user } from '../auth/auth.schema.js';

// Read-only mirror of results imported from PROGRES.
// No application route may insert, update or delete rows in this table.
export const progressGrade = pgTable(
  'progress_grade',
  {
    id: text('id')
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    studentId: text('student_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    courseCode: text('course_code').notNull(),
    courseName: text('course_name').notNull(),
    grade: numeric('grade', { precision: 4, scale: 2 }).notNull(),
    coefficient: integer('coefficient').notNull().default(1),
    credits: integer('credits').notNull(),
    semester: text('semester').notNull(),
    academicYear: text('academic_year').notNull(),
    source: text('source').notNull().default('PROGRES'),
    syncedAt: timestamp('synced_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('progress_grade_student_course_idx').on(
      table.studentId,
      table.courseCode,
      table.semester,
      table.academicYear,
    ),
    index('progress_grade_studentId_idx').on(table.studentId),
  ],
);

export type ProgressGrade = typeof progressGrade.$inferSelect;
