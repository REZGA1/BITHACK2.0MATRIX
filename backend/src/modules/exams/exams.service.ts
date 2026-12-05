import { HttpError } from '../../shared/http-error.js';
import { listGroupStudents } from '../attendance/attendance.repository.js';
import { recordAudit } from '../audit/audit.repository.js';
import type { Actor } from '../auth/auth.actor.js';
import { findGroupById } from '../departments/departments.repository.js';
import {
  createNotificationsForUsers,
  listActiveStudentsInGroup,
} from '../notifications/notifications.repository.js';
import { findCourseForCampaign } from '../teaching/teaching.repository.js';
import { findUserById } from '../users/users.repository.js';
import {
  countActiveGroupStudents,
  createExamRecord,
  deleteExamRecord,
  findExamById,
  findExamGroupConflicts,
  findExamRoomConflicts,
  findExamTeacherConflicts,
  getRoomsByIds,
  listCourseTeacherIds,
  listExamsForManager,
  listInvigilationRooms,
  listInvigilatorsForExams,
  listPublishedExamsForStudent,
  listPublishedExamsForTeacher,
  listRoomsForExams,
  listRoomsForSlot,
  listTeachersForSlot,
  replaceExamInvigilators,
  replaceExamRooms,
  setExamPublished,
  updateExamRecord,
  type ExamRoomRow,
} from './exams.repository.js';
import type {
  ExamInput,
  ExamProposalQuery,
  ListDepartmentExamsQuery,
  ListExamsQuery,
} from './exams.validation.js';

function pickRoom(
  rooms: ExamRoomRow[],
  section: string | null,
  subgroup: string | null,
): ExamRoomRow | null {
  if (rooms.length === 0) {
    return null;
  }

  const scored = rooms
    .map((entry) => {
      let score = 0;
      if (entry.section && section && entry.section === section) {
        score += 2;
      } else if (entry.section) {
        score -= 2;
      }
      if (entry.subgroup && subgroup && entry.subgroup === subgroup) {
        score += 4;
      } else if (entry.subgroup) {
        score -= 4;
      }
      return { entry, score };
    })
    .sort((a, b) => b.score - a.score);

  return scored[0]?.entry ?? null;
}

export async function getMyExams(actor: Actor, query: ListExamsQuery) {
  if (actor.role !== 'STUDENT') {
    throw new HttpError(403, 'FORBIDDEN', 'Only students can read their examination schedule');
  }
  if (!actor.groupId) {
    throw new HttpError(409, 'NO_GROUP_ASSIGNED', 'Votre groupe académique n’est pas renseigné.');
  }

  const group = await findGroupById(actor.groupId);
  const exams = await listPublishedExamsForStudent({
    studentId: actor.id,
    groupId: actor.groupId,
    from: query.from ? new Date(query.from) : undefined,
    to: query.to ? new Date(query.to) : undefined,
    semester: query.semester,
  });

  const rooms = await listRoomsForExams(exams.map((entry) => entry.id));
  const roomsByExam = new Map<string, ExamRoomRow[]>();
  for (const entry of rooms) {
    const list = roomsByExam.get(entry.examId) ?? [];
    list.push(entry);
    roomsByExam.set(entry.examId, list);
  }

  return exams.map((entry) => {
    const availableRooms = roomsByExam.get(entry.id) ?? [];
    const assigned = pickRoom(
      availableRooms,
      entry.groupSection ?? group?.section ?? null,
      actor.subgroup,
    );
    return {
      ...entry,
      isDebt: entry.groupId !== actor.groupId,
      roomId: assigned?.roomId ?? null,
      roomName: assigned?.roomName ?? null,
      roomBuilding: assigned?.roomBuilding ?? null,
      rooms: availableRooms.map((roomEntry) => ({
        roomId: roomEntry.roomId,
        roomName: roomEntry.roomName,
        building: roomEntry.roomBuilding,
        section: roomEntry.section,
        subgroup: roomEntry.subgroup,
      })),
    };
  });
}

