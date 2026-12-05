import { index, integer, jsonb, pgTable, text, timestamp, uniqueIndex } from 'drizzle-orm/pg-core';
import type { Semester, SessionType } from '../auth/auth.constants.js';
import { user } from '../auth/auth.schema.js';
import { academicGroup, department } from '../departments/departments.schema.js';
import { course } from '../timetable/timetable.schema.js';

export const CAMPAIGN_STATUSES = ['DRAFT', 'OPEN', 'CLOSED'] as const;
export type CampaignStatus = (typeof CAMPAIGN_STATUSES)[number];

export const ASSIGNMENT_ORIGINS = ['PREFERENCE', 'DIRECT', 'REPLACEMENT', 'MAKEUP'] as const;
export type AssignmentOrigin = (typeof ASSIGNMENT_ORIGINS)[number];

export const ASSIGNMENT_STATUSES = ['PROPOSED', 'VALIDATED'] as const;
export type AssignmentStatus = (typeof ASSIGNMENT_STATUSES)[number];

// M0: one preference campaign per department and semester. The PDF does not
// forbid reopening, so several rows may exist for the same semester over time.
export const teachingCampaign = pgTable(
  'teaching_campaign',
  {
    id: text('id')
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    departmentId: text('department_id')
      .notNull()
      .references(() => department.id, { onDelete: 'cascade' }),
    semester: text('semester').$type<Semester>().notNull(),
    label: text('label'),
    opensAt: timestamp('opens_at', { withTimezone: true }).notNull(),
    closesAt: timestamp('closes_at', { withTimezone: true }).notNull(),
    status: text('status').$type<CampaignStatus>().notNull().default('DRAFT'),
    // V-01: the opening notification is sent once, when the campaign opens.
    openedNotifiedAt: timestamp('opened_notified_at', { withTimezone: true }),
    // RG-17: reminder is sent once, this timestamp prevents duplicates.
    reminderSentAt: timestamp('reminder_sent_at', { withTimezone: true }),
    createdById: text('created_by_id').references(() => user.id, { onDelete: 'set null' }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index('teaching_campaign_department_idx').on(table.departmentId),
    index('teaching_campaign_status_idx').on(table.status),
  ],
);

// V-01: needs to cover, expressed for each subject and session type.
export const teachingNeed = pgTable(
  'teaching_need',
  {
    id: text('id')
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    campaignId: text('campaign_id')
      .notNull()
      .references(() => teachingCampaign.id, { onDelete: 'cascade' }),
    courseId: text('course_id')
      .notNull()
      .references(() => course.id, { onDelete: 'cascade' }),
    groupId: text('group_id').references(() => academicGroup.id, { onDelete: 'cascade' }),
    sessionType: text('session_type').$type<SessionType>().notNull(),
    expectedCount: integer('expected_count').notNull().default(1),
  },
  (table) => [
    index('teaching_need_campaign_idx').on(table.campaignId),
    uniqueIndex('teaching_need_unique_idx').on(
      table.campaignId,
      table.courseId,
      table.groupId,
      table.sessionType,
    ),
  ],
);

export const teachingPreference = pgTable(
  'teaching_preference',
  {
    id: text('id')
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    campaignId: text('campaign_id')
      .notNull()
      .references(() => teachingCampaign.id, { onDelete: 'cascade' }),
    teacherId: text('teacher_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    submittedAt: timestamp('submitted_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('teaching_preference_campaign_teacher_idx').on(table.campaignId, table.teacherId),
    index('teaching_preference_teacher_idx').on(table.teacherId),
  ],
);

export const teachingPreferenceChoice = pgTable(
  'teaching_preference_choice',
  {
    id: text('id')
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    preferenceId: text('preference_id')
      .notNull()
      .references(() => teachingPreference.id, { onDelete: 'cascade' }),
    rank: integer('rank').notNull(),
    courseId: text('course_id')
      .notNull()
      .references(() => course.id, { onDelete: 'cascade' }),
    specialization: text('specialization').notNull(),
    level: text('level').notNull(),
    sessionType: text('session_type').$type<SessionType>().notNull(),
    preferredSlots: jsonb('preferred_slots').$type<string[]>().notNull().default([]),
    unavailableSlots: jsonb('unavailable_slots').$type<string[]>().notNull().default([]),
    remarks: text('remarks'),
  },
  (table) => [
    uniqueIndex('teaching_preference_choice_rank_idx').on(table.preferenceId, table.rank),
    index('teaching_preference_choice_course_idx').on(table.courseId),
  ],
);

// Definitive assignment after N1 validation. Workload (RG-15) is computed from
// VALIDATED rows. Replacement/make-up origins let bonus sessions count too.
export const teachingAssignment = pgTable(
  'teaching_assignment',
  {
    id: text('id')
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    campaignId: text('campaign_id').references(() => teachingCampaign.id, {
      onDelete: 'set null',
    }),
    teacherId: text('teacher_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    courseId: text('course_id')
      .notNull()
      .references(() => course.id, { onDelete: 'cascade' }),
    groupId: text('group_id')
      .notNull()
      .references(() => academicGroup.id, { onDelete: 'cascade' }),
    departmentId: text('department_id')
      .notNull()
      .references(() => department.id, { onDelete: 'cascade' }),
    sessionType: text('session_type').$type<SessionType>().notNull(),
    origin: text('origin').$type<AssignmentOrigin>().notNull().default('PREFERENCE'),
    status: text('status').$type<AssignmentStatus>().notNull().default('PROPOSED'),
    // Linked bonus session (replacement or make-up), when applicable.
    sessionId: text('session_id'),
    createdById: text('created_by_id').references(() => user.id, { onDelete: 'set null' }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index('teaching_assignment_teacher_idx').on(table.teacherId),
    index('teaching_assignment_department_idx').on(table.departmentId),
    index('teaching_assignment_campaign_idx').on(table.campaignId),
    uniqueIndex('teaching_assignment_session_idx').on(table.sessionId),
  ],
);

export type TeachingCampaign = typeof teachingCampaign.$inferSelect;
export type TeachingPreference = typeof teachingPreference.$inferSelect;
export type TeachingPreferenceChoice = typeof teachingPreferenceChoice.$inferSelect;
export type TeachingAssignment = typeof teachingAssignment.$inferSelect;
