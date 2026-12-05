
import { HttpError } from '../../shared/http-error.js';
import {
  exclusionViolationConstraint,
  isExclusionViolation,
  isUniqueViolation,
  uniqueViolationConstraint,
} from '../../shared/db-errors.js';
import type { Actor } from '../auth/auth.actor.js';
import { findDepartmentById, findGroupById } from '../departments/departments.repository.js';
import {
  assertDepartmentInActorFaculty,
  listActorDepartmentIds,
} from '../departments/faculty-access.service.js';
import {
  createNotificationsForUsers,
  listActiveStudentsInGroup,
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
  updateSessionRecord,
  type SessionFilters,
  type TimetableSession,
} from './timetable.repository.js';
import type {
  CreateCourseInput,
  CreateRoomInput,
  CreateSessionInput,
  ListTimetableQuery,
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
  status?: 'SCHEDULED' | 'CANCELLED';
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

  if (actor.role === 'DOYEN') {
    await assertDepartmentInActorFaculty(actor, course.departmentId);
    await assertDepartmentInActorFaculty(actor, group.departmentId);
    if (teacher.departmentId) await assertDepartmentInActorFaculty(actor, teacher.departmentId);
    if (room.departmentId) await assertDepartmentInActorFaculty(actor, room.departmentId);
  }
}

async function assertNoConflicts(
  input: SessionInput,
  excludeSessionId?: string,
): Promise<void> {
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

export async function getTimetable(
  actor: Actor,
  filters: ListTimetableQuery,
): Promise<TimetableSession[]> {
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
      query.departmentIds = await listActorDepartmentIds(actor);
      query.groupId = filters.groupId;
      query.teacherId = filters.teacherId;
      query.roomId = filters.roomId;
      query.courseId = filters.courseId;
      break;

    case 'RECTORAT':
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

    case 'STUDENT':
      if (!actor.groupId) {
        throw new HttpError(
          409,
          'NO_GROUP_ASSIGNED',
          'Votre groupe académique n’est pas encore renseigné. Contactez l’administration.',
        );
      }

      // Students only see their own group's official published timetable.
      query.groupId = actor.groupId;
      query.publishedOnly = true;
      break;

    case 'STAFF':
      // A3 ATS: partial, read-only timetable consultation for logistics.
      if (!actor.permissions.includes('timetable.read')) {
        throw new HttpError(403, 'FORBIDDEN', 'You do not have the timetable.read permission');
      }

      query.departmentId = requireActorDepartment(actor);
      query.groupId = filters.groupId;
      query.teacherId = filters.teacherId;
      query.roomId = filters.roomId;
      query.courseId = filters.courseId;
      break;

    default:
      throw new HttpError(403, 'FORBIDDEN', 'You cannot read the timetable');
  }

  return listSessions(query);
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
  if (actor.role === 'DOYEN') await assertDepartmentInActorFaculty(actor, existing.departmentId);

  const next: SessionInput = {
    courseId: input.courseId ?? existing.courseId,
    teacherId: input.teacherId ?? existing.teacherId,
    groupId: input.groupId ?? existing.groupId,
    roomId: input.roomId ?? existing.roomId,
    startsAt: input.startsAt ? parseDate(input.startsAt, 'startsAt') : existing.startsAt,
    endsAt: input.endsAt ? parseDate(input.endsAt, 'endsAt') : existing.endsAt,
    sessionType: input.sessionType ?? existing.sessionType,
    semester: input.semester ?? existing.semester,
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

  if (existing.isPublished) {
    const groupIds = new Set([existing.groupId, updated.groupId]);

    for (const groupId of groupIds) {
      const studentIds = await listActiveStudentsInGroup(groupId);

      await createNotificationsForUsers(studentIds, {
        type: 'TIMETABLE_CHANGED',
        title: 'Emploi du temps modifié',
        message: `La séance ${updated.courseName} du ${formatSessionTime(updated)} a été modifiée.`,
        relatedEntityId: updated.id,
      });
    }
  }

  return updated;
}

export async function publishSession(
  actor: Actor,
  sessionId: string,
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
  if (actor.role === 'DOYEN') await assertDepartmentInActorFaculty(actor, existing.departmentId);

  if (existing.isPublished) {
    return existing;
  }

  await updateSessionRecord(sessionId, { isPublished: true });

  const studentIds = await listActiveStudentsInGroup(existing.groupId);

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
  if (actor.role === 'DOYEN') await assertDepartmentInActorFaculty(actor, existing.departmentId);

  await deleteSessionRecord(sessionId);

  if (existing.isPublished) {
    const studentIds = await listActiveStudentsInGroup(existing.groupId);

    await createNotificationsForUsers([...studentIds, existing.teacherId], {
      type: 'TIMETABLE_CHANGED',
      title: 'Séance supprimée',
      message: `La séance ${existing.courseCode} — ${existing.courseName} a été supprimée de l’emploi du temps.`,
      relatedEntityId: existing.id,
    });
  }
}

export async function getRooms(actor: Actor) {
  // A3 ATS and students cannot access room-planning catalogues.
  if (actor.role === 'STAFF' || actor.role === 'STUDENT') {
    throw new HttpError(403, 'FORBIDDEN', 'You cannot access the room planning catalogue');
  }

  if (actor.role === 'DOYEN') {
    return listRooms(await listActorDepartmentIds(actor));
  }

  if (actor.role === 'CHEF_DE_DEPARTEMENT') {
    return listRooms([requireActorDepartment(actor)]);
  }

  throw new HttpError(403, 'FORBIDDEN', 'You cannot access the room catalogue');
}

export async function getCourses(actor: Actor) {
  // A3 ATS and students cannot access course-planning catalogues.
  if (actor.role === 'STAFF' || actor.role === 'STUDENT') {
    throw new HttpError(403, 'FORBIDDEN', 'You cannot access the course planning catalogue');
  }

  if (actor.role === 'DOYEN') {
    return listCourses(await listActorDepartmentIds(actor));
  }

  if (actor.role === 'CHEF_DE_DEPARTEMENT') {
    return listCourses(requireActorDepartment(actor));
  }

  throw new HttpError(403, 'FORBIDDEN', 'You cannot access the course catalogue');
}

export async function createRoom(actor: Actor, input: CreateRoomInput) {
  assertCanManage(actor);

  const departmentId = actor.role === 'CHEF_DE_DEPARTEMENT'
    ? requireActorDepartment(actor)
    : input.departmentId ?? null;

  if (actor.role === 'DOYEN') {
    if (!departmentId) throw new HttpError(400, 'DEPARTMENT_REQUIRED', 'Select a department in your faculty');
    await assertDepartmentInActorFaculty(actor, departmentId);
  }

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

  if (actor.role === 'DOYEN') await assertDepartmentInActorFaculty(actor, departmentId);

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