// E-11/E-12: teacher examination schedule and invigilation. Read-only.
export async function getMyTeacherExams(actor: Actor, query: ListExamsQuery) {
  if (actor.role !== 'TEACHER') {
    throw new HttpError(403, 'FORBIDDEN', 'Only teachers can read their examination schedule');
  }

  const exams = await listPublishedExamsForTeacher({
    teacherId: actor.id,
    from: query.from ? new Date(query.from) : undefined,
    to: query.to ? new Date(query.to) : undefined,
    semester: query.semester,
  });

  const examIds = exams.map((entry) => entry.id);
  const [rooms, invigilationRooms] = await Promise.all([
    listRoomsForExams(examIds),
    listInvigilationRooms(actor.id, examIds),
  ]);
  const roomsByExam = new Map<string, ExamRoomRow[]>();
  for (const entry of rooms) {
    const list = roomsByExam.get(entry.examId) ?? [];
    list.push(entry);
    roomsByExam.set(entry.examId, list);
  }
  const invigilationByExam = new Map<string, typeof invigilationRooms>();
  for (const entry of invigilationRooms) {
    const list = invigilationByExam.get(entry.examId) ?? [];
    list.push(entry);
    invigilationByExam.set(entry.examId, list);
  }

  const studentCache = new Map<string, Awaited<ReturnType<typeof listGroupStudents>>>();
  for (const entry of exams) {
    if (!studentCache.has(entry.groupId)) {
      studentCache.set(entry.groupId, await listGroupStudents(entry.groupId));
    }
  }

  return exams.map((entry) => {
    const availableRooms = roomsByExam.get(entry.id) ?? [];
    const invigilation = invigilationByExam.get(entry.id) ?? [];
    return {
      ...entry,
      rooms: availableRooms.map((roomEntry) => ({
        roomId: roomEntry.roomId,
        roomName: roomEntry.roomName,
        building: roomEntry.roomBuilding,
        section: roomEntry.section,
        subgroup: roomEntry.subgroup,
      })),
      invigilationRooms: invigilation,
      students: studentCache.get(entry.groupId) ?? [],
    };
  });
}

// ---------------------------------------------------------------------------
// E-09 — EMD scheduling. Only the Chef de département (own department) and the
// Doyen may write. Students and teachers keep the read-only routes above.
// ---------------------------------------------------------------------------

function requireExamManager(actor: Actor): void {
  if (actor.role !== 'CHEF_DE_DEPARTEMENT' && actor.role !== 'DOYEN') {
    throw new HttpError(
      403,
      'FORBIDDEN',
      'Only the Chef de département or the Doyen can schedule EMDs',
    );
  }
}

type ExamScope = {
  course: NonNullable<Awaited<ReturnType<typeof findCourseForCampaign>>>;
  group: NonNullable<Awaited<ReturnType<typeof findGroupById>>>;
  rooms: Awaited<ReturnType<typeof getRoomsByIds>>;
  teacherIds: string[];
  startsAt: Date;
  endsAt: Date;
};

async function resolveExamScope(
  actor: Actor,
  input: {
    courseId: string;
    groupId: string;
    startsAt: string;
    endsAt: string;
    roomIds: string[];
    invigilatorIds: string[];
  },
): Promise<ExamScope> {
  const course = await findCourseForCampaign(input.courseId);
  if (!course) {
    throw new HttpError(404, 'COURSE_NOT_FOUND', 'The selected module does not exist');
  }
  const group = await findGroupById(input.groupId);
  if (!group || group.departmentId !== course.departmentId) {
    throw new HttpError(
      400,
      'INVALID_GROUP',
      'The selected group does not belong to the module department',
    );
  }
  if (
    actor.role === 'CHEF_DE_DEPARTEMENT' &&
    (!actor.departmentId || course.departmentId !== actor.departmentId)
  ) {
    throw new HttpError(403, 'FORBIDDEN', 'This module is not in your department');
  }

  const startsAt = new Date(input.startsAt);
  const endsAt = new Date(input.endsAt);
  if (!(startsAt < endsAt)) {
    throw new HttpError(400, 'INVALID_TIME_RANGE', 'The end time must be after the start time');
  }

  const uniqueRoomIds = [...new Set(input.roomIds)];
  const rooms = await getRoomsByIds(uniqueRoomIds);
  if (rooms.length !== uniqueRoomIds.length) {
    throw new HttpError(400, 'INVALID_ROOM', 'One of the selected rooms does not exist');
  }
  if (actor.role === 'CHEF_DE_DEPARTEMENT') {
    const foreignRoom = rooms.find(
      (entry) => entry.departmentId && entry.departmentId !== actor.departmentId,
    );
    if (foreignRoom) {
      throw new HttpError(403, 'FORBIDDEN', 'A selected room is not available to your department');
    }
  }

  const teacherIds = [...new Set(input.invigilatorIds)];
  for (const teacherId of teacherIds) {
    const teacher = await findUserById(teacherId);
    if (!teacher || teacher.role !== 'TEACHER' || teacher.status !== 'ACTIVE') {
      throw new HttpError(
        400,
        'INVALID_TEACHER',
        'One of the invigilators is not an active teacher',
      );
    }
    if (actor.role === 'CHEF_DE_DEPARTEMENT' && teacher.departmentId !== actor.departmentId) {
      throw new HttpError(403, 'FORBIDDEN', 'An invigilator does not belong to your department');
    }
  }

  return { course, group, rooms, teacherIds, startsAt, endsAt };
}

