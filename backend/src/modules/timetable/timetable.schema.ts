import { sql } from 'drizzle-orm';
import {
  boolean,
  check,
  index,
  integer,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  type AnyPgColumn,
} from 'drizzle-orm/pg-core';
import { user } from '../auth/auth.schema.js';
import { academicGroup, department } from '../departments/departments.schema.js';
import type {
  RoomStatus,
  RoomType,
  Semester,
  SessionStatus,
  SessionType,
  WeekParity,
} from '../auth/auth.constants.js';

export const room = pgTable(
  'room',
  {
    id: text('id')
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    name: text('name').notNull(),
    building: text('building'),
    capacity: integer('capacity'),
    // D-04 / demo kit: physical room kind and operational status.
    type: text('type').$type<RoomType>().notNull().default('TD'),
    status: text('status').$type<RoomStatus>().notNull().default('AVAILABLE'),
    equipment: text('equipment'),
    // C-02 / RG-16: current attribution to a department by the faculty (N2).
    departmentId: text('department_id').references(() => department.id, {
      onDelete: 'set null',
    }),
    attributedById: text('attributed_by_id').references(() => user.id, {
      onDelete: 'set null',
    }),
    attributedAt: timestamp('attributed_at', { withTimezone: true }),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at')
      .defaultNow()
      .$onUpdate(() => /* @__PURE__ */ new Date())
      .notNull(),
  },
  (table) => [uniqueIndex('room_name_idx').on(table.name)],
);

export const course = pgTable(
  'course',
  {
    id: text('id')
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    code: text('code').notNull(),
    name: text('name').notNull(),
    level: text('level'),
    teachingHours: integer('teaching_hours'),
    // Number of counted unjustified absences that triggers the warning. The
    // official default is 5; N1 can change it per module.
    absenceThreshold: integer('absence_threshold').notNull().default(5),
    // RG-11/RG-12: modules are counted by default, and lectures (CM) are
    // excluded unless the department explicitly enables them.
    countAbsences: boolean('count_absences').notNull().default(true),
    countLectures: boolean('count_lectures').notNull().default(false),
    departmentId: text('department_id')
      .notNull()
      .references(() => department.id, { onDelete: 'cascade' }),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at')
      .defaultNow()
      .$onUpdate(() => /* @__PURE__ */ new Date())
      .notNull(),
  },
  (table) => [
    uniqueIndex('course_department_code_idx').on(table.departmentId, table.code),
    index('course_departmentId_idx').on(table.departmentId),
  ],
);

export const classSession = pgTable(
  'class_session',
  {
    id: text('id')
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    courseId: text('course_id')
      .notNull()
      .references(() => course.id, { onDelete: 'cascade' }),
    teacherId: text('teacher_id')
      .notNull()
      .references(() => user.id, { onDelete: 'restrict' }),
    // Bonus: N1 can designate a replacement teacher without losing the
    // original assignment.
    replacementTeacherId: text('replacement_teacher_id').references(() => user.id, {
      onDelete: 'set null',
    }),
    groupId: text('group_id')
      .notNull()
      .references(() => academicGroup.id, { onDelete: 'restrict' }),
    roomId: text('room_id')
      .notNull()
      .references(() => room.id, { onDelete: 'restrict' }),
    startsAt: timestamp('starts_at', { withTimezone: true }).notNull(),
    endsAt: timestamp('ends_at', { withTimezone: true }).notNull(),
    sessionType: text('session_type').$type<SessionType>().notNull().default('LECTURE'),
    semester: text('semester').$type<Semester>().notNull().default('S1'),
    status: text('status').$type<SessionStatus>().notNull().default('SCHEDULED'),
    isPublished: boolean('is_published').notNull().default(false),
    // Bonus session formats: alternating A/B weeks and TP sub-groups.
    weekParity: text('week_parity').$type<WeekParity>().notNull().default('ALL'),
    subgroup: text('subgroup'),
    // Bonus: make-up (rattrapage) session linked to the original cancellation.
    originalSessionId: text('original_session_id').references((): AnyPgColumn => classSession.id, {
      onDelete: 'set null',
    }),
    qrToken: text('qr_token'),
    qrExpiresAt: timestamp('qr_expires_at', { withTimezone: true }),
    // QR attendance window. It opens when the teacher starts the session and
    // closes explicitly or automatically 15 minutes after the start.
    attendanceOpenedAt: timestamp('attendance_opened_at', { withTimezone: true }),
    attendanceClosedAt: timestamp('attendance_closed_at', { withTimezone: true }),
    teacherAbsencePresumedAt: timestamp('teacher_absence_presumed_at', { withTimezone: true }),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at')
      .defaultNow()
      .$onUpdate(() => /* @__PURE__ */ new Date())
      .notNull(),
  },
  (table) => [
    index('class_session_courseId_idx').on(table.courseId),
    index('class_session_teacherId_idx').on(table.teacherId),
    index('class_session_replacement_teacher_idx').on(table.replacementTeacherId),
    index('class_session_original_session_idx').on(table.originalSessionId),
    index('class_session_groupId_idx').on(table.groupId),
    index('class_session_roomId_idx').on(table.roomId),
    index('class_session_startsAt_idx').on(table.startsAt),
    uniqueIndex('class_session_qrToken_idx').on(table.qrToken),
    check('class_session_time_check', sql`${table.startsAt} < ${table.endsAt}`),
  ],
);

export type Room = typeof room.$inferSelect;
export type Course = typeof course.$inferSelect;
export type ClassSession = typeof classSession.$inferSelect;
