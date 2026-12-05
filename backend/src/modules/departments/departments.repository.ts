import { and, asc, eq, inArray } from 'drizzle-orm';
import { db } from '../../shared/db.js';
import { user } from '../auth/auth.schema.js';
import { academicGroup, department } from './departments.schema.js';

export type DepartmentSummary = {
  id: string;
  name: string;
  chefId: string | null;
  chefName: string | null;
  groups: AcademicGroupSummary[];
};

export type AcademicGroupSummary = {
  id: string;
  departmentId: string;
  name: string;
  specialization: string | null;
  level: string | null;
  section: string | null;
};

export async function listDepartments(departmentIds?: string[]): Promise<DepartmentSummary[]> {
  if (departmentIds && departmentIds.length === 0) return [];
  const departments = await db
    .select({
      id: department.id,
      name: department.name,
      chefId: user.id,
      chefName: user.name,
    })
    .from(department)
    .leftJoin(
      user,
      and(
        eq(user.departmentId, department.id),
        eq(user.role, 'CHEF_DE_DEPARTEMENT'),
        eq(user.status, 'ACTIVE'),
      ),
    )
    .where(departmentIds ? inArray(department.id, departmentIds) : undefined)
    .orderBy(asc(department.name));

  const groups = await db
    .select({
      id: academicGroup.id,
      departmentId: academicGroup.departmentId,
      name: academicGroup.name,
      specialization: academicGroup.specialization,
      level: academicGroup.level,
      section: academicGroup.section,
    })
    .from(academicGroup)
    .where(departmentIds ? inArray(academicGroup.departmentId, departmentIds) : undefined)
    .orderBy(asc(academicGroup.name));

  return departments.map((entry) => ({
    ...entry,
    groups: groups.filter((group) => group.departmentId === entry.id),
  }));
}

export async function findDepartmentById(id: string) {
  const rows = await db.select().from(department).where(eq(department.id, id)).limit(1);
  return rows[0];
}

export async function findDepartmentByName(name: string) {
  const rows = await db.select().from(department).where(eq(department.name, name)).limit(1);
  return rows[0];
}

export async function createDepartment(name: string, facultyId: string) {
  const rows = await db.insert(department).values({ name, facultyId }).returning();
  return rows[0];
}

export async function findGroupById(id: string) {
  const rows = await db.select().from(academicGroup).where(eq(academicGroup.id, id)).limit(1);
  return rows[0];
}

export async function createAcademicGroup(
  departmentId: string,
  name: string,
  details: { specialization?: string; level?: string; section?: string } = {},
) {
  const rows = await db
    .insert(academicGroup)
    .values({
      departmentId,
      name,
      specialization: details.specialization || null,
      level: details.level || null,
      section: details.section || null,
    })
    .returning();
  return rows[0];
}