async function assertNoExamConflicts(
  scope: ExamScope,
  groupId: string,
  excludeExamId?: string,
): Promise<void> {
  const [groupConflicts, roomConflicts, teacherConflicts] = await Promise.all([
    findExamGroupConflicts({
      groupId,
      specialization: scope.group.specialization,
      section: scope.group.section,
      startsAt: scope.startsAt,
      endsAt: scope.endsAt,
      excludeExamId,
    }),
    findExamRoomConflicts({
      roomIds: scope.rooms.map((entry) => entry.id),
      startsAt: scope.startsAt,
      endsAt: scope.endsAt,
      excludeExamId,
    }),
    findExamTeacherConflicts({
      teacherIds: scope.teacherIds,
      startsAt: scope.startsAt,
      endsAt: scope.endsAt,
      excludeExamId,
    }),
  ]);

  if (groupConflicts.length > 0) {
    const conflict = groupConflicts[0]!;
    throw new HttpError(
      409,
      'EXAM_SECTION_CONFLICT',
      `La section a déjà un EMD sur ce créneau (${conflict.courseCode} — ${conflict.groupName}).`,
    );
  }
  if (roomConflicts.length > 0) {
    throw new HttpError(
      409,
      'EXAM_ROOM_CONFLICT',
      `La salle ${roomConflicts[0]!.roomName} est déjà occupée sur ce créneau.`,
    );
  }
  if (teacherConflicts.length > 0) {
    throw new HttpError(
      409,
      'EXAM_INVIGILATOR_CONFLICT',
      `${teacherConflicts[0]!.teacherName} a déjà une activité sur ce créneau.`,
    );
  }

  const studentCount = await countActiveGroupStudents(groupId);
  const knownCapacities = scope.rooms
    .map((entry) => entry.capacity)
    .filter((value): value is number => typeof value === 'number' && value > 0);
  if (
    knownCapacities.length > 0 &&
    knownCapacities.reduce((sum, capacity) => sum + capacity, 0) < studentCount
  ) {
    throw new HttpError(
      409,
      'EXAM_ROOM_CAPACITY',
      'La capacité des salles sélectionnées est insuffisante pour ce groupe.',
    );
  }
}

