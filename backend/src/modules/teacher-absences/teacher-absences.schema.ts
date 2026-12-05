import { index, integer, pgTable, text, timestamp, uniqueIndex } from 'drizzle-orm/pg-core';
import { user } from '../auth/auth.schema.js';
import { classSession } from '../timetable/timetable.schema.js';

export const TEACHER_ABSENCE_ORIGINS = ['DECLARED', 'DETECTED'] as const;
export type TeacherAbsenceOrigin = (typeof TEACHER_ABSENCE_ORIGINS)[number];

// States required by the CDC workflow W3 / AE-01..AE-03. Presumed/confirmed/
// lifted mirror the PDF data model; REGULARIZATION_SUBMITTED is the explicit
// "régularisation puis décision du chef" intermediate state.
export const TEACHER_ABSENCE_STATUSES = [
  'DECLARED',
  'PRESUMED',
  'REGULARIZATION_SUBMITTED',
  'CONFIRMED',
  'LIFTED',
] as const;
export type TeacherAbsenceStatus = (typeof TEACHER_ABSENCE_STATUSES)[number];

export const teacherAbsence = pgTable(
  'teacher_absence',
  {
    id: text('id')
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    sessionId: text('session_id')
      .notNull()
      .references(() => classSession.id, { onDelete: 'cascade' }),
    teacherId: text('teacher_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    origin: text('origin').$type<TeacherAbsenceOrigin>().notNull(),
    status: text('status').$type<TeacherAbsenceStatus>().notNull(),
    declaredReason: text('declared_reason'),
    regularizationReason: text('regularization_reason'),
    // Optional private attachment (stored in the private uploads bucket).
    attachmentObjectKey: text('attachment_object_key'),
    attachmentFileName: text('attachment_file_name'),
    attachmentContentType: text('attachment_content_type'),
    attachmentSize: integer('attachment_size'),
    declaredAt: timestamp('declared_at', { withTimezone: true }),
    detectedAt: timestamp('detected_at', { withTimezone: true }),
    regularizedAt: timestamp('regularized_at', { withTimezone: true }),
    decidedById: text('decided_by_id').references(() => user.id, { onDelete: 'set null' }),
    decidedAt: timestamp('decided_at', { withTimezone: true }),
    decisionReason: text('decision_reason'),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    // A dated session can have at most one teacher-absence event (AE-02
    // idempotency).
    uniqueIndex('teacher_absence_session_idx').on(table.sessionId),
    index('teacher_absence_teacher_idx').on(table.teacherId),
    index('teacher_absence_status_idx').on(table.status),
  ],
);

export type TeacherAbsence = typeof teacherAbsence.$inferSelect;
