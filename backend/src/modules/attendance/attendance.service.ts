import { randomBytes } from 'node:crypto';
import { HttpError } from '../../shared/http-error.js';
import type { Actor } from '../auth/auth.actor.js';
import { assertDepartmentInActorFaculty, listActorDepartmentIds } from '../departments/faculty-access.service.js';
import {
  findSessionById,
  findSessionByQrToken,
  updateSessionRecord,
} from '../timetable/timetable.repository.js';
import { evaluateAbsenceThreshold } from './absence-alerts.service.js';
import {
  getAttendanceStats,
  getStudentAbsenceRates,
  getStudentSummary,
  listGroupStudents,
  listSessionAttendance,
  listStudentAbsences,
  listStudentAttendance,
  upsertAttendanceRecords,
  type AttendanceStatsFilters,
  type ModuleAbsenceRate,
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
  } else if (actor.role === 'CHEF_DE_DEPARTEMENT') {
    ensureSessionDepartment(actor, session.departmentId);
  } else if (actor.role === 'DOYEN') {
    await assertDepartmentInActorFaculty(actor, session.departmentId);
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

  // The threshold is evaluated immediately after the sheet is saved, using
  // the module's configured percentage.
  for (const record of input.records) {
    await evaluateAbsenceThreshold(record.studentId, session.courseId, sessionId);
  }

  return getSessionSheet(actor, sessionId);
}

function overallRate(rates: ModuleAbsenceRate[]) {
  const total = rates.reduce((sum, row) => sum + row.total, 0);
  const absent = rates.reduce((sum, row) => sum + row.absent, 0);
  const justified = rates.reduce((sum, row) => sum + row.justified, 0);
  return {
    total,
    absent,
    justified,
    rate: total > 0 ? Math.max(0, Math.round(((absent - justified) / total) * 100)) : 0,
  };
}

export async function getMyAttendance(actor: Actor) {
  if (actor.role !== 'STUDENT') {
    throw new HttpError(403, 'FORBIDDEN', 'Only students can read their own attendance');
  }

  const [summary, history, absences, absenceRates] = await Promise.all([
    getStudentSummary(actor.id),
    listStudentAttendance(actor.id),
    listStudentAbsences(actor.id),
    getStudentAbsenceRates(actor.id),
  ]);

  return {
    summary: summary.map((row) => ({
      ...row,
      rate: row.total > 0 ? Math.round(((row.present + row.late) / row.total) * 100) : 0,
    })),
    history,
    absences,
    absenceRates,
    overallAbsenceRate: overallRate(absenceRates),
  };
}

export async function getMyAbsenceRate(actor: Actor) {
  if (actor.role !== 'STUDENT') {
    throw new HttpError(403, 'FORBIDDEN', 'Only students can read their own absence rate');
  }

  const rates = await getStudentAbsenceRates(actor.id);
  return { modules: rates, overall: overallRate(rates) };
}

export async function generateAttendanceQr(actor: Actor, sessionId: string) {
  const session = await findSessionById(sessionId);
  if (!session) {
    throw new HttpError(404, 'SESSION_NOT_FOUND', 'Session not found');
  }
  if (actor.role !== 'TEACHER' || session.teacherId !== actor.id) {
    throw new HttpError(403, 'FORBIDDEN', 'Only the assigned teacher can open this session');
  }
  if (session.status === 'CANCELLED') {
    throw new HttpError(400, 'SESSION_CANCELLED', 'This session has been cancelled');
  }
  if (session.startsAt.getTime() > Date.now() + 15 * 60 * 1000) {
    throw new HttpError(400, 'SESSION_NOT_STARTED', 'This session has not started yet');
  }

  const token = randomBytes(24).toString('hex');
  const expiresAt = new Date(Date.now() + 2 * 60 * 1000);
  await updateSessionRecord(sessionId, { qrToken: token, qrExpiresAt: expiresAt });

  return { token, expiresAt, session };
}

export async function scanAttendanceQr(actor: Actor, token: string) {
  if (actor.role !== 'STUDENT') {
    throw new HttpError(403, 'FORBIDDEN', 'Seuls les étudiants peuvent pointer avec un QR code.');
  }
  if (!actor.groupId) {
    throw new HttpError(
      409,
      'NO_GROUP_ASSIGNED',
      'Votre groupe académique n’est pas encore renseigné.',
    );
  }

  const session = await findSessionByQrToken(token);
  if (!session || !session.qrExpiresAt) {
    throw new HttpError(400, 'INVALID_QR_CODE', 'Ce QR code n’est pas valide.');
  }
  if (session.qrExpiresAt.getTime() <= Date.now()) {
    throw new HttpError(410, 'QR_CODE_EXPIRED', 'Ce QR code a expiré.');
  }
  if (session.status === 'CANCELLED') {
    throw new HttpError(400, 'SESSION_CANCELLED', 'Cette séance a été annulée.');
  }
  if (session.groupId !== actor.groupId) {
    throw new HttpError(403, 'WRONG_GROUP', 'Cette séance n’appartient pas à votre groupe.');
  }
  if (session.startsAt.getTime() > Date.now()) {
    throw new HttpError(400, 'SESSION_NOT_STARTED', 'Cette séance n’a pas encore commencé.');
  }

  await upsertAttendanceRecords({
    sessionId: session.id,
    recordedById: session.teacherId,
    mode: 'QR',
    records: [{ studentId: actor.id, status: 'PRESENT' }],
  });

  await evaluateAbsenceThreshold(actor.id, session.courseId, session.id);

  return {
    sessionId: session.id,
    status: 'PRESENT' as const,
    mode: 'QR' as const,
    recordedAt: new Date(),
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
  } else if (actor.role === 'DOYEN') {
    filters.departmentIds = await listActorDepartmentIds(actor);
  } else {
    throw new HttpError(403, 'FORBIDDEN', 'You cannot read attendance statistics');
  }

  const rows = await getAttendanceStats(filters);

  return rows.map((row) => ({
    ...row,
    rate: row.total > 0 ? Math.round(((row.present + row.late) / row.total) * 100) : 0,
  }));
}
