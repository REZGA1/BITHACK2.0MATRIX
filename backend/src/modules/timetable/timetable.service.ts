import { HttpError } from '../../shared/http-error.js';
import {
  exclusionViolationConstraint,
  isExclusionViolation,
  isUniqueViolation,
  uniqueViolationConstraint,
} from '../../shared/db-errors.js';
import type { Actor } from '../auth/auth.actor.js';
import type { WeekParity } from '../auth/auth.constants.js';
import { listCalendarEntries } from '../calendar/calendar.repository.js';
import { getMyDebts } from '../debts/debts.service.js';
import { listStudentsForCourseGroup } from '../debts/debts.repository.js';
import { findDepartmentById, findGroupById } from '../departments/departments.repository.js';
import { getMyExams } from '../exams/exams.service.js';
import {
  createNotificationsForUsers,
  listChefsForDepartment,
} from '../notifications/notifications.repository.js';
import { findUserById } from '../users/users.repository.js';
import {
  createCourseRecord,
  createRoomRecord,
  createSessionRecord,
  deleteSessionRecord,
  findConflictingSessions,
  findCourseById,
  findRoomById,
  findSessionById,
  listCourses,
  listRooms,
  listSessions,
  listSessionsAwaitingTeacherPresence,
  listStudentSessions,
  updateCourseRecord,
  updateSessionRecord,
  type SessionFilters,
  type TimetableSession,
} from './timetable.repository.js';
import type {
  CreateCourseInput,
  CreateMakeupInput,
  CreateRoomInput,
  CreateSessionInput,
  ListTimetableQuery,
  UpdateCourseInput,
  UpdateSessionInput,
} from './timetable.validation.js';

type SessionInput = {
  courseId: string;
  teacherId: string;
  groupId: string;
  roomId: string;
  startsAt: Date;
  endsAt: Date;
  sessionType: 'LECTURE' | 'TUTORIAL' | 'PRACTICAL';
  semester: 'S1' | 'S2';
  weekParity?: WeekParity;
  subgroup?: string | null;
  status?: 'SCHEDULED' | 'CANCELLED';
};

export type StudentTimetableSession = TimetableSession & {
  isDebt: boolean;
  debtId: string | null;
  debtGroupName: string | null;
  requiresChoice: boolean;
  selected: boolean;
};

export type CalendarEntry = {
  id: string;
  name: string;
  type: 'HOLIDAY' | 'VACATION' | 'RAMADAN';
  startsAt: Date;
  endsAt: Date;
  departmentId: string | null;
};

export type TimetableResult = {
  sessions: StudentTimetableSession[];
  calendar: CalendarEntry[];
};

function parseDate(value: string, field: string): Date {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    throw new HttpError(400, 'VALIDATION_ERROR', `${field} is not a valid date`);
  }
  return date;
}

function assertCanManage(actor: Actor): void {
  if (actor.role !== 'DOYEN' && actor.role !== 'CHEF_DE_DEPARTEMENT') {
    throw new HttpError(403, 'FORBIDDEN', 'You cannot manage the timetable');
  }
}

function requireActorDepartment(actor: Actor): string {
  if (!actor.departmentId) {
    throw new HttpError(403, 'FORBIDDEN', 'You are not assigned to a department');
  }
  return actor.departmentId;
}

function formatSessionTime(session: TimetableSession): string {
  return session.startsAt.toLocaleString('fr-FR', {
    weekday: 'short',
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'Africa/Algiers',
  });
}

function describeConflicts(
  conflicts: TimetableSession[],
  input: Pick<SessionInput, 'teacherId' | 'roomId' | 'groupId'>,
): string {
  const details = conflicts.map((conflict) => {
    const targets: string[] = [];
    if (conflict.teacherId === input.teacherId) {
      targets.push(`enseignant ${conflict.teacherName}`);
    }
    if (conflict.roomId === input.roomId) {
      targets.push(`salle ${conflict.roomName}`);
    }
    if (conflict.groupId === input.groupId) {
      targets.push(`groupe ${conflict.groupName}`);
    }

    return `${targets.join(' / ')} déjà occupé(e) par ${conflict.courseName} (${conflict.groupName}) le ${formatSessionTime(conflict)}`;
  });

  return `Conflit d'emploi du temps : ${details.join(' ; ')}.`;
}

