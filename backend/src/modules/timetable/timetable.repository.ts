import { and, asc, desc, eq, gt, inArray, isNull, lt, ne, or, type SQL } from 'drizzle-orm';
import { db } from '../../shared/db.js';
import { alias } from 'drizzle-orm/pg-core';
import { user } from '../auth/auth.schema.js';
import { academicGroup } from '../departments/departments.schema.js';
import { classSession, course, room, teacherAbsence } from './timetable.schema.js';

const substituteUser = alias(user, 'substitute');

const sessionSelection = {
  id: classSession.id,
  courseId: classSession.courseId,
  courseCode: course.code,
  courseName: course.name,
  departmentId: course.departmentId,
  teacherId: classSession.teacherId,
  teacherName: user.name,
  groupId: classSession.groupId,
  groupName: academicGroup.name,
  roomId: classSession.roomId,
  roomName: room.name,
  startsAt: classSession.startsAt,
  endsAt: classSession.endsAt,
  sessionType: classSession.sessionType,
  semester: classSession.semester,
  status: classSession.status,
  isPublished: classSession.isPublished,
};

export type TimetableSession = {
  id: string;
  courseId: string;
  courseCode: string;
  courseName: string;
  departmentId: string;
  teacherId: string;
  teacherName: string;
  groupId: string;
  groupName: string;
  roomId: string;
  roomName: string;
  startsAt: Date;
  endsAt: Date;
  sessionType: 'LECTURE' | 'TUTORIAL' | 'PRACTICAL';
  semester: 'S1' | 'S2';
  status: 'SCHEDULED' | 'CANCELLED';
  isPublished: boolean;
};

export type SessionFilters = {
  from?: Date;
  to?: Date;
  departmentId?: string;
  departmentIds?: string[];
  groupId?: string;
  teacherId?: string;
  roomId?: string;
  courseId?: string;
  semester?: 'S1' | 'S2';
  publishedOnly?: boolean;
};

export type SessionOverlapInput = {
  teacherId: string;
  roomId: string;
  groupId: string;
  startsAt: Date;
  endsAt: Date;
};

function sessionQuery() {
  return db
    .select(sessionSelection)
    .from(classSession)
    .innerJoin(course, eq(classSession.courseId, course.id))
    .innerJoin(user, eq(classSession.teacherId, user.id))
    .innerJoin(academicGroup, eq(classSession.groupId, academicGroup.id))
    .innerJoin(room, eq(classSession.roomId, room.id));
}

export async function listSessions(filters: SessionFilters): Promise<TimetableSession[]> {
  const conditions: SQL[] = [];

  if (filters.from) {
    conditions.push(gt(classSession.endsAt, filters.from));
  }
  if (filters.to) {
    conditions.push(lt(classSession.startsAt, filters.to));
  }
  if (filters.departmentId) {
    conditions.push(eq(course.departmentId, filters.departmentId));
  }
  if (filters.departmentIds) {
    if (filters.departmentIds.length === 0) return [];
    conditions.push(inArray(course.departmentId, filters.departmentIds));
  }
  if (filters.groupId) {
    conditions.push(eq(classSession.groupId, filters.groupId));
  }
  if (filters.teacherId) {
    conditions.push(eq(classSession.teacherId, filters.teacherId));
  }
  if (filters.roomId) {
    conditions.push(eq(classSession.roomId, filters.roomId));
  }
  if (filters.courseId) {
    conditions.push(eq(classSession.courseId, filters.courseId));
  }
  if (filters.semester) {
    conditions.push(eq(classSession.semester, filters.semester));
  }
  if (filters.publishedOnly) {
    conditions.push(eq(classSession.isPublished, true));
  }

  const rows = await sessionQuery()
    .where(conditions.length > 0 ? and(...conditions) : undefined)
    .orderBy(asc(classSession.startsAt));

  return rows;
}

export async function findSessionById(id: string): Promise<TimetableSession | undefined> {
  const rows = await sessionQuery().where(eq(classSession.id, id)).limit(1);
  return rows[0];
}

export async function findConflictingSessions(
  input: SessionOverlapInput,
  excludeSessionId?: string,
): Promise<TimetableSession[]> {
  const conditions: SQL[] = [
    eq(classSession.status, 'SCHEDULED'),
    lt(classSession.startsAt, input.endsAt),
    gt(classSession.endsAt, input.startsAt),
    or(
      eq(classSession.teacherId, input.teacherId),
      eq(classSession.roomId, input.roomId),
      eq(classSession.groupId, input.groupId),
    ) as SQL,
  ];

  if (excludeSessionId) {
    conditions.push(ne(classSession.id, excludeSessionId));
  }

  return sessionQuery()
    .where(and(...conditions))
    .orderBy(asc(classSession.startsAt));
}

export async function createSessionRecord(input: {
  courseId: string;
  teacherId: string;
  groupId: string;
  roomId: string;
  startsAt: Date;
  endsAt: Date;
  sessionType: 'LECTURE' | 'TUTORIAL' | 'PRACTICAL';
  semester: 'S1' | 'S2';
}): Promise<string> {
  const rows = await db.insert(classSession).values(input).returning({ id: classSession.id });
  const created = rows[0];
  if (!created) {
    throw new Error('Created session could not be read');
  }
  return created.id;
}

export async function updateSessionRecord(
  id: string,
  patch: Partial<{
    courseId: string;
    teacherId: string;
    groupId: string;
    roomId: string;
    startsAt: Date;
    endsAt: Date;
    status: 'SCHEDULED' | 'CANCELLED';
    sessionType: 'LECTURE' | 'TUTORIAL' | 'PRACTICAL';
    semester: 'S1' | 'S2';
    isPublished: boolean;
    qrToken: string | null;
    qrExpiresAt: Date | null;
  }>,
): Promise<void> {
  await db
    .update(classSession)
    .set({ ...patch, updatedAt: new Date() })
    .where(eq(classSession.id, id));
}

