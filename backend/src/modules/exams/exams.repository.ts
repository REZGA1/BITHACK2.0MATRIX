import { and, asc, eq, gt, inArray, isNull, lt, ne, or, sql, type SQL } from 'drizzle-orm';
import { db } from '../../shared/db.js';
import type { Semester } from '../auth/auth.constants.js';
import { user } from '../auth/auth.schema.js';
import { academicGroup } from '../departments/departments.schema.js';
import { classSession, course, room } from '../timetable/timetable.schema.js';
import { exam, examInvigilator, examRoom } from './exams.schema.js';

export type ExamRow = {
  id: string;
  courseId: string;
  courseCode: string;
  courseName: string;
  groupId: string;
  groupName: string;
  groupSection: string | null;
  groupSpecialization: string | null;
  startsAt: Date;
  endsAt: Date;
  semester: Semester;
  status: 'SCHEDULED' | 'CANCELLED';
  isPublished: boolean;
  notes: string | null;
};

export type ExamRoomRow = {
  examId: string;
  roomId: string;
  roomName: string;
  roomBuilding: string | null;
  section: string | null;
  subgroup: string | null;
};

export async function listPublishedExamsForStudent(input: {
  studentId: string;
  groupId: string;
  from?: Date;
  to?: Date;
  semester?: Semester;
}): Promise<ExamRow[]> {
  const conditions: SQL[] = [
    eq(exam.isPublished, true),
    or(
      eq(exam.groupId, input.groupId),
      sql`exists (
        select 1 from student_debt
        where student_debt.student_id = ${input.studentId}
          and student_debt.course_id = ${exam.courseId}
          and student_debt.group_id = ${exam.groupId}
          and student_debt.status = 'ACTIVE'
      )`,
    ) as SQL,
  ];
  if (input.from) {
    conditions.push(gt(exam.endsAt, input.from));
  }
  if (input.to) {
    conditions.push(lt(exam.startsAt, input.to));
  }
  if (input.semester) {
    conditions.push(eq(exam.semester, input.semester));
  }

  return db
    .select({
      id: exam.id,
      courseId: exam.courseId,
      courseCode: course.code,
      courseName: course.name,
      groupId: exam.groupId,
      groupName: academicGroup.name,
      groupSection: academicGroup.section,
      groupSpecialization: academicGroup.specialization,
      startsAt: exam.startsAt,
      endsAt: exam.endsAt,
      semester: exam.semester,
      status: exam.status,
      isPublished: exam.isPublished,
      notes: exam.notes,
    })
    .from(exam)
    .innerJoin(course, eq(exam.courseId, course.id))
    .innerJoin(academicGroup, eq(exam.groupId, academicGroup.id))
    .where(and(...conditions))
    .orderBy(asc(exam.startsAt));
}

// E-11/E-12: a teacher sees the exams they invigilate and the exams of the
// modules they teach, only when published.
export async function listPublishedExamsForTeacher(input: {
  teacherId: string;
  from?: Date;
  to?: Date;
  semester?: Semester;
}): Promise<(ExamRow & { invigilator: boolean })[]> {
  const conditions: SQL[] = [
    eq(exam.isPublished, true),
    or(
      sql`exists (
        select 1 from exam_invigilator
        where exam_invigilator.exam_id = ${exam.id}
          and exam_invigilator.teacher_id = ${input.teacherId}
      )`,
      sql`exists (
        select 1 from class_session
        where class_session.course_id = ${exam.courseId}
          and (class_session.teacher_id = ${input.teacherId}
            or class_session.replacement_teacher_id = ${input.teacherId})
      )`,
    ) as SQL,
  ];
  if (input.from) {
    conditions.push(gt(exam.endsAt, input.from));
  }
  if (input.to) {
    conditions.push(lt(exam.startsAt, input.to));
  }
  if (input.semester) {
    conditions.push(eq(exam.semester, input.semester));
  }

  const invigilator = db
    .select({ id: examInvigilator.id })
    .from(examInvigilator)
    .where(
      and(eq(examInvigilator.examId, exam.id), eq(examInvigilator.teacherId, input.teacherId)),
    );

  return db
    .select({
      id: exam.id,
      courseId: exam.courseId,
      courseCode: course.code,
      courseName: course.name,
      groupId: exam.groupId,
      groupName: academicGroup.name,
      groupSection: academicGroup.section,
      groupSpecialization: academicGroup.specialization,
      startsAt: exam.startsAt,
      endsAt: exam.endsAt,
      semester: exam.semester,
      status: exam.status,
      isPublished: exam.isPublished,
      notes: exam.notes,
      invigilator: sql<boolean>`exists (${invigilator})`,
    })
    .from(exam)
    .innerJoin(course, eq(exam.courseId, course.id))
    .innerJoin(academicGroup, eq(exam.groupId, academicGroup.id))
    .where(and(...conditions))
    .orderBy(asc(exam.startsAt));
}