function handleSessionConstraintError(error: unknown): never {
  if (isExclusionViolation(error)) {
    const constraint = exclusionViolationConstraint(error);
    const target = constraint?.includes('teacher')
      ? "l'enseignant"
      : constraint?.includes('room')
        ? 'la salle'
        : 'le groupe';
    throw new HttpError(
      409,
      'TIMETABLE_CONFLICT',
      `Conflit d'emploi du temps : ${target} est déjà occupé(e) sur ce créneau.`,
    );
  }

  throw error;
}

async function validateSessionInput(actor: Actor, input: SessionInput): Promise<void> {
  const [course, group, room, teacher] = await Promise.all([
    findCourseById(input.courseId),
    findGroupById(input.groupId),
    findRoomById(input.roomId),
    findUserById(input.teacherId),
  ]);

  if (!course) {
    throw new HttpError(400, 'INVALID_COURSE', 'The selected course does not exist');
  }
  if (!group) {
    throw new HttpError(400, 'INVALID_GROUP', 'The selected group does not exist');
  }
  if (!room) {
    throw new HttpError(400, 'INVALID_ROOM', 'The selected room does not exist');
  }
  if (!teacher || teacher.role !== 'TEACHER' || teacher.status !== 'ACTIVE') {
    throw new HttpError(400, 'INVALID_TEACHER', 'The selected teacher is not active');
  }
  if (group.departmentId !== course.departmentId) {
    throw new HttpError(
      400,
      'GROUP_DEPARTMENT_MISMATCH',
      'The selected group does not belong to the course department',
    );
  }
  if (input.endsAt <= input.startsAt) {
    throw new HttpError(400, 'INVALID_TIME_RANGE', 'The end time must be after the start time');
  }

  if (actor.role === 'CHEF_DE_DEPARTEMENT') {
    const departmentId = requireActorDepartment(actor);
    if (course.departmentId !== departmentId) {
      throw new HttpError(403, 'FORBIDDEN', 'You can only manage your own department');
    }
    if (group.departmentId !== departmentId) {
      throw new HttpError(403, 'FORBIDDEN', 'You can only manage your own department');
    }
    if (teacher.departmentId !== departmentId) {
      throw new HttpError(403, 'FORBIDDEN', 'The teacher is not in your department');
    }
    if (room.departmentId && room.departmentId !== departmentId) {
      throw new HttpError(403, 'FORBIDDEN', 'The room is not available to your department');
    }
  }
}

async function assertNoConflicts(input: SessionInput, excludeSessionId?: string): Promise<void> {
  if (input.status === 'CANCELLED') {
    return;
  }

  const conflicts = await findConflictingSessions(input, excludeSessionId);
  if (conflicts.length > 0) {
    throw new HttpError(409, 'TIMETABLE_CONFLICT', describeConflicts(conflicts, input));
  }
}

function defaultWeekRange(): { from: Date; to: Date } {
  const now = new Date();
  const day = now.getUTCDay();
  const offset = day === 0 ? -6 : 1 - day;
  const from = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + offset),
  );
  const to = new Date(from);
  to.setUTCDate(to.getUTCDate() + 7);
  return { from, to };
}

// ISO week parity is used for alternating A/B sessions.
function weekParityOf(date: Date): 'A' | 'B' {
  const target = new Date(date.valueOf());
  const dayNumber = (target.getDay() + 6) % 7;
  target.setDate(target.getDate() - dayNumber + 3);
  const firstThursday = new Date(target.getFullYear(), 0, 4);
  const firstDayNumber = (firstThursday.getDay() + 6) % 7;
  firstThursday.setDate(firstThursday.getDate() - firstDayNumber + 3);
  const week =
    1 + Math.round((target.getTime() - firstThursday.getTime()) / (7 * 24 * 3600 * 1000));
  return week % 2 === 1 ? 'A' : 'B';
}

function visibleForWeek(session: TimetableSession): boolean {
  return session.weekParity === 'ALL' || session.weekParity === weekParityOf(session.startsAt);
}