async function notifyExamAudience(
  exam: NonNullable<Awaited<ReturnType<typeof findExamById>>>,
  type: 'EXAM_SCHEDULE_PUBLISHED' | 'EXAM_SCHEDULE_CHANGED',
): Promise<void> {
  const [studentIds, courseTeacherIds] = await Promise.all([
    listActiveStudentsInGroup(exam.groupId),
    listCourseTeacherIds(exam.courseId),
  ]);
  const recipients = [
    ...new Set([
      ...studentIds,
      ...courseTeacherIds,
      ...exam.invigilators.map((entry) => entry.teacherId),
    ]),
  ];
  if (recipients.length === 0) {
    return;
  }

  const when = exam.startsAt.toLocaleString('fr-FR', {
    weekday: 'long',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
  const published = type === 'EXAM_SCHEDULE_PUBLISHED';
  await createNotificationsForUsers(recipients, {
    type,
    title: published ? 'Planning des EMD publié' : 'Planning des EMD modifié',
    message: `L’EMD de ${exam.courseCode} — ${exam.courseName} (${exam.groupName}) est ${published ? 'programmé' : 'modifié'} le ${when}.`,
    relatedEntityId: exam.id,
  });
}

async function attachExamDetails<T extends { id: string }>(exams: T[]) {
  if (exams.length === 0) {
    return [];
  }

  const examIds = exams.map((entry) => entry.id);
  const [rooms, invigilators] = await Promise.all([
    listRoomsForExams(examIds),
    listInvigilatorsForExams(examIds),
  ]);
  const roomsByExam = new Map<string, typeof rooms>();
  for (const entry of rooms) {
    const list = roomsByExam.get(entry.examId) ?? [];
    list.push(entry);
    roomsByExam.set(entry.examId, list);
  }
  const invigilatorsByExam = new Map<string, typeof invigilators>();
  for (const entry of invigilators) {
    const list = invigilatorsByExam.get(entry.examId) ?? [];
    list.push(entry);
    invigilatorsByExam.set(entry.examId, list);
  }

  return exams.map((entry) => ({
    ...entry,
    rooms: roomsByExam.get(entry.id) ?? [],
    invigilators: invigilatorsByExam.get(entry.id) ?? [],
  }));
}

export async function listManagedExams(actor: Actor, query: ListExamsQuery) {
  requireExamManager(actor);
  if (actor.role === 'CHEF_DE_DEPARTEMENT' && !actor.departmentId) {
    throw new HttpError(403, 'FORBIDDEN', 'You are not assigned to a department');
  }

  const exams = await listExamsForManager({
    departmentId: actor.role === 'CHEF_DE_DEPARTEMENT' ? actor.departmentId : null,
    from: query.from ? new Date(query.from) : undefined,
    to: query.to ? new Date(query.to) : undefined,
    semester: query.semester,
  });
  return attachExamDetails(exams);
}

// D-02: read-only published EMD planning for the A3 logistics profile. The
// department always comes from the server session, never the client.
export async function listDepartmentExams(actor: Actor, query: ListDepartmentExamsQuery) {
  if (actor.role !== 'STAFF') {
    throw new HttpError(403, 'FORBIDDEN', 'Only the ATS staff can read this planning');
  }
  if (!actor.permissions.includes('timetable.read')) {
    throw new HttpError(403, 'FORBIDDEN', 'You do not have the timetable.read permission');
  }
  if (!actor.departmentId) {
    throw new HttpError(403, 'FORBIDDEN', 'You are not assigned to a department');
  }

  const exams = await listExamsForManager({
    departmentId: actor.departmentId,
    from: query.from ? new Date(query.from) : undefined,
    to: query.to ? new Date(query.to) : undefined,
    semester: query.semester,
  });
  const filtered = exams.filter(
    (entry) =>
      entry.isPublished &&
      (!query.specialization || entry.groupSpecialization === query.specialization) &&
      (!query.section || entry.groupSection === query.section),
  );

  return attachExamDetails(filtered);
}

export async function createExam(actor: Actor, input: ExamInput) {
  requireExamManager(actor);
  const scope = await resolveExamScope(actor, input);
  await assertNoExamConflicts(scope, input.groupId);

  const id = await createExamRecord({
    courseId: input.courseId,
    groupId: input.groupId,
    startsAt: scope.startsAt,
    endsAt: scope.endsAt,
    semester: input.semester ?? 'S1',
    notes: input.notes ?? null,
  });

  try {
    await replaceExamRooms(
      id,
      input.roomIds.map((roomId) => ({ roomId })),
    );
    await replaceExamInvigilators(id, scope.teacherIds);
  } catch (error) {
    await deleteExamRecord(id);
    throw error;
  }

  await recordAudit({
    actorId: actor.id,
    action: 'EXAM_CREATED',
    details: {
      examId: id,
      courseId: input.courseId,
      groupId: input.groupId,
      startsAt: scope.startsAt.toISOString(),
      endsAt: scope.endsAt.toISOString(),
      roomIds: input.roomIds,
      invigilatorIds: scope.teacherIds,
    },
  });

  const created = await findExamById(id);
  if (!created) {
    throw new HttpError(500, 'EXAM_NOT_CREATED', 'The exam could not be created');
  }
  return created;
}

export async function updateExam(actor: Actor, examId: string, input: ExamInput) {
  requireExamManager(actor);
  const existing = await findExamById(examId);
  if (!existing) {
    throw new HttpError(404, 'EXAM_NOT_FOUND', 'Exam not found');
  }
  if (
    actor.role === 'CHEF_DE_DEPARTEMENT' &&
    (!actor.departmentId || existing.departmentId !== actor.departmentId)
  ) {
    throw new HttpError(403, 'FORBIDDEN', 'This exam is not in your department');
  }

  const scope = await resolveExamScope(actor, input);
  await assertNoExamConflicts(scope, input.groupId, examId);

  await updateExamRecord(examId, {
    courseId: input.courseId,
    groupId: input.groupId,
    startsAt: scope.startsAt,
    endsAt: scope.endsAt,
    semester: input.semester ?? existing.semester,
    notes: input.notes ?? null,
  });
  await replaceExamRooms(
    examId,
    input.roomIds.map((roomId) => ({ roomId })),
  );
  await replaceExamInvigilators(examId, scope.teacherIds);

  const updated = await findExamById(examId);
  if (!updated) {
    throw new HttpError(404, 'EXAM_NOT_FOUND', 'Exam not found');
  }

  await recordAudit({
    actorId: actor.id,
    action: 'EXAM_UPDATED',
    details: {
      examId,
      before: {
        startsAt: existing.startsAt.toISOString(),
        endsAt: existing.endsAt.toISOString(),
        roomIds: existing.rooms.map((entry) => entry.roomId),
        invigilatorIds: existing.invigilators.map((entry) => entry.teacherId),
      },
      after: {
        startsAt: updated.startsAt.toISOString(),
        endsAt: updated.endsAt.toISOString(),
        roomIds: updated.rooms.map((entry) => entry.roomId),
        invigilatorIds: updated.invigilators.map((entry) => entry.teacherId),
      },
    },
  });

  if (existing.isPublished) {
    await notifyExamAudience(updated, 'EXAM_SCHEDULE_CHANGED');
  }
  return updated;
}

export async function deleteExam(actor: Actor, examId: string) {
  requireExamManager(actor);
  const existing = await findExamById(examId);
  if (!existing) {
    throw new HttpError(404, 'EXAM_NOT_FOUND', 'Exam not found');
  }
  if (
    actor.role === 'CHEF_DE_DEPARTEMENT' &&
    (!actor.departmentId || existing.departmentId !== actor.departmentId)
  ) {
    throw new HttpError(403, 'FORBIDDEN', 'This exam is not in your department');
  }
  if (existing.isPublished) {
    throw new HttpError(
      409,
      'EXAM_PUBLISHED',
      'A published EMD is locked; update it instead of deleting it.',
    );
  }

  await deleteExamRecord(examId);
  await recordAudit({
    actorId: actor.id,
    action: 'EXAM_DELETED',
    details: { examId, courseId: existing.courseId, groupId: existing.groupId },
  });
}

export async function publishExam(actor: Actor, examId: string) {
  requireExamManager(actor);
  const existing = await findExamById(examId);
  if (!existing) {
    throw new HttpError(404, 'EXAM_NOT_FOUND', 'Exam not found');
  }
  if (
    actor.role === 'CHEF_DE_DEPARTEMENT' &&
    (!actor.departmentId || existing.departmentId !== actor.departmentId)
  ) {
    throw new HttpError(403, 'FORBIDDEN', 'This exam is not in your department');
  }
  if (existing.isPublished) {
    return existing;
  }

  await setExamPublished(examId, true);
  const published = await findExamById(examId);
  if (!published) {
    throw new HttpError(404, 'EXAM_NOT_FOUND', 'Exam not found');
  }
  await notifyExamAudience(published, 'EXAM_SCHEDULE_PUBLISHED');
  await recordAudit({
    actorId: actor.id,
    action: 'EXAM_PUBLISHED',
    details: { examId, courseId: published.courseId, groupId: published.groupId },
  });
  return published;
}

export async function proposeExamResources(actor: Actor, query: ExamProposalQuery) {
  requireExamManager(actor);
  const scope = await resolveExamScope(actor, {
    ...query,
    roomIds: [],
    invigilatorIds: [],
  });
  const [rooms, teachers] = await Promise.all([
    listRoomsForSlot({
      departmentId: scope.course.departmentId,
      startsAt: scope.startsAt,
      endsAt: scope.endsAt,
    }),
    listTeachersForSlot({
      departmentId: scope.course.departmentId,
      courseId: query.courseId,
      startsAt: scope.startsAt,
      endsAt: scope.endsAt,
    }),
  ]);
  return { rooms, teachers };
}
