import { boolean, index, pgTable, text, timestamp, uniqueIndex } from 'drizzle-orm/pg-core';
import type { Semester, SessionStatus } from '../auth/auth.constants.js';
import { user } from '../auth/auth.schema.js';
import { academicGroup } from '../departments/departments.schema.js';
import { course, room } from '../timetable/timetable.schema.js';

// Official examination schedule (EMD). Students only ever read published rows.
export const exam = pgTable(
  'exam',
  {
    id: text('id')
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    courseId: text('course_id')
      .notNull()
      .references(() => course.id, { onDelete: 'cascade' }),
    groupId: text('group_id')
      .notNull()
      .references(() => academicGroup.id, { onDelete: 'cascade' }),
    startsAt: timestamp('starts_at', { withTimezone: true }).notNull(),
    endsAt: timestamp('ends_at', { withTimezone: true }).notNull(),
    semester: text('semester').$type<Semester>().notNull().default('S1'),
    status: text('status').$type<SessionStatus>().notNull().default('SCHEDULED'),
    isPublished: boolean('is_published').notNull().default(false),
    notes: text('notes'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at')
      .defaultNow()
      .$onUpdate(() => /* @__PURE__ */ new Date())
      .notNull(),
  },
  (table) => [
    index('exam_courseId_idx').on(table.courseId),
    index('exam_groupId_idx').on(table.groupId),
    index('exam_startsAt_idx').on(table.startsAt),
    uniqueIndex('exam_course_group_start_idx').on(table.courseId, table.groupId, table.startsAt),
  ],
);

// A section may be split across several rooms. The room applicable to a
// student is resolved from their section and TP sub-group.
export const examRoom = pgTable(
  'exam_room',
  {
    id: text('id')
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    examId: text('exam_id')
      .notNull()
      .references(() => exam.id, { onDelete: 'cascade' }),
    roomId: text('room_id')
      .notNull()
      .references(() => room.id, { onDelete: 'restrict' }),
    section: text('section'),
    subgroup: text('subgroup'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    index('exam_room_examId_idx').on(table.examId),
    index('exam_room_roomId_idx').on(table.roomId),
  ],
);

export type Exam = typeof exam.$inferSelect;
export type ExamRoom = typeof examRoom.$inferSelect;

// Bonus E-12: invigilators are designated per exam and room. This is read-only
// for the Teacher; only N1 schedules/distributes them.
export const examInvigilator = pgTable(
  'exam_invigilator',
  {
    id: text('id')
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    examId: text('exam_id')
      .notNull()
      .references(() => exam.id, { onDelete: 'cascade' }),
    teacherId: text('teacher_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    roomId: text('room_id').references(() => room.id, { onDelete: 'set null' }),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('exam_invigilator_unique_idx').on(table.examId, table.teacherId, table.roomId),
    index('exam_invigilator_teacher_idx').on(table.teacherId),
  ],
);

export type ExamInvigilator = typeof examInvigilator.$inferSelect;