function decorateStudentSessions(
  sessions: TimetableSession[],
  debts: Awaited<ReturnType<typeof getMyDebts>>,
  homeGroupId: string,
): StudentTimetableSession[] {
  const flags = new Map<
    string,
    { debtId: string; debtGroupName: string; selected: boolean; requiresChoice: boolean }
  >();
  for (const debt of debts) {
    for (const session of debt.sessions) {
      flags.set(session.id, {
        debtId: debt.id,
        debtGroupName: debt.groupName,
        selected: session.selected,
        requiresChoice: session.requiresChoice,
      });
    }
  }

  return sessions.map((session) => {
    const flag = flags.get(session.id);
    const isDebt = session.groupId !== homeGroupId;
    return {
      ...session,
      isDebt,
      debtId: flag?.debtId ?? null,
      debtGroupName: flag?.debtGroupName ?? null,
      requiresChoice: flag?.requiresChoice ?? false,
      // A regular home-group session is always selected. A non-conflicting debt
      // session is implicitly selected; a conflicting one must be chosen.
      selected: flag ? flag.selected : true,
    };
  });
}

// Shared by the timetable endpoint and the aggregated Student overview so the
// home + debt sessions and the debt flags are loaded once.
export async function loadStudentTimetable(
  actor: Actor,
  range: { from?: Date; to?: Date; semester?: 'S1' | 'S2' },
): Promise<TimetableResult & { debts: Awaited<ReturnType<typeof getMyDebts>> }> {
  if (actor.role !== 'STUDENT') {
    throw new HttpError(403, 'FORBIDDEN', 'This scope is reserved for students');
  }
  if (!actor.groupId) {
    throw new HttpError(
      409,
      'NO_GROUP_ASSIGNED',
      'Votre groupe académique n’est pas encore renseigné. Contactez l’administration.',
    );
  }

  const [sessions, debts, calendar] = await Promise.all([
    listStudentSessions({
      studentId: actor.id,
      groupId: actor.groupId,
      from: range.from,
      to: range.to,
      semester: range.semester,
      subgroup: actor.subgroup,
    }),
    getMyDebts(actor, range.semester),
    listCalendarEntries({
      departmentId: actor.departmentId,
      from: range.from ?? new Date(),
      to: range.to ?? new Date(Date.now() + 7 * 24 * 3600 * 1000),
    }),
  ]);

  return {
    sessions: decorateStudentSessions(sessions.filter(visibleForWeek), debts, actor.groupId),
    calendar: calendar.map((entry) => ({
      id: entry.id,
      name: entry.name,
      type: entry.type,
      startsAt: entry.startsAt,
      endsAt: entry.endsAt,
      departmentId: entry.departmentId,
    })),
    debts,
  };
}

export async function getTimetable(
  actor: Actor,
  filters: ListTimetableQuery,
): Promise<TimetableResult> {
  const query: SessionFilters = {};

  if (filters.from) {
    query.from = parseDate(filters.from, 'from');
  }
  if (filters.to) {
    query.to = parseDate(filters.to, 'to');
  }
  if (filters.semester) {
    query.semester = filters.semester;
  }
  if (!query.from || !query.to) {
    const week = defaultWeekRange();
    query.from ??= week.from;
    query.to ??= week.to;
  }

  switch (actor.role) {
    case 'DOYEN':
      query.groupId = filters.groupId;
      query.teacherId = filters.teacherId;
      query.roomId = filters.roomId;
      query.courseId = filters.courseId;
      break;
    case 'CHEF_DE_DEPARTEMENT':
      query.departmentId = requireActorDepartment(actor);
      query.groupId = filters.groupId;
      query.teacherId = filters.teacherId;
      query.roomId = filters.roomId;
      query.courseId = filters.courseId;
      break;
    case 'TEACHER':
      query.teacherId = actor.id;
      query.groupId = filters.groupId;
      query.roomId = filters.roomId;
      query.courseId = filters.courseId;
      break;
    case 'STUDENT': {
      const result = await loadStudentTimetable(actor, {
        from: query.from,
        to: query.to,
        semester: query.semester,
      });
      return { sessions: result.sessions, calendar: result.calendar };
    }
    case 'STAFF':
      if (!actor.permissions.includes('timetable.read')) {
        throw new HttpError(403, 'FORBIDDEN', 'You do not have the timetable.read permission');
      }
      if (!actor.departmentId) {
        throw new HttpError(403, 'FORBIDDEN', 'You are not assigned to a department');
      }
      query.departmentId = actor.departmentId;
      query.groupId = filters.groupId;
      query.teacherId = filters.teacherId;
      query.roomId = filters.roomId;
      query.courseId = filters.courseId;
      break;
    default:
      throw new HttpError(403, 'FORBIDDEN', 'You cannot read the timetable');
  }

  const sessions = await listSessions(query);
  return {
    sessions: sessions.map((session) => ({
      ...session,
      isDebt: false,
      debtId: null,
      debtGroupName: null,
      requiresChoice: false,
      selected: true,
    })),
    calendar: [],
  };
}

