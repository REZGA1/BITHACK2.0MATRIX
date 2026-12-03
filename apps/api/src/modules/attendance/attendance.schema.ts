import { index, pgTable, text, timestamp, uniqueIndex } from 'drizzle-orm/pg-core';
import type { AttendanceStatus } from '../auth/auth.constants.js';
import { user } from '../auth/auth.schema.js';
import { classSession } from '../timetable/timetable.schema.js';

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