export async function findSessionQrRecord(id: string) {
  const rows = await db
    .select({
      id: classSession.id,
      groupId: classSession.groupId,
      teacherId: classSession.teacherId,
      courseId: classSession.courseId,
      startsAt: classSession.startsAt,
      endsAt: classSession.endsAt,
      status: classSession.status,
      qrToken: classSession.qrToken,
      qrExpiresAt: classSession.qrExpiresAt,
    })
    .from(classSession)
    .where(eq(classSession.id, id))
    .limit(1);
  return rows[0];
}

export async function findSessionByQrToken(token: string) {
  const rows = await db
    .select({
      id: classSession.id,
      groupId: classSession.groupId,
      teacherId: classSession.teacherId,
      courseId: classSession.courseId,
      startsAt: classSession.startsAt,
      endsAt: classSession.endsAt,
      status: classSession.status,
      qrToken: classSession.qrToken,
      qrExpiresAt: classSession.qrExpiresAt,
    })
    .from(classSession)
    .where(eq(classSession.qrToken, token))
    .limit(1);
  return rows[0];
}

// Enrolled modules are derived from the published sessions of the student's
// group. These are exactly the modules the student can access resources for.
export async function listEnrolledCourseIds(
  groupId: string,
  semester?: 'S1' | 'S2',
): Promise<string[]> {
  const conditions: SQL[] = [
    eq(classSession.groupId, groupId),
    // Only published, non-cancelled sessions define the modules a student is
    // enrolled in and can therefore access resources for.
    eq(classSession.isPublished, true),
    ne(classSession.status, 'CANCELLED'),
  ];
  if (semester) {
    conditions.push(eq(classSession.semester, semester));
  }

  const rows = await db
    .selectDistinct({ courseId: classSession.courseId })
    .from(classSession)
    .where(and(...conditions));
  return rows.map((row) => row.courseId);
}

export async function deleteSessionRecord(id: string): Promise<void> {
  await db.delete(classSession).where(eq(classSession.id, id));
}

export async function listRooms(departmentIds?: string[]) {
  if (departmentIds && departmentIds.length === 0) return [];
  const condition = departmentIds
    ? or(isNull(room.departmentId), inArray(room.departmentId, departmentIds))
    : undefined;

  return db.select().from(room).where(condition).orderBy(asc(room.name));
}

export async function findRoomById(id: string) {
  const rows = await db.select().from(room).where(eq(room.id, id)).limit(1);
  return rows[0];
}

export async function createRoomRecord(input: {
  name: string;
  building?: string;
  capacity?: number;
  departmentId: string | null;
}) {
  const rows = await db.insert(room).values(input).returning();
  return rows[0];
}

export async function listCourses(departmentId?: string | string[]) {
  if (Array.isArray(departmentId) && departmentId.length === 0) return [];
  return db
    .select()
    .from(course)
    .where(
      Array.isArray(departmentId)
        ? inArray(course.departmentId, departmentId)
        : departmentId
          ? eq(course.departmentId, departmentId)
          : undefined,
    )
    .orderBy(asc(course.code));
}

export async function createTeacherAbsenceRecord(input: {
  departmentId: string;
  teacherId: string;
  startsAt: Date;
  endsAt: Date;
  reason: string;
  substituteTeacherId: string | null;
  recordedById: string;
}) {
  const [record] = await db.insert(teacherAbsence).values(input).returning();
  return record;
}

export async function listTeacherAbsenceRecords(departmentId: string) {
  return db
    .select({
      id: teacherAbsence.id,
      departmentId: teacherAbsence.departmentId,
      teacherId: teacherAbsence.teacherId,
      teacherName: user.name,
      startsAt: teacherAbsence.startsAt,
      endsAt: teacherAbsence.endsAt,
      reason: teacherAbsence.reason,
      substituteTeacherId: teacherAbsence.substituteTeacherId,
      substituteTeacherName: substituteUser.name,
      recordedById: teacherAbsence.recordedById,
      createdAt: teacherAbsence.createdAt,
    })
    .from(teacherAbsence)
    .innerJoin(user, eq(user.id, teacherAbsence.teacherId))
    .leftJoin(substituteUser, eq(substituteUser.id, teacherAbsence.substituteTeacherId))
    .where(eq(teacherAbsence.departmentId, departmentId))
    .orderBy(desc(teacherAbsence.startsAt));
}

export async function findSessionsAffectedByAbsence(input: {
  departmentId: string;
  teacherId: string;
  startsAt: Date;
  endsAt: Date;
}) {
  return db
    .select(sessionSelection)
    .from(classSession)
    .innerJoin(course, eq(classSession.courseId, course.id))
    .innerJoin(user, eq(classSession.teacherId, user.id))
    .innerJoin(academicGroup, eq(classSession.groupId, academicGroup.id))
    .innerJoin(room, eq(classSession.roomId, room.id))
    .where(
      and(
        eq(course.departmentId, input.departmentId),
        eq(classSession.teacherId, input.teacherId),
        ne(classSession.status, 'CANCELLED'),
        gt(classSession.endsAt, input.startsAt),
        lt(classSession.startsAt, input.endsAt),
      ),
    )
    .orderBy(asc(classSession.startsAt));
}

export async function findCourseById(id: string) {
  const rows = await db.select().from(course).where(eq(course.id, id)).limit(1);
  return rows[0];
}

export async function createCourseRecord(input: {
  code: string;
  name: string;
  level?: string;
  teachingHours?: number;
  absenceThreshold?: number;
  departmentId: string;
}) {
  const rows = await db.insert(course).values(input).returning();
  return rows[0];
}
