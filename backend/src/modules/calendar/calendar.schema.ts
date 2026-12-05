import { index, pgTable, text, timestamp } from 'drizzle-orm/pg-core';
import { department } from '../departments/departments.schema.js';

export const CALENDAR_ENTRY_TYPES = ['SEMESTER', 'HOLIDAY', 'VACATION', 'RAMADAN', 'EXAM'] as const;

export type CalendarEntryType = (typeof CALENDAR_ENTRY_TYPES)[number];

// University calendar entries used by the Student timetable (Ramadan schedule,
// holidays and vacation periods). A null department means university-wide.
export const academicCalendarEntry = pgTable(
  'academic_calendar_entry',
  {
    id: text('id')
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    departmentId: text('department_id').references(() => department.id, {
      onDelete: 'cascade',
    }),
    name: text('name').notNull(),
    type: text('type').$type<CalendarEntryType>().notNull(),
    startsAt: timestamp('starts_at', { withTimezone: true }).notNull(),
    endsAt: timestamp('ends_at', { withTimezone: true }).notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at')
      .defaultNow()
      .$onUpdate(() => /* @__PURE__ */ new Date())
      .notNull(),
  },
  (table) => [index('academic_calendar_entry_startsAt_idx').on(table.startsAt)],
);

export type AcademicCalendarEntry = typeof academicCalendarEntry.$inferSelect;
