import { sql } from 'drizzle-orm';
import {
  boolean,
  index,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  type AnyPgColumn,
} from 'drizzle-orm/pg-core';
import { academicGroup, department } from '../departments/departments.schema.js';
import type { Permission, Role, TeacherStatus, UserStatus } from './auth.constants.js';

export const user = pgTable(
  'user',
  {
    id: text('id').primaryKey(),
    name: text('name').notNull(),
    firstName: text('first_name').notNull().default(''),
    lastName: text('last_name').notNull().default(''),
    email: text('email').notNull().unique(),
    // Student login identifier. Kept as text so leading zeros are preserved.
    registrationNumber: text('registration_number'),
    emailVerified: boolean('email_verified').default(false).notNull(),
    image: text('image'),
    role: text('role').$type<Role>().notNull().default('STUDENT'),
    status: text('status').$type<UserStatus>().notNull().default('ACTIVE'),
    // Teacher-only profile. Non-teacher rows keep the neutral default.
    teacherStatus: text('teacher_status').$type<TeacherStatus>().notNull().default('PERMANENT'),
    grade: text('grade'),
    departmentId: text('department_id').references(() => department.id, {
      onDelete: 'set null',
    }),
    groupId: text('group_id').references(() => academicGroup.id, { onDelete: 'set null' }),
    // Optional TP sub-group (for example "A" / "B") used to filter practical
    // sessions. Null means the student attends every sub-group session.
    subgroup: text('subgroup'),
    supervisorId: text('supervisor_id').references((): AnyPgColumn => user.id, {
      onDelete: 'set null',
    }),
    permissions: text('permissions')
      .array()
      .$type<Permission[]>()
      .notNull()
      .default(sql`'{}'::text[]`),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at')
      .defaultNow()
      .$onUpdate(() => /* @__PURE__ */ new Date())
      .notNull(),
  },
  (table) => [
    index('user_role_idx').on(table.role),
    index('user_departmentId_idx').on(table.departmentId),
    index('user_supervisorId_idx').on(table.supervisorId),
    uniqueIndex('user_registration_number_idx').on(table.registrationNumber),
    // Only one Doyen can exist.
    uniqueIndex('user_single_doyen_idx')
      .on(table.role)
      .where(sql`${table.role} = 'DOYEN'`),
    // One active Chef de département per department.
    uniqueIndex('user_active_chef_department_idx')
      .on(table.departmentId)
      .where(
        sql`${table.role} = 'CHEF_DE_DEPARTEMENT' AND ${table.status} = 'ACTIVE' AND ${table.departmentId} IS NOT NULL`,
      ),
  ],
);

export const session = pgTable(
  'session',
  {
    id: text('id').primaryKey(),
    expiresAt: timestamp('expires_at').notNull(),
    token: text('token').notNull().unique(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at')
      .$onUpdate(() => /* @__PURE__ */ new Date())
      .notNull(),
    ipAddress: text('ip_address'),
    userAgent: text('user_agent'),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
  },
  (table) => [index('session_userId_idx').on(table.userId)],
);

export const account = pgTable(
  'account',
  {
    id: text('id').primaryKey(),
    accountId: text('account_id').notNull(),
    providerId: text('provider_id').notNull(),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    accessToken: text('access_token'),
    refreshToken: text('refresh_token'),
    idToken: text('id_token'),
    accessTokenExpiresAt: timestamp('access_token_expires_at'),
    refreshTokenExpiresAt: timestamp('refresh_token_expires_at'),
    scope: text('scope'),
    password: text('password'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at')
      .$onUpdate(() => /* @__PURE__ */ new Date())
      .notNull(),
  },
  (table) => [index('account_userId_idx').on(table.userId)],
);

export const verification = pgTable(
  'verification',
  {
    id: text('id').primaryKey(),
    identifier: text('identifier').notNull(),
    value: text('value').notNull(),
    expiresAt: timestamp('expires_at').notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at')
      .defaultNow()
      .$onUpdate(() => /* @__PURE__ */ new Date())
      .notNull(),
  },
  (table) => [index('verification_identifier_idx').on(table.identifier)],
);
