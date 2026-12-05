import { HttpError } from '../../shared/http-error.js';
import type { Actor } from '../auth/auth.actor.js';
import { listActorDepartmentIds } from '../departments/faculty-access.service.js';
import { listGrades, listGradesForStudent } from './grades.repository.js';
import type { ListGradesQuery } from './grades.validation.js';

function normalizeGrade(grade: string): number {
  return Math.round(Number(grade) * 100) / 100;
}

export async function getMyGrades(actor: Actor) {
  if (actor.role !== 'STUDENT') {
    throw new HttpError(403, 'FORBIDDEN', 'Only students can read their own results');
  }

  const rows = await listGradesForStudent(actor.id);
  return rows.map((row) => ({ ...row, grade: normalizeGrade(row.grade) }));
}

export async function getGrades(actor: Actor, query: ListGradesQuery) {
  if (actor.role !== 'DOYEN' && actor.role !== 'CHEF_DE_DEPARTEMENT') {
    throw new HttpError(403, 'FORBIDDEN', 'You cannot read department results');
  }
  if (actor.role === 'CHEF_DE_DEPARTEMENT' && !actor.departmentId) {
    throw new HttpError(403, 'FORBIDDEN', 'You are not assigned to a department');
  }

  const departmentIds = actor.role === 'DOYEN' ? await listActorDepartmentIds(actor) : undefined;
  const rows = await listGrades({
    departmentId:
      actor.role === 'CHEF_DE_DEPARTEMENT' ? (actor.departmentId ?? undefined) : undefined,
    departmentIds,
    groupId: query.groupId,
    studentId: query.studentId,
    courseCode: query.courseCode,
    semester: query.semester,
  });

  return rows.map((row) => ({ ...row, grade: normalizeGrade(row.grade) }));
}
