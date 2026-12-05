import { and, eq } from 'drizzle-orm';
import { db } from '../../shared/db.js';
import { HttpError } from '../../shared/http-error.js';
import type { Actor } from '../auth/auth.actor.js';
import { department, faculty } from './departments.schema.js';

export async function requireActorFacultyId(actor: Actor): Promise<string> {
  if (actor.role !== 'DOYEN' || !actor.facultyId) {
    throw new HttpError(403, 'FACULTY_NOT_ASSIGNED', 'No faculty is assigned to this Dean account');
  }
  const [assignedFaculty] = await db
    .select({ id: faculty.id })
    .from(faculty)
    .where(eq(faculty.id, actor.facultyId))
    .limit(1);
  if (!assignedFaculty) {
    throw new HttpError(403, 'FACULTY_NOT_ASSIGNED', 'The assigned faculty does not exist');
  }
  return assignedFaculty.id;
}

export async function listActorDepartmentIds(actor: Actor): Promise<string[]> {
  if (actor.role === 'CHEF_DE_DEPARTEMENT') {
    if (!actor.departmentId) {
      throw new HttpError(403, 'FORBIDDEN', 'You are not assigned to a department');
    }
    return [actor.departmentId];
  }
  const facultyId = await requireActorFacultyId(actor);
  const rows = await db
    .select({ id: department.id })
    .from(department)
    .where(eq(department.facultyId, facultyId));
  return rows.map((row) => row.id);
}

export async function assertDepartmentInActorFaculty(
  actor: Actor,
  departmentId: string,
): Promise<void> {
  if (actor.role === 'CHEF_DE_DEPARTEMENT') {
    if (!actor.departmentId || actor.departmentId !== departmentId) {
      throw new HttpError(403, 'FORBIDDEN', 'You can only access your own department');
    }
    return;
  }

  const facultyId = await requireActorFacultyId(actor);
  const [entry] = await db
    .select({ id: department.id })
    .from(department)
    .where(and(eq(department.id, departmentId), eq(department.facultyId, facultyId)))
    .limit(1);
  if (!entry) {
    throw new HttpError(403, 'FORBIDDEN', 'This department is outside your faculty');
  }
}
