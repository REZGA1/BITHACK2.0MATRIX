
import { sql } from 'drizzle-orm';
import {
  index,
  integer,
  jsonb,
  pgTable,
  real,
  text,
  timestamp,
  uniqueIndex,
} from 'drizzle-orm/pg-core';
import { user } from '../auth/auth.schema.js';
import { department, academicGroup } from '../departments/departments.schema.js';
import { course } from '../timetable/timetable.schema.js';

export const preferenceCampaign = pgTable(
  'preference_campaign',
  {
    id: text('id')
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    departmentId: text('department_id')
      .notNull()
      .references(() => department.id, { onDelete: 'cascade' }),
    semester: text('semester').notNull(),
    title: text('title').notNull(),
    startsAt: timestamp('starts_at', { withTimezone: true }).notNull(),
    closesAt: timestamp('closes_at', { withTimezone: true }).notNull(),
    status: text('status')
      .$type<'DRAFT' | 'OPEN' | 'CLOSED' | 'VALIDATED'>()
      .notNull()
      .default('DRAFT'),
    openedAt: timestamp('opened_at', { withTimezone: true }),
    closedAt: timestamp('closed_at', { withTimezone: true }),
    validatedAt: timestamp('validated_at', { withTimezone: true }),
    createdById: text('created_by_id')
      .notNull()
      .references(() => user.id),
    createdAt: timestamp('created_at', { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    index('preference_campaign_department_idx').on(table.departmentId),
    index('preference_campaign_status_idx').on(table.status),
  ],
);

export const teachingNeed = pgTable(
  'teaching_need',
  {
    id: text('id')
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    campaignId: text('campaign_id')
      .notNull()
      .references(() => preferenceCampaign.id, { onDelete: 'cascade' }),
    departmentId: text('department_id')
      .notNull()
      .references(() => department.id, { onDelete: 'cascade' }),
    courseId: text('course_id')
      .notNull()
      .references(() => course.id),
    sessionType: text('session_type')
      .$type<'LECTURE' | 'TUTORIAL' | 'PRACTICAL'>()
      .notNull(),
    specialization: text('specialization').notNull(),
    level: text('level').notNull(),
    section: text('section').notNull(),
    groupId: text('group_id').references(() => academicGroup.id, {
      onDelete: 'set null',
    }),
    quantity: integer('quantity').notNull().default(1),
    notes: text('notes'),
    createdAt: timestamp('created_at', { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    index('teaching_need_campaign_idx').on(table.campaignId),
    index('teaching_need_department_idx').on(table.departmentId),
  ],
);

export const teacherWorkloadProfile = pgTable(
  'teacher_workload_profile',
  {
    id: text('id')
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    departmentId: text('department_id')
      .notNull()
      .references(() => department.id, { onDelete: 'cascade' }),
    teacherId: text('teacher_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    grade: text('grade').notNull(),
    employmentType: text('employment_type')
      .$type<'PERMANENT' | 'SUBSTITUTE'>()
      .notNull()
      .default('PERMANENT'),
    referenceHours: real('reference_hours'),
    createdAt: timestamp('created_at', { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    uniqueIndex('teacher_workload_profile_department_teacher_unique').on(
      table.departmentId,
      table.teacherId,
    ),
  ],
);

export const departmentWorkloadSettings = pgTable(
  'department_workload_settings',
  {
    id: text('id')
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    departmentId: text('department_id')
      .notNull()
      .references(() => department.id, { onDelete: 'cascade' })
      .unique(),
    tdWeight: real('td_weight'),
    tpWeight: real('tp_weight'),
    sessionDurationHours: real('session_duration_hours')
      .notNull()
      .default(1.5),
    updatedById: text('updated_by_id')
      .notNull()
      .references(() => user.id),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
);

export const teacherPreference = pgTable(
  'teacher_preference',
  {
    id: text('id')
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    campaignId: text('campaign_id')
      .notNull()
      .references(() => preferenceCampaign.id, { onDelete: 'cascade' }),
    teacherId: text('teacher_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    courseId: text('course_id')
      .notNull()
      .references(() => course.id),
    sessionType: text('session_type')
      .$type<'LECTURE' | 'TUTORIAL' | 'PRACTICAL'>()
      .notNull(),
    specialization: text('specialization').notNull(),
    level: text('level').notNull(),
    rank: integer('rank').notNull(),
    preferredSlots: jsonb('preferred_slots')
      .$type<string[]>()
      .notNull()
      .default(sql`'[]'::jsonb`),
    unavailableSlots: jsonb('unavailable_slots')
      .$type<string[]>()
      .notNull()
      .default(sql`'[]'::jsonb`),
    remarks: text('remarks'),
    createdAt: timestamp('created_at', { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    uniqueIndex('teacher_preference_campaign_teacher_rank_unique').on(
      table.campaignId,
      table.teacherId,
      table.rank,
    ),
    index('teacher_preference_campaign_idx').on(table.campaignId),
  ],
);

export const workloadAllocation = pgTable(
  'workload_allocation',
  {
    id: text('id')
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    campaignId: text('campaign_id')
      .notNull()
      .references(() => preferenceCampaign.id, { onDelete: 'cascade' }),
    needId: text('need_id')
      .notNull()
      .references(() => teachingNeed.id, { onDelete: 'cascade' }),
    teacherId: text('teacher_id')
      .notNull()
      .references(() => user.id),
    assignedCount: integer('assigned_count').notNull().default(1),
    isSubstitute: text('is_substitute')
      .$type<'true' | 'false'>()
      .notNull()
      .default('false'),
    status: text('status')
      .$type<'DRAFT' | 'VALIDATED'>()
      .notNull()
      .default('DRAFT'),
    assignedById: text('assigned_by_id')
      .notNull()
      .references(() => user.id),
    validatedAt: timestamp('validated_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    uniqueIndex('workload_allocation_need_teacher_unique').on(
      table.needId,
      table.teacherId,
    ),
    index('workload_allocation_campaign_idx').on(table.campaignId),
  ],
);

export type PreferenceCampaign = typeof preferenceCampaign.$inferSelect;
export type TeachingNeed = typeof teachingNeed.$inferSelect;
export type TeacherWorkloadProfile = typeof teacherWorkloadProfile.$inferSelect;
export type DepartmentWorkloadSettings =
  typeof departmentWorkloadSettings.$inferSelect;
export type TeacherPreference = typeof teacherPreference.$inferSelect;
export type WorkloadAllocation = typeof workloadAllocation.$inferSelect;
