import { index, integer, pgTable, text, timestamp, uniqueIndex } from 'drizzle-orm/pg-core';
import type { ResourceCategory } from '../auth/auth.constants.js';
import { user } from '../auth/auth.schema.js';
import { academicGroup } from '../departments/departments.schema.js';
import { course } from '../timetable/timetable.schema.js';

export const material = pgTable(
  'material',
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
    title: text('title').notNull(),
    description: text('description'),
    category: text('category').$type<ResourceCategory>().notNull().default('COURSE'),
    createdById: text('created_by_id')
      .notNull()
      .references(() => user.id, { onDelete: 'restrict' }),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at')
      .defaultNow()
      .$onUpdate(() => /* @__PURE__ */ new Date())
      .notNull(),
  },
  (table) => [
    index('material_courseId_idx').on(table.courseId),
    index('material_groupId_idx').on(table.groupId),
  ],
);

export const materialVersion = pgTable(
  'material_version',
  {
    id: text('id')
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    materialId: text('material_id')
      .notNull()
      .references(() => material.id, { onDelete: 'cascade' }),
    version: integer('version').notNull(),
    objectKey: text('object_key').notNull(),
    fileName: text('file_name').notNull(),
    contentType: text('content_type').notNull(),
    size: integer('size').notNull(),
    uploadedById: text('uploaded_by_id')
      .notNull()
      .references(() => user.id, { onDelete: 'restrict' }),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('material_version_material_version_idx').on(table.materialId, table.version),
    uniqueIndex('material_version_objectKey_idx').on(table.objectKey),
    index('material_version_materialId_idx').on(table.materialId),
  ],
);

export type Material = typeof material.$inferSelect;
export type MaterialVersion = typeof materialVersion.$inferSelect;
