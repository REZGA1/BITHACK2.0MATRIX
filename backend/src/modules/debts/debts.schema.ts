import { index, pgTable, text, timestamp, uniqueIndex } from 'drizzle-orm/pg-core';
import type { Semester } from '../auth/auth.constants.js';
import { user } from '../auth/auth.schema.js';
import { academicGroup } from '../departments/departments.schema.js';
import { classSession, course } from '../timetable/timetable.schema.js';

// RG-21: an indebted student keeps their original group but is individually
// registered for a subject with another group (the "debt group").
export const studentDebt = pgTable(
  'student_debt',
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
    groupId: text('group_id')
      .notNull()
      .references(() => academicGroup.id, { onDelete: 'cascade' }),
    semester: text('semester').$type<Semester>().notNull().default('S1'),
    status: text('status').$type<'ACTIVE' | 'CLOSED'>().notNull().default('ACTIVE'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at')
      .defaultNow()
      .$onUpdate(() => /* @__PURE__ */ new Date())
      .notNull(),
  },
  (table) => [
    uniqueIndex('student_debt_student_course_group_semester_idx').on(
      table.studentId,
      table.courseId,
      table.groupId,
      table.semester,
    ),
    index('student_debt_studentId_idx').on(table.studentId),
    index('student_debt_groupId_idx').on(table.groupId),
  ],
);

// When debt sessions overlap, the student explicitly selects the session they
// attend. Only one selected session per debt registration is allowed.
export const debtSessionChoice = pgTable(
  'debt_session_choice',
  {
    id: text('id')
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    debtId: text('debt_id')
      .notNull()
      .references(() => studentDebt.id, { onDelete: 'cascade' }),
    sessionId: text('session_id')
      .notNull()
      .references(() => classSession.id, { onDelete: 'cascade' }),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at')
      .defaultNow()
      .$onUpdate(() => /* @__PURE__ */ new Date())
      .notNull(),
  },
  (table) => [
    uniqueIndex('debt_session_choice_debt_session_idx').on(table.debtId, table.sessionId),
    index('debt_session_choice_sessionId_idx').on(table.sessionId),
  ],
);

export type StudentDebt = typeof studentDebt.$inferSelect;
export type DebtSessionChoice = typeof debtSessionChoice.$inferSelect;
