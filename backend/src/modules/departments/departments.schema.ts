import { index, pgTable, text, timestamp, uniqueIndex } from 'drizzle-orm/pg-core';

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