export async function createSession(
  actor: Actor,
  input: CreateSessionInput,
): Promise<TimetableSession> {
  assertCanManage(actor);

  const sessionInput: SessionInput = {
    courseId: input.courseId,
    teacherId: input.teacherId,
    groupId: input.groupId,
    roomId: input.roomId,
    startsAt: parseDate(input.startsAt, 'startsAt'),
    endsAt: parseDate(input.endsAt, 'endsAt'),
    sessionType: input.sessionType ?? 'LECTURE',
    semester: input.semester ?? 'S1',
    weekParity: input.weekParity ?? 'ALL',
    subgroup: input.subgroup ?? null,
  };

  await validateSessionInput(actor, sessionInput);
  await assertNoConflicts(sessionInput);

  let id: string;
  try {
    id = await createSessionRecord(sessionInput);
  } catch (error) {
    handleSessionConstraintError(error);
  }

  const created = await findSessionById(id);
  if (!created) {
    throw new Error('Created session could not be read');
  }
  return created;
}

export async function updateSession(
  actor: Actor,
  sessionId: string,
  input: UpdateSessionInput,
): Promise<TimetableSession> {
  assertCanManage(actor);

  const existing = await findSessionById(sessionId);
  if (!existing) {
    throw new HttpError(404, 'SESSION_NOT_FOUND', 'Session not found');
  }
  if (
    actor.role === 'CHEF_DE_DEPARTEMENT' &&
    existing.departmentId !== requireActorDepartment(actor)
  ) {
    throw new HttpError(403, 'FORBIDDEN', 'You can only manage your own department');
  }
  // E-06: the official timetable is locked after publication. Changes must go
  // through a replacement/make-up request.
  if (existing.isPublished) {
    throw new HttpError(
      409,
      'SESSION_PUBLISHED',
      'Cette séance est publiée et verrouillée. Toute modification doit passer par une demande de remplacement ou de rattrapage.',
    );
  }

  const next: SessionInput = {
    courseId: input.courseId ?? existing.courseId,
    teacherId: input.teacherId ?? existing.teacherId,
    groupId: input.groupId ?? existing.groupId,
    roomId: input.roomId ?? existing.roomId,
    startsAt: input.startsAt ? parseDate(input.startsAt, 'startsAt') : existing.startsAt,
    endsAt: input.endsAt ? parseDate(input.endsAt, 'endsAt') : existing.endsAt,
    sessionType: input.sessionType ?? existing.sessionType,
    semester: input.semester ?? existing.semester,
    weekParity: input.weekParity ?? existing.weekParity,
    subgroup: input.subgroup !== undefined ? input.subgroup : existing.subgroup,
    status: input.status ?? existing.status,
  };

  await validateSessionInput(actor, next);
  await assertNoConflicts(next, sessionId);

  try {
    await updateSessionRecord(sessionId, next);
  } catch (error) {
    handleSessionConstraintError(error);
  }

  const updated = await findSessionById(sessionId);
  if (!updated) {
    throw new HttpError(404, 'SESSION_NOT_FOUND', 'Session not found');
  }
  return updated;
}

export async function publishSession(actor: Actor, sessionId: string): Promise<TimetableSession> {
  assertCanManage(actor);

  const existing = await findSessionById(sessionId);
  if (!existing) {
    throw new HttpError(404, 'SESSION_NOT_FOUND', 'Session not found');
  }
  if (
    actor.role === 'CHEF_DE_DEPARTEMENT' &&
    existing.departmentId !== requireActorDepartment(actor)
  ) {
    throw new HttpError(403, 'FORBIDDEN', 'You can only manage your own department');
  }
  if (existing.isPublished) {
    return existing;
  }

  await updateSessionRecord(sessionId, { isPublished: true });

  const studentIds = await listStudentsForCourseGroup(existing.courseId, existing.groupId);
  await createNotificationsForUsers(studentIds, {
    type: 'TIMETABLE_PUBLISHED',
    title: 'Emploi du temps publié',
    message: `La séance ${existing.courseName} du ${formatSessionTime(existing)} est publiée.`,
    relatedEntityId: existing.id,
  });

  const updated = await findSessionById(sessionId);
  if (!updated) {
    throw new HttpError(404, 'SESSION_NOT_FOUND', 'Session not found');
  }
  return updated;
}