// Rooms assigned to the teacher for an exam. When the invigilation is not
// tied to one room, every exam room is returned.
export async function listInvigilationRooms(teacherId: string, examIds: string[]) {
  if (examIds.length === 0) {
    return [];
  }
  return db
    .select({
      examId: examInvigilator.examId,
      roomId: room.id,
      roomName: room.name,
      roomBuilding: room.building,
    })
    .from(examInvigilator)
    .innerJoin(examRoom, eq(examRoom.examId, examInvigilator.examId))
    .innerJoin(room, eq(examRoom.roomId, room.id))
    .where(
      and(
        eq(examInvigilator.teacherId, teacherId),
        inArray(examInvigilator.examId, examIds),
        or(eq(examInvigilator.roomId, room.id), sql`${examInvigilator.roomId} is null`),
      ),
    )
    .orderBy(asc(room.name));
}

export async function listRoomsForExams(examIds: string[]): Promise<ExamRoomRow[]> {
  if (examIds.length === 0) {
    return [];
  }
  return db
    .select({
      examId: examRoom.examId,
      roomId: room.id,
      roomName: room.name,
      roomBuilding: room.building,
      section: examRoom.section,
      subgroup: examRoom.subgroup,
    })
    .from(examRoom)
    .innerJoin(room, eq(examRoom.roomId, room.id))
    .where(inArray(examRoom.examId, examIds))
    .orderBy(asc(room.name));
}

// ---------------------------------------------------------------------------
// E-09 — EMD scheduling (Chef de département / Doyen).
// ---------------------------------------------------------------------------

export type ExamInvigilatorRow = {
  examId: string;
  teacherId: string;
  teacherName: string;
  roomId: string | null;
};

export type ManagedExam = ExamRow & {
  departmentId: string;
  rooms: ExamRoomRow[];
  invigilators: ExamInvigilatorRow[];
};

const managedExamSelection = {
  id: exam.id,
  courseId: exam.courseId,
  courseCode: course.code,
  courseName: course.name,
  departmentId: course.departmentId,
  groupId: exam.groupId,
  groupName: academicGroup.name,
  groupSection: academicGroup.section,
  groupSpecialization: academicGroup.specialization,
  startsAt: exam.startsAt,
  endsAt: exam.endsAt,
  semester: exam.semester,
  status: exam.status,
  isPublished: exam.isPublished,
  notes: exam.notes,
};

export async function listExamsForManager(filters: {
  departmentId?: string | null;
  from?: Date;
  to?: Date;
  semester?: Semester;
}): Promise<(ExamRow & { departmentId: string })[]> {
  const conditions: SQL[] = [];
  if (filters.departmentId) {
    conditions.push(eq(course.departmentId, filters.departmentId));
  }
  if (filters.from) {
    conditions.push(gt(exam.endsAt, filters.from));
  }
  if (filters.to) {
    conditions.push(lt(exam.startsAt, filters.to));
  }
  if (filters.semester) {
    conditions.push(eq(exam.semester, filters.semester));
  }

  return db
    .select(managedExamSelection)
    .from(exam)
    .innerJoin(course, eq(exam.courseId, course.id))
    .innerJoin(academicGroup, eq(exam.groupId, academicGroup.id))
    .where(conditions.length > 0 ? and(...conditions) : undefined)
    .orderBy(asc(exam.startsAt));
}

