import {
  doublePrecision,
  index,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
} from 'drizzle-orm/pg-core';

export const department = pgTable(
  'department',
  {
    id: text('id')
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    name: text('name').notNull(),
    // Faculty the department belongs to. Kept as free text because the brief
    // only requires the Student to be attached to a faculty.
    faculty: text('faculty'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at')
      .defaultNow()
      .$onUpdate(() => /* @__PURE__ */ new Date())
      .notNull(),
  },
  (table) => [uniqueIndex('department_name_idx').on(table.name)],
);

// N1-owned parameters. TD/TP weights and reference workloads stay NULL until
// the Chef de département explicitly configures them: the CDC imposes no value.
export const departmentSettings = pgTable('department_settings', {
  departmentId: text('department_id')
    .primaryKey()
    .references(() => department.id, { onDelete: 'cascade' }),
  tdWeight: doublePrecision('td_weight'),
  tpWeight: doublePrecision('tp_weight'),
  // Grade label -> weekly reference hours (RG-18).
  referenceWorkloadByGrade: jsonb('reference_workload_by_grade')
    .$type<Record<string, number>>()
    .notNull()
    .default({}),
  // RG-14 grace period, configurable by N1 (default 15 minutes).
  teacherAbsenceGraceMinutes: integer('teacher_absence_grace_minutes').notNull().default(15),
  // RG-17 automatic reminder lead time (default 2 days).
  preferenceReminderDays: integer('preference_reminder_days').notNull().default(2),
  // M1: optional Ramadan grid configured by the Chef. Empty means the normal
  // grid stays in force during Ramadan dates.
  ramadanSlots: jsonb('ramadan_slots')
    .$type<{ start: string; end: string }[]>()
    .notNull()
    .default([]),
  updatedById: text('updated_by_id'),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
});

export const academicGroup = pgTable(
  'academic_group',
  {
    id: text('id')
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    departmentId: text('department_id')
      .notNull()
      .references(() => department.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    specialization: text('specialization'),
    level: text('level'),
    section: text('section'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at')
      .defaultNow()
      .$onUpdate(() => /* @__PURE__ */ new Date())
      .notNull(),
  },
  (table) => [
    index('academic_group_departmentId_idx').on(table.departmentId),
    uniqueIndex('academic_group_department_name_idx').on(table.departmentId, table.name),
  ],
);
