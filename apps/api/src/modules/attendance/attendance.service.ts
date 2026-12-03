import { HttpError } from '../../shared/http-error.js';
import type { Actor } from '../auth/auth.actor.js';
import { findSessionById } from '../timetable/timetable.repository.js';
import {
  getAttendanceStats,
  getStudentSummary,
  listGroupStudents,
  listSessionAttendance,
  listStudentAttendance,
  upsertAttendanceRecords,
  type AttendanceStatsFilters,
} from './attendance.repository.js';
import type { AttendanceStatsQuery, SaveAttendanceInput } from './attendance.validation.js';

function ensureSessionDepartment(actor: Actor, departmentId: string): void {
  if (actor.role === 'CHEF_DE_DEPARTEMENT' && actor.departmentId !== departmentId) {
    throw new HttpError(403, 'FORBIDDEN', 'You can only access your own department');
  }
}

export async function getSessionSheet(actor: Actor, sessionId: string) {
  const session = await findSessionById(sessionId);
  if (!session) {
    throw new HttpError(404, 'SESSION_NOT_FOUND', 'Session not found');
  }

  if (actor.role === 'TEACHER') {
    if (session.teacherId !== actor.id) {
      throw new HttpError(403, 'FORBIDDEN', 'You do not teach this session');
    }
  } else if (actor.role === 'CHEF_DE_DEPARTEMENT' || actor.role === 'DOYEN') {
    ensureSessionDepartment(actor, session.departmentId);
  } else {
    throw new HttpError(403, 'FORBIDDEN', 'You cannot access this attendance sheet');
  }

  const [students, records] = await Promise.all([
    listGroupStudents(session.groupId),
    listSessionAttendance(sessionId),
  ]);

  return { session, students, records };
}

export async function saveSessionAttendance(
  actor: Actor,
  sessionId: string,
  input: SaveAttendanceInput,
) {
  const session = await findSessionById(sessionId);
  if (!session) {
    throw new HttpError(404, 'SESSION_NOT_FOUND', 'Session not found');
  }
  if (actor.role !== 'TEACHER' || session.teacherId !== actor.id) {
    throw new HttpError(403, 'FORBIDDEN', 'Only the assigned teacher can edit this sheet');
  }
  if (session.status === 'CANCELLED') {
    throw new HttpError(400, 'SESSION_CANCELLED', 'This session has been cancelled');
  }
  if (session.startsAt.getTime() > Date.now()) {
    throw new HttpError(
      400,
      'SESSION_NOT_STARTED',
      'Attendance cannot be recorded before the session starts',
    );
  }

  const students = await listGroupStudents(session.groupId);
  const allowed = new Set(students.map((student) => student.id));
  const seen = new Set<string>();

  for (const record of input.records) {
    if (!allowed.has(record.studentId)) {
      throw new HttpError(
        400,
        'INVALID_STUDENT',
        'One of the students does not belong to this session group',
      );
    }
    if (seen.has(record.studentId)) {
      throw new HttpError(400, 'DUPLICATE_STUDENT', 'A student appears more than once');
    }
    seen.add(record.studentId);
  }

  await upsertAttendanceRecords({
    sessionId,
    recordedById: actor.id,
    records: input.records,
  });

  return getSessionSheet(actor, sessionId);
}

export async function getMyAttendance(actor: Actor) {
  if (actor.role !== 'STUDENT') {
    throw new HttpError(403, 'FORBIDDEN', 'Only students can read their own attendance');
  }

  const [summary, history] = await Promise.all([
    getStudentSummary(actor.id),
    listStudentAttendance(actor.id),
  ]);

  return {
    summary: summary.map((row) => ({
      ...row,
      rate: row.total > 0 ? Math.round(((row.present + row.late) / row.total) * 100) : 0,
    })),
    history,
  };
}

export async function getStats(actor: Actor, query: AttendanceStatsQuery) {
  const filters: AttendanceStatsFilters = {};

  if (query.from) {
    filters.from = new Date(query.from);
  }
  if (query.to) {
    filters.to = new Date(query.to);
  }
  if (query.groupId) {
    filters.groupId = query.groupId;
  }
  if (query.courseId) {
    filters.courseId = query.courseId;
  }
  if (query.studentId) {
    filters.studentId = query.studentId;
  }

  if (actor.role === 'TEACHER') {
    filters.teacherId = actor.id;
  } else if (actor.role === 'CHEF_DE_DEPARTEMENT') {
    if (!actor.departmentId) {
      throw new HttpError(403, 'FORBIDDEN', 'You are not assigned to a department');
    }
    filters.departmentId = actor.departmentId;
  } else if (actor.role !== 'DOYEN') {
    throw new HttpError(403, 'FORBIDDEN', 'You cannot read attendance statistics');
  }

  const rows = await getAttendanceStats(filters);

  return rows.map((row) => ({
    ...row,
    rate: row.total > 0 ? Math.round(((row.present + row.late) / row.total) * 100) : 0,
  }));
}