// D-04: published exams occupying a room during a week. Cancelled exams no
// longer occupy the room, but they are still published for display elsewhere.
export async function listPublishedExamsForRoom(input: { roomId: string; from: Date; to: Date }) {
  return db
    .select({
      id: exam.id,
      courseCode: course.code,
      courseName: course.name,
      groupId: exam.groupId,
      groupName: academicGroup.name,
      groupSection: academicGroup.section,
      groupSpecialization: academicGroup.specialization,
      startsAt: exam.startsAt,
      endsAt: exam.endsAt,
      status: exam.status,
    })
    .from(examRoom)
    .innerJoin(exam, eq(examRoom.examId, exam.id))
    .innerJoin(course, eq(exam.courseId, course.id))
    .innerJoin(academicGroup, eq(exam.groupId, academicGroup.id))
    .where(
      and(
        eq(examRoom.roomId, input.roomId),
        eq(exam.isPublished, true),
        eq(exam.status, 'SCHEDULED'),
        gt(exam.endsAt, input.from),
        lt(exam.startsAt, input.to),
      ),
    )
    .orderBy(asc(exam.startsAt));
}

export async function findExamById(id: string): Promise<ManagedExam | undefined> {
  const rows = await db
    .select(managedExamSelection)
    .from(exam)
    .innerJoin(course, eq(exam.courseId, course.id))
    .innerJoin(academicGroup, eq(exam.groupId, academicGroup.id))
    .where(eq(exam.id, id))
    .limit(1);
  const row = rows[0];
  if (!row) {
    return undefined;
  }
  const [rooms, invigilators] = await Promise.all([
    listRoomsForExams([id]),
    listExamInvigilators(id),
  ]);
  return { ...row, rooms, invigilators };
}

export async function createExamRecord(input: {
  courseId: string;
  groupId: string;
  startsAt: Date;
  endsAt: Date;
  semester: Semester;
  notes?: string | null;
}) {
  const rows = await db
    .insert(exam)
    .values({
      courseId: input.courseId,
      groupId: input.groupId,
      startsAt: input.startsAt,
      endsAt: input.endsAt,
      semester: input.semester,
      notes: input.notes ?? null,
      isPublished: false,
    })
    .returning({ id: exam.id });
  return rows[0]!.id;
}

export async function updateExamRecord(
  id: string,
  input: {
    courseId: string;
    groupId: string;
    startsAt: Date;
    endsAt: Date;
    semester: Semester;
    notes?: string | null;
  },
) {
  await db
    .update(exam)
    .set({
      courseId: input.courseId,
      groupId: input.groupId,
      startsAt: input.startsAt,
      endsAt: input.endsAt,
      semester: input.semester,
      notes: input.notes ?? null,
      updatedAt: new Date(),
    })
    .where(eq(exam.id, id));
}

export async function deleteExamRecord(id: string) {
  await db.delete(exam).where(eq(exam.id, id));
}

export async function setExamPublished(id: string, isPublished: boolean) {
  await db.update(exam).set({ isPublished, updatedAt: new Date() }).where(eq(exam.id, id));
}

export async function replaceExamRooms(
  examId: string,
  rooms: { roomId: string; section?: string | null; subgroup?: string | null }[],
) {
  await db.transaction(async (tx) => {
    await tx.delete(examRoom).where(eq(examRoom.examId, examId));
    if (rooms.length > 0) {
      await tx.insert(examRoom).values(
        rooms.map((entry) => ({
          examId,
          roomId: entry.roomId,
          section: entry.section ?? null,
          subgroup: entry.subgroup ?? null,
        })),
      );
    }
  });
}

export async function replaceExamInvigilators(examId: string, teacherIds: string[]) {
  await db.transaction(async (tx) => {
    await tx.delete(examInvigilator).where(eq(examInvigilator.examId, examId));
    if (teacherIds.length > 0) {
      await tx
        .insert(examInvigilator)
        .values(teacherIds.map((teacherId) => ({ examId, teacherId, roomId: null })));
    }
  });
}

export async function listExamInvigilators(examId: string): Promise<ExamInvigilatorRow[]> {
  return listInvigilatorsForExams([examId]);
}

