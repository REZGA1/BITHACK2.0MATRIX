import { HttpError } from '../../shared/http-error.js';
import {
  exclusionViolationConstraint,
  isExclusionViolation,
  isUniqueViolation,
  uniqueViolationConstraint,
} from '../../shared/db-errors.js';
import { recordAudit } from '../audit/audit.repository.js';
import type { Actor } from '../auth/auth.actor.js';
import type { WeekParity } from '../auth/auth.constants.js';
import { listCalendarEntries } from '../calendar/calendar.repository.js';
import { getMyDebts } from '../debts/debts.service.js';
import { countDebtOverlaps, listStudentsForCourseGroup } from '../debts/debts.repository.js';
import { findDepartmentById, findGroupById } from '../departments/departments.repository.js';
import { listPublishedExamsForRoom } from '../exams/exams.repository.js';
import { getMyExams, getMyTeacherExams } from '../exams/exams.service.js';
import { createNotificationsForUsers } from '../notifications/notifications.repository.js';
import {
  getDepartmentSettings,
  isTeacherAssigned,
  listUnavailableSlotsForTeacher,
  teacherTeachesInDepartment,
} from '../teaching/teaching.repository.js';
import { detectTeacherAbsences } from '../teacher-absences/teacher-absences.service.js';
import { findUserById } from '../users/users.repository.js';
import {
  algeriaTimeOf,
  dayBounds,
  formatSlots,
  isGridSlot,
  isTeachingDay,
  NORMAL_SLOTS,
  type TimeSlot,
} from './timetable.grid.js';
import {
  countActiveStudentsByGroup,
  createCourseRecord,
  createRoomRecord,
  createSessionRecord,
  deleteSessionRecord,
  findConflictingSessions,
  findCourseById,
  findRoomById,
  findSessionById,
  listCourses,
  listDepartmentGroups,
  listDepartmentTeachers,
  listRooms,
  listSessions,
  listStudentSessions,
  updateCourseRecord,
  updateRoomAttributionRecord,
  updateSessionRecord,
  type SessionFilters,
  type TimetableSession,
} from './timetable.repository.js';
import type {
  AvailableRoomsQuery,
  ConflictReportQuery,
  CreateCourseInput,
  CreateMakeupInput,
  CreateRoomInput,
  CreateSessionInput,
  ListTimetableQuery,
  RoomAssignmentInput,
  RoomOccupancyQuery,
  UpdateCourseInput,
  UpdateSessionInput,
  TimeGridQuery,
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
  type: 'SEMESTER' | 'HOLIDAY' | 'VACATION' | 'RAMADAN' | 'EXAM';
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

// The Dean reads the timetable but no longer edits it: only the Chef de
// département builds and publishes sessions.
function assertCanManageTimetable(actor: Actor): void {
  if (actor.role !== 'CHEF_DE_DEPARTEMENT') {
    throw new HttpError(403, 'FORBIDDEN', 'Only the Chef de département can manage the timetable');
  }
}

// Room and module catalogues remain shared resources between N1 and N2.
function assertCanManageResources(actor: Actor): void {
  if (actor.role !== 'DOYEN' && actor.role !== 'CHEF_DE_DEPARTEMENT') {
    throw new HttpError(403, 'FORBIDDEN', 'You cannot manage resources');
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

async function notifySessionTeachers(
  teacherIds: (string | null | undefined)[],
  input: {
    type:
      | 'TIMETABLE_PUBLISHED'
      | 'TIMETABLE_CHANGED'
      | 'SESSION_CANCELLED'
      | 'REPLACEMENT_ASSIGNED'
      | 'MAKEUP_SESSION';
    title: string;
    message: string;
    relatedEntityId: string;
  },
): Promise<void> {
  const ids = teacherIds.filter((id): id is string => Boolean(id));
  if (ids.length === 0) {
    return;
  }
  await createNotificationsForUsers(ids, input);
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

// M1: the week runs Saturday–Thursday; Friday is the only non-teaching day.
function assertTeachingDay(startsAt: Date): void {
  if (!isTeachingDay(startsAt)) {
    throw new HttpError(
      400,
      'NON_TEACHING_DAY',
      'Les séances ne peuvent pas être planifiées le vendredi (semaine du samedi au jeudi).',
    );
  }
}

// M1: vacation periods and public holidays block the whole day. Ramadan only
// changes the active grid.
async function resolveSessionSlots(
  departmentId: string,
  startsAt: Date,
): Promise<{ slots: TimeSlot[] }> {
  const { from, to } = dayBounds(startsAt);
  const entries = await listCalendarEntries({ departmentId, from, to });
  const blocked = entries.find((entry) => entry.type === 'HOLIDAY' || entry.type === 'VACATION');
  if (blocked) {
    throw new HttpError(
      409,
      'ACADEMIC_CALENDAR_BLOCKED',
      `La date sélectionnée est bloquée par le calendrier universitaire : ${blocked.name}.`,
    );
  }

  const ramadan = entries.some((entry) => entry.type === 'RAMADAN');
  const settings = await getDepartmentSettings(departmentId);
  const configured = settings?.ramadanSlots ?? [];
  return {
    slots: ramadan && configured.length > 0 ? configured : NORMAL_SLOTS,
  };
}

async function validateSessionInput(
  actor: Actor,
  input: SessionInput,
  options: { enforceGrid?: boolean; requireAssignment?: boolean } = {},
): Promise<void> {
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
  if (room.status === 'MAINTENANCE') {
    throw new HttpError(
      409,
      'ROOM_UNAVAILABLE',
      `La salle ${room.name} est en maintenance et ne peut pas accueillir de séance.`,
    );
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

  // RG-07 / RG-21: the attendance headcount includes the home group and every
  // indebted student registered for this module in that group. A room that
  // cannot seat that headcount is a blocking conflict.
  if (room.capacity !== null) {
    const headcount = (await listStudentsForCourseGroup(input.courseId, input.groupId)).length;
    if (headcount > room.capacity) {
      throw new HttpError(
        409,
        'ROOM_CAPACITY',
        `La salle ${room.name} (capacité ${room.capacity}) ne peut pas accueillir ${headcount} étudiants, étudiants endettés inclus. Choisissez une salle disponible de capacité suffisante.`,
      );
    }
  }

  if (options.enforceGrid !== false) {
    assertTeachingDay(input.startsAt);
    const { slots } = await resolveSessionSlots(course.departmentId, input.startsAt);
    // RG-02: the department head sets the start and end time of each session
    // freely. Other managers keep the shared grid.
    if (actor.role !== 'CHEF_DE_DEPARTEMENT' && !isGridSlot(input.startsAt, input.endsAt, slots)) {
      throw new HttpError(
        400,
        'INVALID_TIME_SLOT',
        `Le créneau sélectionné ne correspond pas à la grille horaire. Créneaux autorisés : ${formatSlots(slots)}.`,
      );
    }
  }

  if (actor.role === 'CHEF_DE_DEPARTEMENT') {
    const departmentId = requireActorDepartment(actor);
    if (course.departmentId !== departmentId) {
      throw new HttpError(403, 'FORBIDDEN', 'You can only manage your own department');
    }
    if (group.departmentId !== departmentId) {
      throw new HttpError(403, 'FORBIDDEN', 'You can only manage your own department');
    }
    if (
      teacher.departmentId !== departmentId &&
      !(await teacherTeachesInDepartment(teacher.id, departmentId))
    ) {
      throw new HttpError(403, 'FORBIDDEN', 'The teacher is not in your department');
    }
    if (room.departmentId && room.departmentId !== departmentId) {
      throw new HttpError(403, 'FORBIDDEN', 'The room is not available to your department');
    }
  }

  // V-07: a teacher can only be placed on a subject/type/group they are
  // validated for. Checked last so grid and calendar errors keep priority.
  // A validated make-up (AE-07) reuses the teacher N1 already designated, so it
  // is exempted by the caller.
  if (
    options.requireAssignment !== false &&
    !(await isTeacherAssigned({
      teacherId: input.teacherId,
      courseId: input.courseId,
      groupId: input.groupId,
      sessionType: input.sessionType,
    }))
  ) {
    throw new HttpError(
      409,
      'TEACHER_NOT_ASSIGNED',
      "Cet enseignant n'est pas affecté à cette matière, ce type de séance et ce groupe.",
    );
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

const FRENCH_DAYS = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'];

function normalizeText(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
}

// Wishes slots are free text ("Vendredi après-midi", "08:00-09:30"): match the
// weekday name or the start time rather than guessing a full format.
function isDeclaredUnavailable(slot: string, startsAt: Date): boolean {
  const text = normalizeText(slot);
  const day = FRENCH_DAYS[startsAt.getDay()];
  if (day && text.includes(day)) {
    return true;
  }
  const hours = String(startsAt.getHours()).padStart(2, '0');
  const minutes = String(startsAt.getMinutes()).padStart(2, '0');
  return text.includes(`${hours}:${minutes}`);
}

// RG-08: non-blocking warnings returned with a successfully created session.
async function buildSessionWarnings(
  input: SessionInput,
  excludeSessionId?: string,
): Promise<string[]> {
  if (input.status === 'CANCELLED') {
    return [];
  }

  const warnings: string[] = [];
  const { from, to } = dayBounds(input.startsAt);
  const sameDay = (await listSessions({ from, to })).filter(
    (session) =>
      session.status === 'SCHEDULED' && session.id !== excludeSessionId && visibleForWeek(session),
  );

  const teacherSessions = sameDay.filter(
    (session) =>
      session.teacherId === input.teacherId || session.replacementTeacherId === input.teacherId,
  );
  if (teacherSessions.length > 4) {
    warnings.push('RG-08 : plus de 4 séances le même jour pour cet enseignant.');
  }

  const groupSessions = sameDay.filter((session) => session.groupId === input.groupId);
  if (groupSessions.length > 5) {
    warnings.push('RG-08 : plus de 5 séances le même jour pour ce groupe.');
  }

  const unavailableSlots = await listUnavailableSlotsForTeacher({
    teacherId: input.teacherId,
    courseId: input.courseId,
    sessionType: input.sessionType,
  });
  if (unavailableSlots.some((slot) => isDeclaredUnavailable(slot, input.startsAt))) {
    warnings.push("RG-08 : créneau déclaré indisponible par l'enseignant dans ses vœux.");
  }

  const debtOverlaps = await countDebtOverlaps({
    courseId: input.courseId,
    groupId: input.groupId,
    startsAt: input.startsAt,
    endsAt: input.endsAt,
  });
  if (debtOverlaps > 0) {
    warnings.push(
      `RG-08 : chevauchement avec la séance d'origine de ${debtOverlaps} étudiant(s) endetté(s).`,
    );
  }

  return warnings;
}

function defaultWeekRange(): { from: Date; to: Date } {
  const now = new Date();
  const day = now.getUTCDay();
  // M1: the teaching week runs Saturday to Thursday.
  const offset = -((day + 1) % 7);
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
    case 'RECTORAT':
      query.groupId = filters.groupId;
      query.teacherId = filters.teacherId;
      query.roomId = filters.roomId;
      query.courseId = filters.courseId;
      query.specialization = filters.specialization;
      break;
    case 'CHEF_DE_DEPARTEMENT':
      query.departmentId = requireActorDepartment(actor);
      query.groupId = filters.groupId;
      query.teacherId = filters.teacherId;
      query.roomId = filters.roomId;
      query.courseId = filters.courseId;
      query.specialization = filters.specialization;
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
      query.specialization = filters.specialization;
      break;
    default:
      throw new HttpError(403, 'FORBIDDEN', 'You cannot read the timetable');
  }

  const [sessions, calendar] = await Promise.all([
    listSessions(query),
    listCalendarEntries({
      departmentId: actor.departmentId,
      from: query.from,
      to: query.to,
    }),
  ]);
  return {
    sessions: sessions.map((session) => ({
      ...session,
      isDebt: false,
      debtId: null,
      debtGroupName: null,
      requiresChoice: false,
      selected: true,
    })),
    calendar: calendar.map((entry) => ({
      id: entry.id,
      name: entry.name,
      type: entry.type,
      startsAt: entry.startsAt,
      endsAt: entry.endsAt,
      departmentId: entry.departmentId,
    })),
  };
}

// M1: read-only academic calendar for the authenticated user (Teacher scope).
export async function getMyCalendar(
  actor: Actor,
  range: { from?: Date; to?: Date },
): Promise<CalendarEntry[]> {
  if (
    !['TEACHER', 'STUDENT', 'CHEF_DE_DEPARTEMENT', 'DOYEN', 'STAFF', 'RECTORAT'].includes(
      actor.role,
    )
  ) {
    throw new HttpError(403, 'FORBIDDEN', 'You cannot read the academic calendar');
  }
  const from = range.from ?? new Date(Date.now() - 30 * 24 * 3600 * 1000);
  const to = range.to ?? new Date(Date.now() + 180 * 24 * 3600 * 1000);
  const entries = await listCalendarEntries({
    departmentId: actor.departmentId,
    from,
    to,
  });
  return entries.map((entry) => ({
    id: entry.id,
    name: entry.name,
    type: entry.type,
    startsAt: entry.startsAt,
    endsAt: entry.endsAt,
    departmentId: entry.departmentId,
  }));
}

// M1: the planning UI asks which grid applies to the selected date. A Chef is
// always scoped to their own department; a Doyen must choose one.
export async function getSessionTimeGrid(actor: Actor, query: TimeGridQuery) {
  assertCanManageTimetable(actor);

  const departmentId =
    actor.role === 'CHEF_DE_DEPARTEMENT'
      ? requireActorDepartment(actor)
      : (query.departmentId ?? null);

  const settings = departmentId ? await getDepartmentSettings(departmentId) : undefined;
  const configured = settings?.ramadanSlots ?? [];
  const ramadanSlots = configured.length > 0 ? configured : NORMAL_SLOTS;

  const base = {
    normalSlots: NORMAL_SLOTS,
    ramadanSlots,
    slots: NORMAL_SLOTS,
    ramadan: false,
    blocked: null as 'NON_TEACHING_DAY' | 'ACADEMIC_CALENDAR_BLOCKED' | null,
    blockedName: null as string | null,
  };

  if (!departmentId || !query.date) {
    return base;
  }

  const date = parseDate(query.date, 'date');
  if (!isTeachingDay(date)) {
    return { ...base, blocked: 'NON_TEACHING_DAY' as const };
  }

  const { from, to } = dayBounds(date);
  const entries = await listCalendarEntries({ departmentId, from, to });
  const blocked = entries.find((entry) => entry.type === 'HOLIDAY' || entry.type === 'VACATION');
  if (blocked) {
    return {
      ...base,
      blocked: 'ACADEMIC_CALENDAR_BLOCKED' as const,
      blockedName: blocked.name,
    };
  }

  const ramadan = entries.some((entry) => entry.type === 'RAMADAN');
  return {
    ...base,
    slots: ramadan ? ramadanSlots : NORMAL_SLOTS,
    ramadan,
  };
}

export async function createSession(
  actor: Actor,
  input: CreateSessionInput,
): Promise<{ session: TimetableSession; warnings: string[] }> {
  assertCanManageTimetable(actor);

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
  const warnings = await buildSessionWarnings(sessionInput);
  return { session: created, warnings };
}

export async function updateSession(
  actor: Actor,
  sessionId: string,
  input: UpdateSessionInput,
): Promise<TimetableSession> {
  assertCanManageTimetable(actor);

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

  await validateSessionInput(actor, next, { enforceGrid: Boolean(input.startsAt || input.endsAt) });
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
  assertCanManageTimetable(actor);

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
  await notifySessionTeachers([existing.teacherId, existing.replacementTeacherId], {
    type: 'TIMETABLE_PUBLISHED',
    title: 'Séance publiée',
    message: `Votre séance ${existing.courseName} du ${formatSessionTime(existing)} est publiée (salle ${existing.roomName}).`,
    relatedEntityId: existing.id,
  });

  const updated = await findSessionById(sessionId);
  if (!updated) {
    throw new HttpError(404, 'SESSION_NOT_FOUND', 'Session not found');
  }
  await recordAudit({
    actorId: actor.id,
    action: 'TIMETABLE_SESSION_PUBLISHED',
    details: {
      sessionId,
      before: { isPublished: existing.isPublished },
      after: { isPublished: updated.isPublished },
    },
  });
  return updated;
}

export async function deleteSession(actor: Actor, sessionId: string): Promise<void> {
  assertCanManageTimetable(actor);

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
  assertCanManageTimetable(actor);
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
  await notifySessionTeachers(
    [
      existing.teacherId,
      existing.replacementTeacherId,
      updated.teacherId,
      updated.replacementTeacherId,
    ],
    {
      type: 'TIMETABLE_CHANGED',
      title: 'Séance déplacée',
      message: `Votre séance ${updated.courseName} est déplacée au ${formatSessionTime(updated)} (salle ${updated.roomName}).`,
      relatedEntityId: updated.id,
    },
  );
  await recordAudit({
    actorId: actor.id,
    action: 'TIMETABLE_SESSION_RESCHEDULED',
    details: {
      sessionId,
      before: {
        startsAt: existing.startsAt,
        endsAt: existing.endsAt,
        roomId: existing.roomId,
        teacherId: existing.teacherId,
      },
      after: {
        startsAt: updated.startsAt,
        endsAt: updated.endsAt,
        roomId: updated.roomId,
        teacherId: updated.teacherId,
      },
    },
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
  assertCanManageTimetable(actor);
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
  await notifySessionTeachers([existing.teacherId, existing.replacementTeacherId], {
    type: 'SESSION_CANCELLED',
    title: 'Séance annulée',
    message: `La séance ${existing.courseName} du ${formatSessionTime(existing)} est annulée.${reason ? ` Motif : ${reason}` : ''}`,
    relatedEntityId: existing.id,
  });

  const updated = await findSessionById(sessionId);
  if (!updated) {
    throw new HttpError(404, 'SESSION_NOT_FOUND', 'Session not found');
  }
  await recordAudit({
    actorId: actor.id,
    action: 'TIMETABLE_SESSION_CANCELLED',
    details: {
      sessionId,
      reason: reason ?? null,
      before: { status: existing.status },
      after: { status: updated.status },
    },
  });
  return updated;
}

// Bonus workflow: N1 designates a replacement teacher. The Student timetable
// immediately shows the replacement.
export async function assignReplacementTeacher(
  actor: Actor,
  sessionId: string,
  teacherId: string,
): Promise<TimetableSession> {
  assertCanManageTimetable(actor);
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
  if (actor.role === 'CHEF_DE_DEPARTEMENT') {
    const departmentId = requireActorDepartment(actor);
    if (
      teacher.departmentId !== departmentId &&
      !(await teacherTeachesInDepartment(teacher.id, departmentId))
    ) {
      throw new HttpError(403, 'FORBIDDEN', 'The replacement teacher is not in your department');
    }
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
  await notifySessionTeachers([teacherId], {
    type: 'REPLACEMENT_ASSIGNED',
    title: 'Remplacement affecté',
    message: `Vous assurerez la séance ${existing.courseName} du ${formatSessionTime(existing)} (salle ${existing.roomName}).`,
    relatedEntityId: existing.id,
  });
  await notifySessionTeachers([existing.teacherId], {
    type: 'REPLACEMENT_ASSIGNED',
    title: 'Remplacement désigné',
    message: `La séance ${existing.courseName} du ${formatSessionTime(existing)} sera assurée par ${teacher.name}.`,
    relatedEntityId: existing.id,
  });

  const updated = await findSessionById(sessionId);
  if (!updated) {
    throw new HttpError(404, 'SESSION_NOT_FOUND', 'Session not found');
  }
  await recordAudit({
    actorId: actor.id,
    targetUserId: teacherId,
    action: 'TIMETABLE_REPLACEMENT_ASSIGNED',
    details: {
      sessionId,
      before: { replacementTeacherId: existing.replacementTeacherId },
      after: { replacementTeacherId: updated.replacementTeacherId },
    },
  });
  return updated;
}

// Bonus workflow: N1 validates a make-up session linked to the cancelled one.
export async function createMakeupSession(
  actor: Actor,
  originalSessionId: string,
  input: CreateMakeupInput,
): Promise<TimetableSession> {
  assertCanManageTimetable(actor);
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
  await validateSessionInput(actor, sessionInput, { requireAssignment: false });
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
  if (created) {
    await notifySessionTeachers([created.teacherId, created.replacementTeacherId], {
      type: 'MAKEUP_SESSION',
      title: 'Séance de rattrapage',
      message: `Une séance de rattrapage de ${created.courseName} vous est affectée le ${formatSessionTime(created)} (salle ${created.roomName}).`,
      relatedEntityId: id,
    });
  }

  if (!created) {
    throw new HttpError(404, 'SESSION_NOT_FOUND', 'Created session not found');
  }
  await recordAudit({
    actorId: actor.id,
    action: 'TIMETABLE_MAKEUP_CREATED',
    details: {
      sessionId: created.id,
      originalSessionId,
      after: {
        startsAt: created.startsAt,
        endsAt: created.endsAt,
        teacherId: created.teacherId,
        roomId: created.roomId,
      },
    },
  });
  return created;
}

// Called periodically by the API server. The persisted teacher-absence module
// owns the RG-14 detection (N1-configurable grace, idempotent records,
// notifications and audit); this wrapper keeps the existing scheduler entry
// point stable.
export async function sweepTeacherPresence(now = new Date()): Promise<number> {
  return detectTeacherAbsences(now);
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
  assertCanManageResources(actor);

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
      type: input.type,
      status: input.status,
      equipment: input.equipment || undefined,
      departmentId,
      attributedById: departmentId ? actor.id : null,
      attributedAt: departmentId ? new Date() : null,
    });
  } catch (error) {
    if (isUniqueViolation(error) && uniqueViolationConstraint(error) === 'room_name_idx') {
      throw new HttpError(409, 'ROOM_EXISTS', 'A room with this name already exists');
    }
    throw error;
  }
}

// C-02: the faculty (Doyen, N2) attributes an existing room. The change is
// audited with its author and motive (RG-16).
export async function assignRoomToDepartment(
  actor: Actor,
  roomId: string,
  input: RoomAssignmentInput,
) {
  if (actor.role !== 'DOYEN') {
    throw new HttpError(403, 'FORBIDDEN', 'Seul le doyen peut attribuer une salle.');
  }

  const existing = await findRoomById(roomId);
  if (!existing) {
    throw new HttpError(404, 'ROOM_NOT_FOUND', 'Salle introuvable.');
  }

  if (input.departmentId) {
    const target = await findDepartmentById(input.departmentId);
    if (!target) {
      throw new HttpError(400, 'INVALID_DEPARTMENT', 'The selected department does not exist');
    }
  }

  const attributedAt = new Date();
  const updated = await updateRoomAttributionRecord(roomId, {
    departmentId: input.departmentId,
    attributedById: actor.id,
    attributedAt,
  });
  if (!updated) {
    throw new HttpError(404, 'ROOM_NOT_FOUND', 'Salle introuvable.');
  }

  await recordAudit({
    actorId: actor.id,
    action: 'ROOM_ATTRIBUTED',
    details: {
      roomId,
      roomName: existing.name,
      reason: input.reason,
      before: { departmentId: existing.departmentId },
      after: { departmentId: input.departmentId },
    },
  });

  return updated;
}

// E-07: read-only filter data for the logistics profile. Accounts are never
// exposed; only the display names of teachers who already have sessions.
export async function getTimetableFilters(actor: Actor) {
  if (actor.role !== 'STAFF' && actor.role !== 'CHEF_DE_DEPARTEMENT') {
    throw new HttpError(403, 'FORBIDDEN', 'You cannot read the timetable filters');
  }
  if (actor.role === 'STAFF' && !actor.permissions.includes('timetable.read')) {
    throw new HttpError(403, 'FORBIDDEN', 'You do not have the timetable.read permission');
  }
  const departmentId = requireActorDepartment(actor);

  const [groups, teachers, rooms] = await Promise.all([
    listDepartmentGroups(departmentId),
    listDepartmentTeachers(departmentId),
    listRooms(departmentId),
  ]);

  return { groups, teachers, rooms };
}

const ALGERIA_DATE = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Africa/Algiers',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

const ALGERIA_WEEKDAY = new Intl.DateTimeFormat('en-US', {
  timeZone: 'Africa/Algiers',
  weekday: 'short',
});

const FRENCH_DAY_LABEL = new Intl.DateTimeFormat('fr-FR', {
  timeZone: 'Africa/Algiers',
  weekday: 'long',
  day: '2-digit',
  month: '2-digit',
});

function minutesOf(value: string): number {
  const [hours, minutes] = value.split(':').map(Number);
  return (hours ?? 0) * 60 + (minutes ?? 0);
}

function assertRoomOccupancyAccess(actor: Actor, room: { departmentId: string | null }): void {
  if (actor.role === 'STAFF') {
    if (!actor.permissions.includes('room_availability.read')) {
      throw new HttpError(
        403,
        'FORBIDDEN',
        'You do not have the room_availability.read permission',
      );
    }
    if (!actor.departmentId) {
      throw new HttpError(403, 'FORBIDDEN', 'You are not assigned to a department');
    }
    if (room.departmentId && room.departmentId !== actor.departmentId) {
      throw new HttpError(403, 'FORBIDDEN', 'This room is not available to your department');
    }
    return;
  }

  if (actor.role === 'CHEF_DE_DEPARTEMENT') {
    const departmentId = requireActorDepartment(actor);
    if (room.departmentId && room.departmentId !== departmentId) {
      throw new HttpError(403, 'FORBIDDEN', 'This room is not available to your department');
    }
    return;
  }

  if (actor.role !== 'DOYEN' && actor.role !== 'RECTORAT') {
    throw new HttpError(403, 'FORBIDDEN', 'You cannot read the room occupancy plan');
  }
}

// D-04: weekly plan of a room. Slots are the department grid (normal, or the
// Ramadan grid when the day falls inside the Ramadan period). Published
// courses and published EMDs occupy slots. The rate is occupied / total slots.
export async function getRoomOccupancy(actor: Actor, roomId: string, query: RoomOccupancyQuery) {
  const room = await findRoomById(roomId);
  if (!room) {
    throw new HttpError(404, 'ROOM_NOT_FOUND', 'Salle introuvable.');
  }
  assertRoomOccupancyAccess(actor, room);

  const requested = parseDate(query.weekStart, 'weekStart');
  const { from: weekStart } = dayBounds(requested);
  if (ALGERIA_WEEKDAY.format(weekStart) !== 'Sat') {
    throw new HttpError(
      400,
      'INVALID_WEEK_START',
      'La semaine doit commencer un samedi (semaine de cours du samedi au jeudi).',
    );
  }
  const weekEnd = new Date(weekStart.getTime() + 7 * 24 * 3600 * 1000);
  const gridDepartmentId = room.departmentId ?? actor.departmentId;

  const [settings, sessions, exams] = await Promise.all([
    gridDepartmentId ? getDepartmentSettings(gridDepartmentId) : Promise.resolve(undefined),
    listSessions({ roomId, from: weekStart, to: weekEnd, publishedOnly: true }),
    listPublishedExamsForRoom({ roomId, from: weekStart, to: weekEnd }),
  ]);

  const courses = sessions.filter((entry) => entry.status === 'SCHEDULED');
  const days: {
    date: string;
    label: string;
    blockedBy: string | null;
    slots: {
      start: string;
      end: string;
      entries: {
        kind: 'COURSE' | 'EXAM';
        id: string;
        title: string;
        groupName: string;
        groupSection: string | null;
        teacherName: string | null;
        startsAt: string;
        endsAt: string;
      }[];
    }[];
  }[] = [];

  let totalSlots = 0;
  let occupiedSlots = 0;

  for (let index = 0; index < 6; index += 1) {
    const dayDate = new Date(weekStart.getTime() + index * 24 * 3600 * 1000);
    const { from: dayFrom, to: dayTo } = dayBounds(dayDate);
    const entries = gridDepartmentId
      ? await listCalendarEntries({ departmentId: gridDepartmentId, from: dayFrom, to: dayTo })
      : [];
    const blocked = entries.find((entry) => entry.type === 'HOLIDAY' || entry.type === 'VACATION');
    const isRamadan = entries.some((entry) => entry.type === 'RAMADAN');
    const slots =
      isRamadan && settings && settings.ramadanSlots.length > 0
        ? settings.ramadanSlots
        : NORMAL_SLOTS;
    const date = ALGERIA_DATE.format(dayDate);

    const daySlots = slots.map((slot) => {
      const slotStart = minutesOf(slot.start);
      const slotEnd = minutesOf(slot.end);
      const slotEntries = [
        ...courses
          .filter(
            (entry) =>
              ALGERIA_DATE.format(entry.startsAt) === date &&
              minutesOf(algeriaTimeOf(entry.startsAt)) < slotEnd &&
              minutesOf(algeriaTimeOf(entry.endsAt)) > slotStart,
          )
          .map((entry) => ({
            kind: 'COURSE' as const,
            id: entry.id,
            title: `${entry.courseCode} — ${entry.courseName}`,
            groupName: entry.groupName,
            groupSection: entry.groupSection,
            teacherName: entry.teacherName,
            startsAt: entry.startsAt.toISOString(),
            endsAt: entry.endsAt.toISOString(),
          })),
        ...exams
          .filter(
            (entry) =>
              ALGERIA_DATE.format(entry.startsAt) === date &&
              minutesOf(algeriaTimeOf(entry.startsAt)) < slotEnd &&
              minutesOf(algeriaTimeOf(entry.endsAt)) > slotStart,
          )
          .map((entry) => ({
            kind: 'EXAM' as const,
            id: entry.id,
            title: `${entry.courseCode} — ${entry.courseName}`,
            groupName: entry.groupName,
            groupSection: entry.groupSection,
            teacherName: null,
            startsAt: entry.startsAt.toISOString(),
            endsAt: entry.endsAt.toISOString(),
          })),
      ];
      return { start: slot.start, end: slot.end, entries: slotEntries };
    });

    totalSlots += daySlots.length;
    occupiedSlots += daySlots.filter((slot) => slot.entries.length > 0).length;
    days.push({
      date,
      label: FRENCH_DAY_LABEL.format(dayDate),
      blockedBy: blocked?.name ?? null,
      slots: daySlots,
    });
  }

  return {
    room,
    weekStart: weekStart.toISOString(),
    weekEnd: weekEnd.toISOString(),
    totalSlots,
    occupiedSlots,
    freeSlots: totalSlots - occupiedSlots,
    occupancyRate: totalSlots === 0 ? 0 : Math.round((occupiedSlots / totalSlots) * 100),
    days,
  };
}

export type SessionProposal = {
  startsAt: string;
  endsAt: string;
  roomId: string;
  roomName: string;
  reason: 'SAME_TRIO' | 'FREE_SLOT';
};

function overlaps(aStart: Date, aEnd: Date, bStart: Date, bEnd: Date): boolean {
  return aStart < bEnd && bStart < aEnd;
}

function slotInstant(dayFrom: Date, time: string): Date {
  const [hours, minutes] = time.split(':').map(Number);
  return new Date(dayFrom.getTime() + ((hours ?? 0) * 60 + (minutes ?? 0)) * 60_000);
}

// E-04: after a conflict, propose free slots for the same teacher/group and a
// compatible attributed room (RG-04, RG-05, RG-06, RG-07). The Chef applies a
// proposal with the normal update form; nothing is saved here.
export async function buildSessionProposals(
  actor: Actor,
  input: CreateSessionInput,
): Promise<{ proposals: SessionProposal[] }> {
  assertCanManageTimetable(actor);
  const course = await findCourseById(input.courseId);
  if (!course) {
    throw new HttpError(404, 'COURSE_NOT_FOUND', 'The selected module does not exist');
  }
  if (
    actor.role === 'CHEF_DE_DEPARTEMENT' &&
    course.departmentId !== requireActorDepartment(actor)
  ) {
    throw new HttpError(403, 'FORBIDDEN', 'This module is not in your department');
  }

  const departmentId = course.departmentId;
  const base = parseDate(input.startsAt, 'startsAt');
  const { from: firstDay } = dayBounds(base);
  const rangeEnd = new Date(firstDay.getTime() + 10 * 86_400_000);

  const [sessions, rooms, studentIds, calendarEntries, settings] = await Promise.all([
    listSessions({ from: firstDay, to: rangeEnd }),
    listRooms(departmentId),
    listStudentsForCourseGroup(input.courseId, input.groupId),
    listCalendarEntries({ departmentId, from: firstDay, to: rangeEnd }),
    getDepartmentSettings(departmentId),
  ]);

  const sessionType = input.sessionType ?? 'LECTURE';
  const expectedTypes =
    sessionType === 'LECTURE' ? ['AMPHI'] : sessionType === 'TUTORIAL' ? ['TD'] : ['TP', 'LABO'];
  // RG-21: indebted students attend the debt group sessions, so they count in
  // the room capacity.
  const headcount = studentIds.length;
  const eligibleRooms = rooms
    .filter((room) => room.status === 'AVAILABLE' && expectedTypes.includes(room.type))
    .filter((room) => room.capacity === null || headcount <= room.capacity)
    .sort((a, b) => {
      if (a.id === input.roomId) return -1;
      if (b.id === input.roomId) return 1;
      return (a.capacity ?? 0) - (b.capacity ?? 0);
    });

  if (eligibleRooms.length === 0) {
    return { proposals: [] };
  }

  const proposals: SessionProposal[] = [];
  const scheduled = sessions.filter((session) => session.status === 'SCHEDULED');

  for (let offset = 0; offset < 9 && proposals.length < 6; offset += 1) {
    const dayDate = new Date(firstDay.getTime() + offset * 86_400_000);
    if (!isTeachingDay(dayDate)) {
      continue;
    }
    const { from: dayFrom, to: dayTo } = dayBounds(dayDate);
    const dayEntries = calendarEntries.filter((entry) =>
      overlaps(entry.startsAt, entry.endsAt, dayFrom, dayTo),
    );
    if (dayEntries.some((entry) => entry.type === 'HOLIDAY' || entry.type === 'VACATION')) {
      continue;
    }
    const isRamadan = dayEntries.some((entry) => entry.type === 'RAMADAN');
    const configured = settings?.ramadanSlots ?? [];
    const slots = isRamadan && configured.length > 0 ? configured : NORMAL_SLOTS;

    for (const slot of slots) {
      if (proposals.length >= 6) {
        break;
      }
      const startsAt = slotInstant(dayFrom, slot.start);
      const endsAt = slotInstant(dayFrom, slot.end);
      const daySessions = scheduled.filter((session) =>
        overlaps(session.startsAt, session.endsAt, startsAt, endsAt),
      );
      const teacherBusy = daySessions.some(
        (session) =>
          session.teacherId === input.teacherId || session.replacementTeacherId === input.teacherId,
      );
      if (teacherBusy) {
        continue;
      }
      const groupBusy = daySessions.some((session) => session.groupId === input.groupId);
      if (groupBusy) {
        continue;
      }
      const room = eligibleRooms.find(
        (candidate) => !daySessions.some((session) => session.roomId === candidate.id),
      );
      if (!room) {
        continue;
      }
      if (
        proposals.some(
          (proposal) => proposal.startsAt === startsAt.toISOString() && proposal.roomId === room.id,
        )
      ) {
        continue;
      }
      proposals.push({
        startsAt: startsAt.toISOString(),
        endsAt: endsAt.toISOString(),
        roomId: room.id,
        roomName: room.name,
        reason: room.id === input.roomId ? 'SAME_TRIO' : 'FREE_SLOT',
      });
    }
  }

  return { proposals };
}

export type ConflictReportItem = {
  code: 'TEACHER_OVERLAP' | 'ROOM_OVERLAP' | 'GROUP_OVERLAP';
  message: string;
  sessionIds: string[];
};

// E-05: read-only report of the blocking conflicts remaining in the timetable.
// Room type and capacity are refused at creation (RG-07) and cannot "remain"
// in the table; this report covers the three overlap rules RG-04/05/06.
export async function getConflictReport(actor: Actor, query: ConflictReportQuery) {
  let departmentId: string | undefined;
  if (actor.role === 'CHEF_DE_DEPARTEMENT') {
    departmentId = requireActorDepartment(actor);
  } else if (actor.role === 'DOYEN' || actor.role === 'RECTORAT') {
    departmentId = query.departmentId;
  } else {
    throw new HttpError(403, 'FORBIDDEN', 'You cannot read the conflict report');
  }

  const sessions = await listSessions({ departmentId });
  const active = sessions.filter((session) => session.status === 'SCHEDULED');

  const found = new Map<string, ConflictReportItem>();
  const add = (item: ConflictReportItem) => {
    const key = `${item.code}|${[...item.sessionIds].sort().join('|')}`;
    if (!found.has(key)) {
      found.set(key, item);
    }
  };

  for (let first = 0; first < active.length; first += 1) {
    for (let second = first + 1; second < active.length; second += 1) {
      const a = active[first]!;
      const b = active[second]!;
      if (a.startsAt >= b.endsAt || b.startsAt >= a.endsAt) {
        continue;
      }
      if (a.weekParity !== 'ALL' && b.weekParity !== 'ALL' && a.weekParity !== b.weekParity) {
        continue;
      }
      const aTeachers = new Set([a.teacherId, a.replacementTeacherId].filter(Boolean));
      const bTeachers = new Set([b.teacherId, b.replacementTeacherId].filter(Boolean));
      const sharedTeacher = [...aTeachers].some((teacherId) => bTeachers.has(teacherId as string));
      if (sharedTeacher) {
        add({
          code: 'TEACHER_OVERLAP',
          message: `${a.teacherName} est sur ${a.courseCode} et ${b.courseCode} au même créneau.`,
          sessionIds: [a.id, b.id],
        });
      }
      if (a.roomId === b.roomId) {
        add({
          code: 'ROOM_OVERLAP',
          message: `${a.roomName} accueille ${a.courseCode} et ${b.courseCode} au même créneau.`,
          sessionIds: [a.id, b.id],
        });
      }
      if (a.groupId === b.groupId) {
        add({
          code: 'GROUP_OVERLAP',
          message: `${a.groupName} a ${a.courseCode} et ${b.courseCode} au même créneau.`,
          sessionIds: [a.id, b.id],
        });
      }
    }
  }

  const conflicts = [...found.values()];
  return {
    departmentId: departmentId ?? null,
    sessions: active.length,
    conflicts,
    blockingCount: conflicts.length,
  };
}

// RG-07 / RG-21: list the rooms that can actually host this session. The
// headcount is the group roster plus indebted students registered for the same
// module in that group; only available, type-compatible, large-enough and free
// rooms are returned.
export async function getAvailableRooms(actor: Actor, query: AvailableRoomsQuery) {
  assertCanManageTimetable(actor);
  const [course, group] = await Promise.all([
    findCourseById(query.courseId),
    findGroupById(query.groupId),
  ]);
  if (!course) {
    throw new HttpError(404, 'COURSE_NOT_FOUND', 'The selected module does not exist');
  }
  if (!group) {
    throw new HttpError(404, 'GROUP_NOT_FOUND', 'The selected group does not exist');
  }
  if (group.departmentId !== course.departmentId) {
    throw new HttpError(
      400,
      'GROUP_DEPARTMENT_MISMATCH',
      'The selected group does not belong to the course department',
    );
  }
  if (
    actor.role === 'CHEF_DE_DEPARTEMENT' &&
    course.departmentId !== requireActorDepartment(actor)
  ) {
    throw new HttpError(403, 'FORBIDDEN', 'This module is not in your department');
  }

  const startsAt = parseDate(query.startsAt, 'startsAt');
  const endsAt = parseDate(query.endsAt, 'endsAt');
  if (endsAt <= startsAt) {
    throw new HttpError(400, 'INVALID_TIME_RANGE', 'The end time must be after the start time');
  }

  const sessionType = query.sessionType ?? 'LECTURE';
  const requiredTypes =
    sessionType === 'LECTURE' ? ['AMPHI'] : sessionType === 'TUTORIAL' ? ['TD'] : ['TP', 'LABO'];

  const [studentIds, homeCounts, rooms, sessions] = await Promise.all([
    listStudentsForCourseGroup(course.id, group.id),
    countActiveStudentsByGroup(course.departmentId),
    listRooms(course.departmentId),
    listSessions({ from: startsAt, to: endsAt }),
  ]);

  const headcount = studentIds.length;
  const homeCount = homeCounts.get(group.id) ?? 0;
  const scheduled = sessions.filter(
    (session) =>
      session.status === 'SCHEDULED' &&
      overlaps(session.startsAt, session.endsAt, startsAt, endsAt),
  );
  const busyRoomIds = new Set(scheduled.map((session) => session.roomId));
  const groupBusy = scheduled.some((session) => session.groupId === group.id);
  const teacherBusy = query.teacherId
    ? scheduled.some(
        (session) =>
          session.teacherId === query.teacherId || session.replacementTeacherId === query.teacherId,
      )
    : false;

  const available = rooms
    .filter(
      (room) =>
        room.status === 'AVAILABLE' &&
        requiredTypes.includes(room.type) &&
        !busyRoomIds.has(room.id) &&
        (room.capacity === null || room.capacity >= headcount),
    )
    .map((room) => ({
      id: room.id,
      name: room.name,
      building: room.building,
      capacity: room.capacity,
      type: room.type,
      departmentId: room.departmentId,
      departmentName: room.departmentName,
    }))
    .sort((a, b) => (a.capacity ?? 0) - (b.capacity ?? 0) || a.name.localeCompare(b.name, 'fr'));

  return {
    headcount,
    homeCount,
    debtCount: Math.max(0, headcount - homeCount),
    sessionType,
    requiredTypes,
    groupBusy,
    teacherBusy,
    rooms: available,
  };
}

export async function createCourse(actor: Actor, input: CreateCourseInput) {
  assertCanManageResources(actor);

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
  assertCanManageResources(actor);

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

// Personal iCal export (Bonus E-15). Only the authenticated Student's or
// Teacher's own published sessions and examinations are exported.
export async function getMyIcal(actor: Actor): Promise<string> {
  const from = new Date(Date.now() - 30 * 24 * 3600 * 1000);
  const to = new Date(Date.now() + 180 * 24 * 3600 * 1000);

  let sessions: TimetableSession[];
  let exams: {
    id: string;
    startsAt: Date;
    endsAt: Date;
    courseCode: string;
    courseName: string;
    roomName: string | null;
  }[];

  if (actor.role === 'STUDENT') {
    if (!actor.groupId) {
      throw new HttpError(403, 'FORBIDDEN', 'Your academic group is not set');
    }
    const [studentSessions, studentExams] = await Promise.all([
      listStudentSessions({
        studentId: actor.id,
        groupId: actor.groupId,
        from,
        to,
        subgroup: actor.subgroup,
      }),
      getMyExams(actor, { from: from.toISOString(), to: to.toISOString() }),
    ]);
    sessions = studentSessions;
    exams = studentExams.map((entry) => ({
      id: entry.id,
      startsAt: new Date(entry.startsAt),
      endsAt: new Date(entry.endsAt),
      courseCode: entry.courseCode,
      courseName: entry.courseName,
      roomName: entry.roomName,
    }));
  } else if (actor.role === 'TEACHER') {
    const [teacherSessions, teacherExams] = await Promise.all([
      listSessions({ teacherId: actor.id, from, to, publishedOnly: true }),
      getMyTeacherExams(actor, { from: from.toISOString(), to: to.toISOString() }),
    ]);
    sessions = teacherSessions;
    exams = teacherExams.map((entry) => ({
      id: entry.id,
      startsAt: new Date(entry.startsAt),
      endsAt: new Date(entry.endsAt),
      courseCode: entry.courseCode,
      courseName: entry.courseName,
      roomName: entry.invigilationRooms[0]?.roomName ?? entry.rooms[0]?.roomName ?? null,
    }));
  } else {
    throw new HttpError(403, 'FORBIDDEN', 'You cannot export a personal calendar');
  }

  const lines: string[] = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//R2 Pedagogie//Personal calendar//FR',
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
