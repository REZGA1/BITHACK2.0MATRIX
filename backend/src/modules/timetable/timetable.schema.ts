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
} from 'drizzle-orm/pg-core';
import { user } from '../auth/auth.schema.js';
import { academicGroup, department } from '../departments/departments.schema.js';
import type { Semester, SessionStatus, SessionType } from '../auth/auth.constants.js';

export const room = pgTable(
  'room',
  {
    id: text('id')
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    name: text('name').notNull(),
    building: text('building'),
    capacity: integer('capacity'),
    departmentId: text('department_id').references(() => department.id, {
      onDelete: 'set null',
    }),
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
    // Percentage of unjustified absences that triggers an alert.
    absenceThreshold: integer('absence_threshold').notNull().default(20),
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
    qrToken: text('qr_token'),
    qrExpiresAt: timestamp('qr_expires_at', { withTimezone: true }),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at')
      .defaultNow()
      .$onUpdate(() => /* @__PURE__ */ new Date())
      .notNull(),
  },
  (table) => [
    index('class_session_courseId_idx').on(table.courseId),
    index('class_session_teacherId_idx').on(table.teacherId),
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