export async function deleteSession(actor: Actor, sessionId: string): Promise<void> {
  assertCanManage(actor);

  const existing = await findSessionById(sessionId);
  if (!existing) {
    throw new HttpError(404, 'SESSION_NOT_FOUND', 'Session not found');
  }
  if (
    actor.role === 'CHEF_DE_DEPARTEMENT' &&
    existing.departmentId !== requireActorDepartment(actor)
  ) {
    throw new HttpError(403, 'FORBIDDEN', 'You can only manage your own department');
  }
  // E-06: a published session is locked; only drafts can be deleted.
  if (existing.isPublished) {
    throw new HttpError(
      409,
      'SESSION_PUBLISHED',
      'Cette séance est publiée et verrouillée. Toute suppression doit passer par une demande de remplacement ou de rattrapage.',
    );
  }

  await deleteSessionRecord(sessionId);
}

// An authorized move of an already published session. Publication normally
// locks the timetable; this explicit N1 action is the controlled path for a
// moved session and notifies only the affected Students.
export async function rescheduleSession(
  actor: Actor,
  sessionId: string,
  input: { startsAt: string; endsAt: string; roomId?: string; teacherId?: string },
): Promise<TimetableSession> {
  assertCanManage(actor);
  const existing = await findSessionById(sessionId);
  if (!existing) {
    throw new HttpError(404, 'SESSION_NOT_FOUND', 'Session not found');
  }
  if (
    actor.role === 'CHEF_DE_DEPARTEMENT' &&
    existing.departmentId !== requireActorDepartment(actor)
  ) {
    throw new HttpError(403, 'FORBIDDEN', 'You can only manage your own department');
  }

  const next: SessionInput = {
    courseId: existing.courseId,
    teacherId: input.teacherId ?? existing.teacherId,
    groupId: existing.groupId,
    roomId: input.roomId ?? existing.roomId,
    startsAt: parseDate(input.startsAt, 'startsAt'),
    endsAt: parseDate(input.endsAt, 'endsAt'),
    sessionType: existing.sessionType,
    semester: existing.semester,
    weekParity: existing.weekParity,
    subgroup: existing.subgroup,
  };
  await validateSessionInput(actor, next);
  await assertNoConflicts(next, sessionId);

  try {
    await updateSessionRecord(sessionId, {
      teacherId: next.teacherId,
      roomId: next.roomId,
      startsAt: next.startsAt,
      endsAt: next.endsAt,
      qrToken: null,
      qrExpiresAt: null,
      attendanceOpenedAt: null,
      attendanceClosedAt: null,
      teacherAbsencePresumedAt: null,
    });
  } catch (error) {
    handleSessionConstraintError(error);
  }

  const updated = await findSessionById(sessionId);
  if (!updated) {
    throw new HttpError(404, 'SESSION_NOT_FOUND', 'Session not found');
  }
  const studentIds = await listStudentsForCourseGroup(updated.courseId, updated.groupId);
  await createNotificationsForUsers(studentIds, {
    type: 'TIMETABLE_CHANGED',
    title: 'Séance déplacée',
    message: `La séance ${updated.courseName} est déplacée au ${formatSessionTime(updated)} (salle ${updated.roomName}).`,
    relatedEntityId: updated.id,
  });
  return updated;
}

// Bonus workflow: N1 declares a teacher absent. The Student sees the session as
// cancelled and receives a notification. There is intentionally no UI here.
export async function cancelSessionForTeacherAbsence(
  actor: Actor,
  sessionId: string,
  reason?: string,
): Promise<TimetableSession> {
  assertCanManage(actor);
  const existing = await findSessionById(sessionId);
  if (!existing) {
    throw new HttpError(404, 'SESSION_NOT_FOUND', 'Session not found');
  }
  if (
    actor.role === 'CHEF_DE_DEPARTEMENT' &&
    existing.departmentId !== requireActorDepartment(actor)
  ) {
    throw new HttpError(403, 'FORBIDDEN', 'You can only manage your own department');
  }

  await updateSessionRecord(sessionId, {
    status: 'CANCELLED',
    qrToken: null,
    qrExpiresAt: null,
    attendanceClosedAt: new Date(),
  });

  const studentIds = await listStudentsForCourseGroup(existing.courseId, existing.groupId);
  await createNotificationsForUsers(studentIds, {
    type: 'SESSION_CANCELLED',
    title: 'Séance annulée',
    message: `La séance ${existing.courseName} du ${formatSessionTime(existing)} est annulée.${reason ? ` Motif : ${reason}` : ''}`,
    relatedEntityId: existing.id,
  });

  const updated = await findSessionById(sessionId);
  if (!updated) {
    throw new HttpError(404, 'SESSION_NOT_FOUND', 'Session not found');
  }
  return updated;
}

