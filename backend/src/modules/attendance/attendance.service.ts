import { randomBytes } from 'node:crypto';
import { HttpError } from '../../shared/http-error.js';
import type { Actor } from '../auth/auth.actor.js';
import { evaluateDebtEligibility } from '../debts/debts.service.js';
import { justificationDeadline } from '../justifications/justifications.service.js';
import {
  findSessionById,
  findSessionByQrToken,
  updateSessionRecord,
} from '../timetable/timetable.repository.js';
import { evaluateAbsenceThreshold } from './absence-alerts.service.js';
import {
  createAttendanceIfAbsent,
  getAttendanceStats,
  getStudentAbsenceRates,
  getStudentSummary,
  listSessionAttendance,
  listSessionStudents,
  listStudentAbsenceAlerts,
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

function isSessionTeacher(
  actor: Actor,
  session: { teacherId: string; replacementTeacherId: string | null },
) {
  return actor.id === session.teacherId || actor.id === session.replacementTeacherId;
}

function attendanceDeadline(startsAt: Date, endsAt: Date): Date {
  return new Date(Math.min(startsAt.getTime() + 15 * 60 * 1000, endsAt.getTime()));
}

export async function getSessionSheet(actor: Actor, sessionId: string) {
  const session = await findSessionById(sessionId);
  if (!session) {
    throw new HttpError(404, 'SESSION_NOT_FOUND', 'Session not found');
  }

  if (actor.role === 'TEACHER') {
    if (!isSessionTeacher(actor, session)) {
      throw new HttpError(403, 'FORBIDDEN', 'You do not teach this session');
    }
  } else if (actor.role === 'CHEF_DE_DEPARTEMENT' || actor.role === 'DOYEN') {
    ensureSessionDepartment(actor, session.departmentId);
  } else {
    throw new HttpError(403, 'FORBIDDEN', 'You cannot access this attendance sheet');
  }

  const [students, records] = await Promise.all([
    listSessionStudents(sessionId),
    listSessionAttendance(sessionId),
  ]);

  return {
    session,
    students,
    records,
    attendanceDeadline: attendanceDeadline(session.startsAt, session.endsAt),
  };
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
  if (actor.role !== 'TEACHER' || !isSessionTeacher(actor, session)) {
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

  const students = await listSessionStudents(sessionId);
  const allowed = new Set(students.map((student) => student.id));
  const seen = new Set<string>();

  for (const record of input.records) {
    if (!allowed.has(record.studentId)) {
      throw new HttpError(
        400,
        'INVALID_STUDENT',
        'One of the students does not belong to this session',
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

  for (const record of input.records) {
    await evaluateAbsenceThreshold(record.studentId, session.courseId, sessionId);
  }

  return getSessionSheet(actor, sessionId);
}

function overallRate(rates: ModuleAbsenceRate[]) {
  const total = rates.reduce((sum, row) => sum + row.countedTotal, 0);
  const absent = rates.reduce((sum, row) => sum + row.countedAbsences, 0);
  const justified = rates.reduce((sum, row) => sum + row.justified, 0);
  const rawTotal = rates.reduce((sum, row) => sum + row.total, 0);
  const rawAbsent = rates.reduce((sum, row) => sum + row.absent, 0);
  return {
    total,
    absent,
    justified,
    rawTotal,
    rawAbsent,
    rate: total > 0 ? Math.max(0, Math.round((absent / total) * 100)) : 0,
  };
}

export async function getMyAttendance(actor: Actor) {
  if (actor.role !== 'STUDENT') {
    throw new HttpError(403, 'FORBIDDEN', 'Only students can read their own attendance');
  }

  const [summary, history, absences, absenceRates, alerts] = await Promise.all([
    getStudentSummary(actor.id),
    listStudentAttendance(actor.id),
    listStudentAbsences(actor.id),
    getStudentAbsenceRates(actor.id),
    listStudentAbsenceAlerts(actor.id),
  ]);

  const withDeadline = <T extends { startsAt: Date }>(rows: T[]) =>
    rows.map((row) => ({
      ...row,
      justificationDeadline: justificationDeadline(row.startsAt),
    }));

  return {
    summary: summary.map((row) => ({
      ...row,
      rate: row.total > 0 ? Math.round(((row.present + row.late) / row.total) * 100) : 0,
    })),
    history: withDeadline(history),
    absences: withDeadline(absences),
    absenceRates,
    overallAbsenceRate: overallRate(absenceRates),
    alerts,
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
  if (actor.role !== 'TEACHER' || !isSessionTeacher(actor, session)) {
    throw new HttpError(403, 'FORBIDDEN', 'Only the assigned teacher can open this session');
  }
  if (!session.isPublished) {
    throw new HttpError(409, 'SESSION_NOT_PUBLISHED', 'This session is not published yet');
  }
  if (session.status === 'CANCELLED') {
    throw new HttpError(400, 'SESSION_CANCELLED', 'This session has been cancelled');
  }

  const now = new Date();
  if (now.getTime() < session.startsAt.getTime()) {
    throw new HttpError(400, 'SESSION_NOT_STARTED', 'This session has not started yet');
  }
  if (session.attendanceClosedAt) {
    throw new HttpError(409, 'ATTENDANCE_CLOSED', 'Attendance is already closed');
  }
  const closesAt = attendanceDeadline(session.startsAt, session.endsAt);
  if (now.getTime() > closesAt.getTime()) {
    throw new HttpError(
      409,
      'ATTENDANCE_CLOSED',
      'Attendance closes 15 minutes after the session starts',
    );
  }

  // The QR code is renewed every 20 seconds. The Student must scan before the
  // token expires; the session window is independently enforced on scan.
  const token = randomBytes(24).toString('hex');
  const expiresAt = new Date(Date.now() + 20 * 1000);
  await updateSessionRecord(sessionId, {
    qrToken: token,
    qrExpiresAt: expiresAt,
    attendanceOpenedAt: session.attendanceOpenedAt ?? now,
  });

  return {
    token,
    expiresAt,
    attendanceOpenedAt: session.attendanceOpenedAt ?? now,
    attendanceClosesAt: closesAt,
    session,
  };
}

export async function closeAttendance(actor: Actor, sessionId: string) {
  const session = await findSessionById(sessionId);
  if (!session) {
    throw new HttpError(404, 'SESSION_NOT_FOUND', 'Session not found');
  }
  if (actor.role !== 'TEACHER' || !isSessionTeacher(actor, session)) {
    throw new HttpError(403, 'FORBIDDEN', 'Only the assigned teacher can close this session');
  }

  const closedAt = new Date();
  await updateSessionRecord(sessionId, {
    attendanceClosedAt: closedAt,
    qrToken: null,
    qrExpiresAt: null,
  });
  return { closedAt };
}

export async function scanAttendanceQr(actor: Actor, token: string) {
  if (actor.role !== 'STUDENT') {
    throw new HttpError(403, 'FORBIDDEN', 'Seuls les étudiants peuvent pointer avec un QR code.');
  }

  const session = await findSessionByQrToken(token);
  if (!session || !session.qrExpiresAt) {
    throw new HttpError(400, 'INVALID_QR_CODE', 'Ce QR code n’est pas valide.');
  }
  if (session.qrExpiresAt.getTime() <= Date.now()) {
    throw new HttpError(410, 'QR_CODE_EXPIRED', 'Ce QR code a expiré.');
  }
  if (!session.isPublished) {
    throw new HttpError(409, 'SESSION_NOT_PUBLISHED', 'Cette séance n’est pas publiée.');
  }
  if (session.status === 'CANCELLED') {
    throw new HttpError(400, 'SESSION_CANCELLED', 'Cette séance a été annulée.');
  }
  if (session.teacherAbsencePresumedAt) {
    throw new HttpError(
      409,
      'TEACHER_PRESUMED_ABSENT',
      'Cette séance est marquée avec un enseignant présumé absent.',
    );
  }
  if (!session.attendanceOpenedAt) {
    throw new HttpError(409, 'ATTENDANCE_NOT_OPEN', 'La feuille de présence n’est pas ouverte.');
  }
  if (session.attendanceClosedAt) {
    throw new HttpError(409, 'ATTENDANCE_CLOSED', 'La feuille de présence est fermée.');
  }

  const now = Date.now();
  if (session.startsAt.getTime() > now) {
    throw new HttpError(400, 'SESSION_NOT_STARTED', 'Cette séance n’a pas encore commencé.');
  }
  const closesAt = attendanceDeadline(session.startsAt, session.endsAt);
  if (now > closesAt.getTime()) {
    throw new HttpError(
      409,
      'ATTENDANCE_CLOSED',
      'Le pointage est fermé 15 minutes après le début de la séance.',
    );
  }

  const eligibility = await evaluateDebtEligibility(actor, session);
  if (!eligibility.allowed) {
    const status =
      eligibility.code === 'NOT_ENROLLED'
        ? 403
        : eligibility.code === 'DEBT_SESSION_REQUIRED'
          ? 409
          : 403;
    throw new HttpError(status, eligibility.code, eligibility.message);
  }

  const created = await createAttendanceIfAbsent({
    sessionId: session.id,
    studentId: actor.id,
    recordedById: session.replacementTeacherId ?? session.teacherId,
    mode: 'QR',
  });
  if (!created) {
    throw new HttpError(409, 'ALREADY_RECORDED', 'Votre présence est déjà enregistrée.');
  }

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
  } else if (actor.role !== 'DOYEN') {
    throw new HttpError(403, 'FORBIDDEN', 'You cannot read attendance statistics');
  }

  const rows = await getAttendanceStats(filters);

  return rows.map((row) => ({
    ...row,
    rate: row.total > 0 ? Math.round(((row.present + row.late) / row.total) * 100) : 0,
  }));
}
