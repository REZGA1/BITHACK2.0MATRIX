import { sql } from 'drizzle-orm';
import { check, index, integer, pgTable, text, timestamp, uniqueIndex } from 'drizzle-orm/pg-core';
import { user } from '../auth/auth.schema.js';
import { academicGroup, department } from '../departments/departments.schema.js';
import type { SessionStatus } from '../auth/auth.constants.js';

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
    status: text('status').$type<SessionStatus>().notNull().default('SCHEDULED'),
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
    check('class_session_time_check', sql`${table.startsAt} < ${table.endsAt}`),
  ],
);

export type Room = typeof room.$inferSelect;
export type Course = typeof course.$inferSelect;
export type ClassSession = typeof classSession.$inferSelect;