// Bonus workflow: N1 designates a replacement teacher. The Student timetable
// immediately shows the replacement.
export async function assignReplacementTeacher(
  actor: Actor,
  sessionId: string,
  teacherId: string,
): Promise<TimetableSession> {
  assertCanManage(actor);
  const existing = await findSessionById(sessionId);
  if (!existing) {
    throw new HttpError(404, 'SESSION_NOT_FOUND', 'Session not found');
  }
  if (
    actor.role === 'CHEF_DE_DEPARTEMENT' &&
    existing.departmentId !== requireActorDepartment(actor)
  ) {
    throw new HttpError(403, 'FORBIDDEN', 'You can only manage your own department');
  }

  const teacher = await findUserById(teacherId);
  if (!teacher || teacher.role !== 'TEACHER' || teacher.status !== 'ACTIVE') {
    throw new HttpError(400, 'INVALID_TEACHER', 'The replacement teacher is not active');
  }
  if (actor.role === 'CHEF_DE_DEPARTEMENT' && teacher.departmentId !== actor.departmentId) {
    throw new HttpError(403, 'FORBIDDEN', 'The replacement teacher is not in your department');
  }

  await assertNoConflicts(
    {
      courseId: existing.courseId,
      teacherId,
      groupId: existing.groupId,
      roomId: existing.roomId,
      startsAt: existing.startsAt,
      endsAt: existing.endsAt,
      sessionType: existing.sessionType,
      semester: existing.semester,
      weekParity: existing.weekParity,
      subgroup: existing.subgroup,
    },
    sessionId,
  );

  await updateSessionRecord(sessionId, {
    replacementTeacherId: teacherId,
    status: 'SCHEDULED',
    attendanceClosedAt: null,
    teacherAbsencePresumedAt: null,
  });

  const studentIds = await listStudentsForCourseGroup(existing.courseId, existing.groupId);
  await createNotificationsForUsers(studentIds, {
    type: 'REPLACEMENT_ASSIGNED',
    title: 'Enseignant remplacé',
    message: `La séance ${existing.courseName} du ${formatSessionTime(existing)} sera assurée par ${teacher.name}.`,
    relatedEntityId: existing.id,
  });

  const updated = await findSessionById(sessionId);
  if (!updated) {
    throw new HttpError(404, 'SESSION_NOT_FOUND', 'Session not found');
  }
  return updated;
}

// Bonus workflow: N1 validates a make-up session linked to the cancelled one.
export async function createMakeupSession(
  actor: Actor,
  originalSessionId: string,
  input: CreateMakeupInput,
): Promise<TimetableSession> {
  assertCanManage(actor);
  const original = await findSessionById(originalSessionId);
  if (!original) {
    throw new HttpError(404, 'SESSION_NOT_FOUND', 'Original session not found');
  }
  if (
    actor.role === 'CHEF_DE_DEPARTEMENT' &&
    original.departmentId !== requireActorDepartment(actor)
  ) {
    throw new HttpError(403, 'FORBIDDEN', 'You can only manage your own department');
  }

  const sessionInput: SessionInput = {
    courseId: original.courseId,
    teacherId: input.teacherId ?? original.replacementTeacherId ?? original.teacherId,
    groupId: original.groupId,
    roomId: input.roomId ?? original.roomId,
    startsAt: parseDate(input.startsAt, 'startsAt'),
    endsAt: parseDate(input.endsAt, 'endsAt'),
    sessionType: original.sessionType,
    semester: original.semester,
    weekParity: 'ALL',
    subgroup: original.subgroup,
  };
  await validateSessionInput(actor, sessionInput);
  await assertNoConflicts(sessionInput);

  const id = await createSessionRecord({
    ...sessionInput,
    isPublished: true,
    originalSessionId,
    status: 'SCHEDULED',
  });

  const studentIds = await listStudentsForCourseGroup(original.courseId, original.groupId);
  const created = await findSessionById(id);
  await createNotificationsForUsers(studentIds, {
    type: 'MAKEUP_SESSION',
    title: 'Séance de rattrapage',
    message: created
      ? `Une séance de rattrapage de ${created.courseName} est prévue le ${formatSessionTime(created)}.`
      : 'Une séance de rattrapage a été publiée.',
    relatedEntityId: id,
  });

  if (!created) {
    throw new HttpError(404, 'SESSION_NOT_FOUND', 'Created session not found');
  }
  return created;
}