export async function listInvigilatorsForExams(examIds: string[]): Promise<ExamInvigilatorRow[]> {
  if (examIds.length === 0) {
    return [];
  }
  return db
    .select({
      examId: examInvigilator.examId,
      teacherId: examInvigilator.teacherId,
      teacherName: user.name,
      roomId: examInvigilator.roomId,
    })
    .from(examInvigilator)
    .innerJoin(user, eq(examInvigilator.teacherId, user.id))
    .where(inArray(examInvigilator.examId, examIds))
    .orderBy(asc(user.name));
}

export async function findExamGroupConflicts(input: {
  groupId: string;
  specialization: string | null;
  section: string | null;
  startsAt: Date;
  endsAt: Date;
  excludeExamId?: string;
}) {
  const conditions: SQL[] = [
    lt(exam.startsAt, input.endsAt),
    gt(exam.endsAt, input.startsAt),
    eq(exam.status, 'SCHEDULED'),
  ];
  if (input.excludeExamId) {
    conditions.push(ne(exam.id, input.excludeExamId));
  }

  const sameGroup = eq(exam.groupId, input.groupId);
  const sameSection =
    input.specialization && input.section
      ? and(
          eq(academicGroup.specialization, input.specialization),
          eq(academicGroup.section, input.section),
        )
      : undefined;
  conditions.push(sameSection ? (or(sameGroup, sameSection) as SQL) : sameGroup);

  return db
    .select({
      id: exam.id,
      courseCode: course.code,
      groupName: academicGroup.name,
      startsAt: exam.startsAt,
    })
    .from(exam)
    .innerJoin(course, eq(exam.courseId, course.id))
    .innerJoin(academicGroup, eq(exam.groupId, academicGroup.id))
    .where(and(...conditions));
}

export async function findExamRoomConflicts(input: {
  roomIds: string[];
  startsAt: Date;
  endsAt: Date;
  excludeExamId?: string;
}) {
  if (input.roomIds.length === 0) {
    return [] as { roomId: string; roomName: string; source: string }[];
  }

  const examConditions: SQL[] = [
    inArray(examRoom.roomId, input.roomIds),
    lt(exam.startsAt, input.endsAt),
    gt(exam.endsAt, input.startsAt),
    eq(exam.status, 'SCHEDULED'),
  ];
  if (input.excludeExamId) {
    examConditions.push(ne(exam.id, input.excludeExamId));
  }

  const [examConflicts, classConflicts] = await Promise.all([
    db
      .select({
        roomId: examRoom.roomId,
        roomName: room.name,
        source: course.code,
      })
      .from(examRoom)
      .innerJoin(exam, eq(examRoom.examId, exam.id))
      .innerJoin(course, eq(exam.courseId, course.id))
      .innerJoin(room, eq(examRoom.roomId, room.id))
      .where(and(...examConditions)),
    db
      .select({
        roomId: classSession.roomId,
        roomName: room.name,
        source: course.code,
      })
      .from(classSession)
      .innerJoin(course, eq(classSession.courseId, course.id))
      .innerJoin(room, eq(classSession.roomId, room.id))
      .where(
        and(
          inArray(classSession.roomId, input.roomIds),
          eq(classSession.status, 'SCHEDULED'),
          lt(classSession.startsAt, input.endsAt),
          gt(classSession.endsAt, input.startsAt),
        ),
      ),
  ]);

  return [...examConflicts, ...classConflicts];
}

export async function findExamTeacherConflicts(input: {
  teacherIds: string[];
  startsAt: Date;
  endsAt: Date;
  excludeExamId?: string;
}) {
  if (input.teacherIds.length === 0) {
    return [] as { teacherId: string; teacherName: string; source: string }[];
  }

  const examConditions: SQL[] = [
    inArray(examInvigilator.teacherId, input.teacherIds),
    lt(exam.startsAt, input.endsAt),
    gt(exam.endsAt, input.startsAt),
    eq(exam.status, 'SCHEDULED'),
  ];
  if (input.excludeExamId) {
    examConditions.push(ne(exam.id, input.excludeExamId));
  }

  const [examConflicts, classConflicts] = await Promise.all([
    db
      .select({
        teacherId: examInvigilator.teacherId,
        teacherName: user.name,
        source: course.code,
      })
      .from(examInvigilator)
      .innerJoin(exam, eq(examInvigilator.examId, exam.id))
      .innerJoin(course, eq(exam.courseId, course.id))
      .innerJoin(user, eq(examInvigilator.teacherId, user.id))
      .where(and(...examConditions)),
    db
      .select({
        teacherId: classSession.teacherId,
        teacherName: user.name,
        source: course.code,
      })
      .from(classSession)
      .innerJoin(course, eq(classSession.courseId, course.id))
      .innerJoin(user, eq(classSession.teacherId, user.id))
      .where(
        and(
          inArray(classSession.teacherId, input.teacherIds),
          eq(classSession.status, 'SCHEDULED'),
          lt(classSession.startsAt, input.endsAt),
          gt(classSession.endsAt, input.startsAt),
        ),
      ),
  ]);

  return [...examConflicts, ...classConflicts];
}

