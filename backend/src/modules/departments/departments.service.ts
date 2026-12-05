import { HttpError } from '../../shared/http-error.js';
import { isUniqueViolation } from '../../shared/db-errors.js';
import { recordAudit } from '../audit/audit.repository.js';
import type { Actor } from '../auth/auth.actor.js';
import {
  assertDepartmentInActorFaculty,
  listActorDepartmentIds,
  requireActorFacultyId,
} from './faculty-access.service.js';
import {
  createAcademicGroup,
  createDepartment,
  findDepartmentById,
  findDepartmentByName,
  listDepartments,
  type DepartmentSummary,
} from './departments.repository.js';

export async function getDepartments(actor: Actor): Promise<DepartmentSummary[]> {
  if (actor.role === 'DOYEN') {
    return listDepartments(await listActorDepartmentIds(actor));
  }

  if (actor.role === 'CHEF_DE_DEPARTEMENT' && actor.departmentId) {
    return listDepartments([actor.departmentId]);
  }

  throw new HttpError(403, 'FORBIDDEN', 'You do not have access to departments');
}

export async function addDepartment(actor: Actor, name: string): Promise<DepartmentSummary> {
  if (actor.role !== 'DOYEN') {
    throw new HttpError(403, 'FORBIDDEN', 'Only a Dean can create a department');
  }

  const facultyId = await requireActorFacultyId(actor);

  if (await findDepartmentByName(name)) {
    throw new HttpError(409, 'DEPARTMENT_EXISTS', 'A department with this name already exists');
  }

  let created;
  try {
    created = await createDepartment(name, facultyId);
  } catch (error) {
    if (isUniqueViolation(error)) {
      throw new HttpError(409, 'DEPARTMENT_EXISTS', 'A department with this name already exists');
    }
    throw error;
  }

  await recordAudit({
    actorId: actor.id,
    action: 'DEPARTMENT_CREATED',
    details: { departmentId: created.id, name: created.name },
  });

  return {
    id: created.id,
    name: created.name,
    chefId: null,
    chefName: null,
    groups: [],
  };
}

export async function addGroup(
  actor: Actor,
  departmentId: string,
  input: { name: string; specialization?: string; level?: string; section?: string },
): Promise<{
  id: string;
  departmentId: string;
  name: string;
  specialization: string | null;
  level: string | null;
  section: string | null;
}> {
  if (actor.role !== 'DOYEN' && actor.role !== 'CHEF_DE_DEPARTEMENT') {
    throw new HttpError(403, 'FORBIDDEN', 'You cannot manage academic groups');
  }

  if (actor.role === 'CHEF_DE_DEPARTEMENT' || actor.role === 'DOYEN') {
    await assertDepartmentInActorFaculty(actor, departmentId);
  }

  if (!(await findDepartmentById(departmentId))) {
    throw new HttpError(404, 'DEPARTMENT_NOT_FOUND', 'Department not found');
  }

  let created;
  try {
    created = await createAcademicGroup(departmentId, input.name, input);
  } catch (error) {
    if (isUniqueViolation(error)) {
      throw new HttpError(409, 'GROUP_EXISTS', 'A group with this name already exists');
    }
    throw error;
  }

  await recordAudit({
    actorId: actor.id,
    action: 'ACADEMIC_GROUP_CREATED',
    details: { departmentId, groupId: created.id, name: created.name },
  });

  return {
    id: created.id,
    departmentId: created.departmentId,
    name: created.name,
    specialization: created.specialization,
    level: created.level,
    section: created.section,
  };
}