// Called periodically by the API server. It marks sessions whose attendance was
// never opened 15 minutes after the start and warns the Students and the Chef.
export async function sweepTeacherPresence(now = new Date()): Promise<number> {
  const candidates = await listSessionsAwaitingTeacherPresence(now);
  let updated = 0;

  for (const candidate of candidates) {
    await updateSessionRecord(candidate.id, { teacherAbsencePresumedAt: now });
    const studentIds = await listStudentsForCourseGroup(candidate.courseId, candidate.groupId);
    await createNotificationsForUsers(studentIds, {
      type: 'TEACHER_ABSENCE',
      title: 'Enseignant présumé absent',
      message:
        'La présence n’a pas été ouverte dans les 15 minutes suivant le début de la séance. Le Chef de département a été informé.',
      relatedEntityId: candidate.id,
    });
    const course = await findCourseById(candidate.courseId);
    if (course) {
      const chefIds = await listChefsForDepartment(course.departmentId);
      await createNotificationsForUsers(chefIds, {
        type: 'TEACHER_ABSENCE',
        title: 'Enseignant présumé absent',
        message: `Aucune présence n’a été ouverte 15 minutes après le début de la séance ${course.code} — ${course.name}.`,
        relatedEntityId: candidate.id,
      });
    }
    updated += 1;
  }

  return updated;
}

export async function getRooms(actor: Actor) {
  // The course/room catalogue is a planning resource. Students do not need it
  // and must not enumerate other departments' data.
  if (actor.role === 'STUDENT') {
    throw new HttpError(403, 'FORBIDDEN', 'Students cannot read the room catalogue');
  }
  if (actor.role === 'DOYEN') {
    return listRooms();
  }
  if (actor.departmentId) {
    return listRooms(actor.departmentId);
  }
  return listRooms();
}

export async function getCourses(actor: Actor) {
  if (actor.role === 'STUDENT') {
    throw new HttpError(403, 'FORBIDDEN', 'Students cannot read the course catalogue');
  }
  if (actor.role === 'DOYEN') {
    return listCourses();
  }
  if (actor.departmentId) {
    return listCourses(actor.departmentId);
  }
  return listCourses();
}

export async function createRoom(actor: Actor, input: CreateRoomInput) {
  assertCanManage(actor);

  const departmentId =
    actor.role === 'CHEF_DE_DEPARTEMENT'
      ? requireActorDepartment(actor)
      : (input.departmentId ?? null);

  if (departmentId) {
    const department = await findDepartmentById(departmentId);
    if (!department) {
      throw new HttpError(400, 'INVALID_DEPARTMENT', 'The selected department does not exist');
    }
  }

  try {
    return await createRoomRecord({
      name: input.name,
      building: input.building || undefined,
      capacity: input.capacity,
      departmentId,
    });
  } catch (error) {
    if (isUniqueViolation(error) && uniqueViolationConstraint(error) === 'room_name_idx') {
      throw new HttpError(409, 'ROOM_EXISTS', 'A room with this name already exists');
    }
    throw error;
  }
}

export async function createCourse(actor: Actor, input: CreateCourseInput) {
  assertCanManage(actor);

  const departmentId =
    actor.role === 'CHEF_DE_DEPARTEMENT' ? requireActorDepartment(actor) : input.departmentId;

  const department = await findDepartmentById(departmentId);
  if (!department) {
    throw new HttpError(400, 'INVALID_DEPARTMENT', 'The selected department does not exist');
  }

  try {
    return await createCourseRecord({
      code: input.code.toUpperCase(),
      name: input.name,
      level: input.level || undefined,
      teachingHours: input.teachingHours,
      absenceThreshold: input.absenceThreshold,
      countAbsences: input.countAbsences,
      countLectures: input.countLectures,
      departmentId,
    });
  } catch (error) {
    if (isUniqueViolation(error)) {
      throw new HttpError(
        409,
        'COURSE_EXISTS',
        'A course with this code already exists in the department',
      );
    }
    throw error;
  }
}