export async function countActiveGroupStudents(groupId: string): Promise<number> {
  const rows = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(user)
    .where(and(eq(user.groupId, groupId), eq(user.role, 'STUDENT'), eq(user.status, 'ACTIVE')));
  return rows[0]?.count ?? 0;
}

export async function getRoomsByIds(ids: string[]) {
  if (ids.length === 0) {
    return [];
  }
  return db.select().from(room).where(inArray(room.id, ids)).orderBy(asc(room.name));
}

export async function listRoomsForSlot(input: {
  departmentId?: string | null;
  startsAt: Date;
  endsAt: Date;
}) {
  const rooms = await db
    .select()
    .from(room)
    .where(
      input.departmentId
        ? (or(eq(room.departmentId, input.departmentId), isNull(room.departmentId)) as SQL)
        : undefined,
    )
    .orderBy(asc(room.name));

  const conflicts = await findExamRoomConflicts({
    roomIds: rooms.map((entry) => entry.id),
    startsAt: input.startsAt,
    endsAt: input.endsAt,
  });
  const busy = new Set(conflicts.map((entry) => entry.roomId));
  return rooms.filter((entry) => !busy.has(entry.id));
}

export async function listTeachersForSlot(input: {
  departmentId?: string | null;
  courseId: string;
  startsAt: Date;
  endsAt: Date;
}) {
  const teachers = await db
    .select({
      id: user.id,
      name: user.name,
      firstName: user.firstName,
      lastName: user.lastName,
      departmentId: user.departmentId,
    })
    .from(user)
    .where(
      and(
        eq(user.role, 'TEACHER'),
        eq(user.status, 'ACTIVE'),
        input.departmentId ? eq(user.departmentId, input.departmentId) : undefined,
      ),
    )
    .orderBy(asc(user.lastName), asc(user.firstName));

  const [conflicts, courseSessions] = await Promise.all([
    findExamTeacherConflicts({
      teacherIds: teachers.map((entry) => entry.id),
      startsAt: input.startsAt,
      endsAt: input.endsAt,
    }),
    db
      .select({
        teacherId: classSession.teacherId,
        replacementTeacherId: classSession.replacementTeacherId,
      })
      .from(classSession)
      .where(eq(classSession.courseId, input.courseId)),
  ]);

  const busy = new Set(conflicts.map((entry) => entry.teacherId));
  const courseTeachers = new Set<string>();
  for (const entry of courseSessions) {
    courseTeachers.add(entry.teacherId);
    if (entry.replacementTeacherId) {
      courseTeachers.add(entry.replacementTeacherId);
    }
  }

  return teachers
    .filter((entry) => !busy.has(entry.id))
    .map((entry) => ({ ...entry, isCourseTeacher: courseTeachers.has(entry.id) }))
    .sort((a, b) => Number(b.isCourseTeacher) - Number(a.isCourseTeacher));
}

export async function listCourseTeacherIds(courseId: string): Promise<string[]> {
  const rows = await db
    .select({
      teacherId: classSession.teacherId,
      replacementTeacherId: classSession.replacementTeacherId,
    })
    .from(classSession)
    .where(eq(classSession.courseId, courseId));
  const ids = new Set<string>();
  for (const row of rows) {
    ids.add(row.teacherId);
    if (row.replacementTeacherId) {
      ids.add(row.replacementTeacherId);
    }
  }
  return [...ids];
}
