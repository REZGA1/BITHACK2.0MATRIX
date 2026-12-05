import { and, asc, eq, ilike, inArray, ne, or, sql, type SQL } from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';
import { hashPassword } from 'better-auth/crypto';
import { db } from '../../shared/db.js';
import { account, user } from '../auth/auth.schema.js';
import type { Permission, Role, UserStatus } from '../auth/auth.constants.js';
import { academicGroup, department } from '../departments/departments.schema.js';

export type UserProfile = {
  id: string;
  name: string;
  firstName: string;
  lastName: string;
  email: string;
  registrationNumber: string | null;
  image: string | null;
  role: Role;
  status: UserStatus;
  departmentId: string | null;
  facultyId: string | null;
  departmentName: string | null;
  groupId: string | null;
  groupName: string | null;
  specialization: string | null;
  level: string | null;
  section: string | null;
  supervisorId: string | null;
  supervisorName: string | null;
  permissions: Permission[];
  createdAt: Date;
};

export type UserFilters = {
  role?: Role;
  status?: UserStatus;
  departmentId?: string;
  departmentIds?: string[];
  search?: string;
};

export type CreateUserRecord = {
  firstName: string;
  lastName: string;
  email: string;
  password: string;
  registrationNumber?: string | null;
  role: Role;
  status: UserStatus;
  departmentId: string | null;
  groupId: string | null;
  supervisorId: string | null;
  permissions: Permission[];
};

export type UpdateUserRecord = Partial<
  Pick<
    UserProfile,
    | 'firstName'
    | 'lastName'
    | 'registrationNumber'
    | 'role'
    | 'status'
    | 'departmentId'
    | 'groupId'
    | 'supervisorId'
    | 'permissions'
  >
>;

const supervisor = alias(user, 'supervisor_user');

const profileSelection = {
  id: user.id,
  name: user.name,
  firstName: user.firstName,
  lastName: user.lastName,
  email: user.email,
  registrationNumber: user.registrationNumber,
  image: user.image,
  role: user.role,
  status: user.status,
  departmentId: user.departmentId,
  facultyId: user.facultyId,
  departmentName: department.name,
  groupId: user.groupId,
  groupName: academicGroup.name,
  specialization: academicGroup.specialization,
  level: academicGroup.level,
  section: academicGroup.section,
  supervisorId: user.supervisorId,
  supervisorName: supervisor.name,
  permissions: user.permissions,
  createdAt: user.createdAt,
};

function profileQuery() {
  return db
    .select(profileSelection)
    .from(user)
    .leftJoin(department, eq(user.departmentId, department.id))
    .leftJoin(academicGroup, eq(user.groupId, academicGroup.id))
    .leftJoin(supervisor, eq(user.supervisorId, supervisor.id));
}

export async function findUserById(id: string): Promise<UserProfile | undefined> {
  const rows = await profileQuery().where(eq(user.id, id)).limit(1);
  return rows[0];
}

export async function listUsers(filters: UserFilters): Promise<UserProfile[]> {
  if (filters.departmentIds && filters.departmentIds.length === 0) return [];
  const conditions: SQL[] = [];

  if (filters.role) {
    conditions.push(eq(user.role, filters.role));
  }
  if (filters.status) {
    conditions.push(eq(user.status, filters.status));
  }
  if (filters.departmentId) {
    conditions.push(eq(user.departmentId, filters.departmentId));
  }
  if (filters.departmentIds) {
    conditions.push(inArray(user.departmentId, filters.departmentIds));
  }
  if (filters.search) {
    const term = `%${filters.search}%`;
    const searchCondition = or(
      ilike(user.name, term),
      ilike(user.firstName, term),
      ilike(user.lastName, term),
      ilike(user.email, term),
    );
    if (searchCondition) {
      conditions.push(searchCondition);
    }
  }

  return profileQuery()
    .where(conditions.length > 0 ? and(...conditions) : undefined)
    .orderBy(asc(user.lastName), asc(user.firstName));
}

export async function emailExists(email: string): Promise<boolean> {
  const rows = await db.select({ id: user.id }).from(user).where(eq(user.email, email)).limit(1);
  return rows.length > 0;
}

export async function registrationNumberExists(registrationNumber: string): Promise<boolean> {
  const rows = await db
    .select({ id: user.id })
    .from(user)
    .where(eq(user.registrationNumber, registrationNumber))
    .limit(1);
  return rows.length > 0;
}

export async function createUserWithPassword(input: CreateUserRecord): Promise<UserProfile> {
  const userId = crypto.randomUUID();
  const passwordHash = await hashPassword(input.password);

  await db.transaction(async (tx) => {
    await tx.insert(user).values({
      id: userId,
      name: `${input.firstName} ${input.lastName}`,
      firstName: input.firstName,
      lastName: input.lastName,
      email: input.email,
      registrationNumber: input.registrationNumber ?? null,
      role: input.role,
      status: input.status,
      departmentId: input.departmentId,
      groupId: input.groupId,
      supervisorId: input.supervisorId,
      permissions: input.permissions,
    });

    await tx.insert(account).values({
      id: crypto.randomUUID(),
      accountId: userId,
      providerId: 'credential',
      userId,
      password: passwordHash,
      updatedAt: new Date(),
    });
  });

  const created = await findUserById(userId);
  if (!created) {
    throw new Error('Created user could not be read');
  }
  return created;
}

export async function updateUser(
  id: string,
  patch: UpdateUserRecord,
): Promise<UserProfile | undefined> {
  const values: Partial<typeof user.$inferInsert> = {
    ...patch,
    updatedAt: new Date(),
  };

  if (patch.firstName !== undefined || patch.lastName !== undefined) {
    const current = await db
      .select({ firstName: user.firstName, lastName: user.lastName })
      .from(user)
      .where(eq(user.id, id))
      .limit(1);

    const firstName = patch.firstName ?? current[0]?.firstName ?? '';
    const lastName = patch.lastName ?? current[0]?.lastName ?? '';
    values.name = `${firstName} ${lastName}`.trim();
  }

  const rows = await db.update(user).set(values).where(eq(user.id, id)).returning({ id: user.id });
  if (rows.length === 0) {
    return undefined;
  }

  return findUserById(id);
}

export async function deleteUser(id: string): Promise<boolean> {
  const rows = await db.delete(user).where(eq(user.id, id)).returning({ id: user.id });
  return rows.length > 0;
}

export async function findActiveChefForDepartment(
  departmentId: string,
  excludeUserId?: string,
): Promise<UserProfile | undefined> {
  const conditions: SQL[] = [
    eq(user.departmentId, departmentId),
    eq(user.role, 'CHEF_DE_DEPARTEMENT'),
    eq(user.status, 'ACTIVE'),
  ];
  if (excludeUserId) {
    conditions.push(ne(user.id, excludeUserId));
  }

  const rows = await profileQuery()
    .where(and(...conditions))
    .limit(1);
  return rows[0];
}

export async function countStaffSupervisedBy(supervisorId: string): Promise<number> {
  const rows = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(user)
    .where(and(eq(user.supervisorId, supervisorId), eq(user.role, 'STAFF')));

  return rows[0]?.count ?? 0;
}