export async function updateCourse(actor: Actor, courseId: string, input: UpdateCourseInput) {
  assertCanManage(actor);

  const existing = await findCourseById(courseId);
  if (!existing) {
    throw new HttpError(404, 'COURSE_NOT_FOUND', 'Course not found');
  }
  if (
    actor.role === 'CHEF_DE_DEPARTEMENT' &&
    existing.departmentId !== requireActorDepartment(actor)
  ) {
    throw new HttpError(403, 'FORBIDDEN', 'You can only manage your own department');
  }

  const updated = await updateCourseRecord(courseId, {
    absenceThreshold: input.absenceThreshold,
    countAbsences: input.countAbsences,
    countLectures: input.countLectures,
  });
  if (!updated) {
    throw new HttpError(404, 'COURSE_NOT_FOUND', 'Course not found');
  }
  return updated;
}

function icalEscape(value: string): string {
  return value
    .replace(/\\/g, '\\\\')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,')
    .replace(/\r?\n/g, '\\n');
}

function icalDate(value: Date): string {
  return `${value
    .toISOString()
    .replace(/[-:]/g, '')
    .replace(/\.\d{3}Z$/, 'Z')}`;
}

function foldIcalLine(line: string): string {
  const chunks: string[] = [];
  let rest = line;
  while (rest.length > 75) {
    chunks.push(rest.slice(0, 75));
    rest = rest.slice(75);
  }
  chunks.push(rest);
  return chunks.join('\r\n ');
}

// Personal iCal export (Bonus E-15). Only the authenticated Student's own
// published sessions and examinations are exported.
export async function getStudentIcal(actor: Actor): Promise<string> {
  if (actor.role !== 'STUDENT' || !actor.groupId) {
    throw new HttpError(403, 'FORBIDDEN', 'Only students can export their timetable');
  }

  const from = new Date(Date.now() - 30 * 24 * 3600 * 1000);
  const to = new Date(Date.now() + 180 * 24 * 3600 * 1000);
  const [sessions, exams] = await Promise.all([
    listStudentSessions({
      studentId: actor.id,
      groupId: actor.groupId,
      from,
      to,
      subgroup: actor.subgroup,
    }),
    getMyExams(actor, { from: from.toISOString(), to: to.toISOString() }),
  ]);

  const lines: string[] = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//R2 Pedagogie//Student timetable//FR',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
  ];

  for (const session of sessions.filter(visibleForWeek)) {
    lines.push(
      'BEGIN:VEVENT',
      `UID:${session.id}@r2-pedagogie`,
      `DTSTAMP:${icalDate(new Date())}`,
      `DTSTART:${icalDate(session.startsAt)}`,
      `DTEND:${icalDate(session.endsAt)}`,
      foldIcalLine(
        `SUMMARY:${icalEscape(`${session.courseCode} — ${session.courseName} (${session.sessionType})`)}`,
      ),
      foldIcalLine(
        `LOCATION:${icalEscape(`${session.roomName}${session.groupName ? ` — ${session.groupName}` : ''}`)}`,
      ),
      foldIcalLine(`DESCRIPTION:${icalEscape(`Enseignant : ${session.teacherName}`)}`),
      `STATUS:${session.status === 'CANCELLED' ? 'CANCELLED' : 'CONFIRMED'}`,
      'END:VEVENT',
    );
  }

  for (const examEntry of exams) {
    lines.push(
      'BEGIN:VEVENT',
      `UID:exam-${examEntry.id}@r2-pedagogie`,
      `DTSTAMP:${icalDate(new Date())}`,
      `DTSTART:${icalDate(new Date(examEntry.startsAt))}`,
      `DTEND:${icalDate(new Date(examEntry.endsAt))}`,
      foldIcalLine(
        `SUMMARY:${icalEscape(`EMD — ${examEntry.courseCode} ${examEntry.courseName}`)}`,
      ),
      foldIcalLine(`LOCATION:${icalEscape(examEntry.roomName ?? 'Salle à confirmer')}`),
      'END:VEVENT',
    );
  }

  lines.push('END:VCALENDAR');
  return `${lines.join('\r\n')}\r\n`;
}
