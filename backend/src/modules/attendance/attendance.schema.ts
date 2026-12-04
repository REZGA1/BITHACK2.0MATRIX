import { index, integer, pgTable, text, timestamp, uniqueIndex } from 'drizzle-orm/pg-core';
import type {
  AttendanceMode,
  AttendanceStatus,
  JustificationStatus,
} from '../auth/auth.constants.js';
import { user } from '../auth/auth.schema.js';
import { course, classSession } from '../timetable/timetable.schema.js';

export const attendanceRecord = pgTable(
  'attendance_record',
  {
    id: text('id')
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    sessionId: text('session_id')
      .notNull()
      .references(() => classSession.id, { onDelete: 'cascade' }),
    studentId: text('student_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    status: text('status').$type<AttendanceStatus>().notNull(),
    mode: text('mode').$type<AttendanceMode>().notNull().default('MANUAL'),
    recordedById: text('recorded_by_id').references(() => user.id, { onDelete: 'set null' }),
    recordedAt: timestamp('recorded_at', { withTimezone: true }).defaultNow().notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at')
      .defaultNow()
      .$onUpdate(() => /* @__PURE__ */ new Date())
      .notNull(),
  },
  (table) => [
    uniqueIndex('attendance_record_session_student_idx').on(table.sessionId, table.studentId),
    index('attendance_record_studentId_idx').on(table.studentId),
    index('attendance_record_sessionId_idx').on(table.sessionId),
  ],
);

export type AttendanceRecord = typeof attendanceRecord.$inferSelect;

export const absenceJustification = pgTable(
  'absence_justification',
  {
    id: text('id')
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    attendanceId: text('attendance_id')
      .notNull()
      .unique()
      .references(() => attendanceRecord.id, { onDelete: 'cascade' }),
    studentId: text('student_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    objectKey: text('object_key').notNull(),
    fileName: text('file_name').notNull(),
    contentType: text('content_type').notNull(),
    size: integer('size').notNull(),
    status: text('status').$type<JustificationStatus>().notNull().default('PENDING'),
    // Reason supplied by the Student. The separate `reason` column is the
    // N1 decision reason.
    studentReason: text('student_reason'),
    reason: text('reason'),
    submittedAt: timestamp('submitted_at', { withTimezone: true }).defaultNow().notNull(),
    reviewedAt: timestamp('reviewed_at', { withTimezone: true }),
    reviewedById: text('reviewed_by_id').references(() => user.id, { onDelete: 'set null' }),
  },
  (table) => [
    index('absence_justification_studentId_idx').on(table.studentId),
    index('absence_justification_status_idx').on(table.status),
  ],
);

export type AbsenceJustification = typeof absenceJustification.$inferSelect;

// One alert per student/module crossing. The rate is stored for auditability.
export const absenceAlert = pgTable(
  'absence_alert',
  {
    id: text('id')
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    studentId: text('student_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    courseId: text('course_id')
      .notNull()
      .references(() => course.id, { onDelete: 'cascade' }),
    sessionId: text('session_id').references(() => classSession.id, { onDelete: 'set null' }),
    threshold: integer('threshold').notNull(),
    // Percentage kept for audit/display purposes.
    rate: integer('rate').notNull(),
    level: text('level').$type<'WARNING' | 'EXCEEDED'>().notNull().default('EXCEEDED'),
    triggeredAt: timestamp('triggered_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('absence_alert_student_course_level_idx').on(
      table.studentId,
      table.courseId,
      table.level,
    ),
    index('absence_alert_studentId_idx').on(table.studentId),
  ],
);

export type AbsenceAlert = typeof absenceAlert.$inferSelect;
