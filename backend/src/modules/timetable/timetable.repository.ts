import {
  and,
  asc,
  count,
  eq,
  gt,
  inArray,
  isNotNull,
  isNull,
  lt,
  ne,
  or,
  sql,
  type SQL,
} from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';
import { db } from '../../shared/db.js';
import type { Semester, SessionStatus, SessionType, WeekParity } from '../auth/auth.constants.js';
import { user } from '../auth/auth.schema.js';
import { academicGroup, department } from '../departments/departments.schema.js';
import { classSession, course, room } from './timetable.schema.js';

const replacementTeacher = alias(user, 'replacement_teacher');
const originalSession = alias(classSession, 'original_session');
const attributedBy = alias(user, 'room_attributed_by');

const sessionSelection = {
  id: classSession.id,
  courseId: classSession.courseId,
  courseCode: course.code,
  courseName: course.name,
  departmentId: course.departmentId,
  teacherId: classSession.teacherId,
  teacherName: sql<string>`coalesce(${replacementTeacher.name}, ${user.name})`,
  originalTeacherName: user.name,
  replacementTeacherId: classSession.replacementTeacherId,
  replacementTeacherName: replacementTeacher.name,
  groupId: classSession.groupId,
  groupName: academicGroup.name,
  groupSpecialization: academicGroup.specialization,
  groupSection: academicGroup.section,
  roomId: classSession.roomId,
  roomName: room.name,
  startsAt: classSession.startsAt,
  endsAt: classSession.endsAt,
  sessionType: classSession.sessionType,
  semester: classSession.semester,
  status: classSession.status,
  isPublished: classSession.isPublished,
  weekParity: classSession.weekParity,
  subgroup: classSession.subgroup,
  originalSessionId: classSession.originalSessionId,
  originalSessionStartsAt: originalSession.startsAt,
  attendanceOpenedAt: classSession.attendanceOpenedAt,
  attendanceClosedAt: classSession.attendanceClosedAt,
  teacherAbsencePresumedAt: classSession.teacherAbsencePresumedAt,
};

export type TimetableSession = {
  id: string;
  courseId: string;
  courseCode: string;
  courseName: string;
  departmentId: string;
  teacherId: string;
  teacherName: string;
  originalTeacherName: string;
  replacementTeacherId: string | null;
  replacementTeacherName: string | null;
  groupId: string;
  groupName: string;
  groupSpecialization: string | null;
  groupSection: string | null;
  roomId: string;
  roomName: string;
  startsAt: Date;
  endsAt: Date;
  sessionType: SessionType;
  semester: Semester;
  status: SessionStatus;
  isPublished: boolean;
  weekParity: WeekParity;
  subgroup: string | null;
  originalSessionId: string | null;
  originalSessionStartsAt: Date | null;
  attendanceOpenedAt: Date | null;
  attendanceClosedAt: Date | null;
  teacherAbsencePresumedAt: Date | null;
};

export type SessionFilters = {
  from?: Date;
  to?: Date;
  departmentId?: string;
  groupId?: string;
  teacherId?: string;
  roomId?: string;
  courseId?: string;
  specialization?: string;
  semester?: Semester;
  publishedOnly?: boolean;
};

export type SessionOverlapInput = {
  teacherId: string;
  roomId: string;
  groupId: string;
  startsAt: Date;
  endsAt: Date;
  replacementTeacherId?: string | null;
};

function sessionQuery() {
  return db
    .select(sessionSelection)
    .from(classSession)
    .innerJoin(course, eq(classSession.courseId, course.id))
    .innerJoin(user, eq(classSession.teacherId, user.id))
    .leftJoin(replacementTeacher, eq(classSession.replacementTeacherId, replacementTeacher.id))
    .leftJoin(originalSession, eq(classSession.originalSessionId, originalSession.id))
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
  if (filters.groupId) {
    conditions.push(eq(classSession.groupId, filters.groupId));
  }
  if (filters.teacherId) {
    conditions.push(
      or(
        eq(classSession.teacherId, filters.teacherId),
        eq(classSession.replacementTeacherId, filters.teacherId),
      ) as SQL,
    );
  }
  if (filters.roomId) {
    conditions.push(eq(classSession.roomId, filters.roomId));
  }
  if (filters.courseId) {
    conditions.push(eq(classSession.courseId, filters.courseId));
  }
  if (filters.specialization) {
    conditions.push(eq(academicGroup.specialization, filters.specialization));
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

// Student scope: the home group plus every active academic-debt registration.
// The student id always comes from the authenticated session, never the client.
export async function listStudentSessions(input: {
  studentId: string;
  groupId: string;
  from?: Date;
  to?: Date;
  semester?: Semester;
  subgroup?: string | null;
}): Promise<TimetableSession[]> {
  const conditions: SQL[] = [
    eq(classSession.isPublished, true),
    or(
      eq(classSession.groupId, input.groupId),
      sql`exists (
        select 1 from student_debt
        where student_debt.student_id = ${input.studentId}
          and student_debt.course_id = ${classSession.courseId}
          and student_debt.group_id = ${classSession.groupId}
          and student_debt.status = 'ACTIVE'
      )`,
    ) as SQL,
  ];

  if (input.from) {
    conditions.push(gt(classSession.endsAt, input.from));
  }
  if (input.to) {
    conditions.push(lt(classSession.startsAt, input.to));
  }
  if (input.semester) {
    conditions.push(eq(classSession.semester, input.semester));
  }
  // A session with a TP sub-group is only visible to students of that
  // sub-group. Students without a sub-group only see general sessions.
  conditions.push(
    input.subgroup
      ? (or(isNull(classSession.subgroup), eq(classSession.subgroup, input.subgroup)) as SQL)
      : isNull(classSession.subgroup),
  );

  return sessionQuery()
    .where(and(...conditions))
    .orderBy(asc(classSession.startsAt));
}

export async function findSessionById(id: string): Promise<TimetableSession | undefined> {
  const rows = await sessionQuery().where(eq(classSession.id, id)).limit(1);
  return rows[0];
}

export async function findConflictingSessions(
  input: SessionOverlapInput,
  excludeSessionId?: string,
): Promise<TimetableSession[]> {
  const teacherIds = [input.teacherId, input.replacementTeacherId].filter(
    (value): value is string => Boolean(value),
  );

  const conditions: SQL[] = [
    eq(classSession.status, 'SCHEDULED'),
    lt(classSession.startsAt, input.endsAt),
    gt(classSession.endsAt, input.startsAt),
    or(
      inArray(classSession.teacherId, teacherIds),
      inArray(classSession.replacementTeacherId, teacherIds),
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
  sessionType: SessionType;
  semester: Semester;
  weekParity?: WeekParity;
  subgroup?: string | null;
  isPublished?: boolean;
  originalSessionId?: string | null;
  status?: SessionStatus;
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
    replacementTeacherId: string | null;
    groupId: string;
    roomId: string;
    startsAt: Date;
    endsAt: Date;
    status: SessionStatus;
    sessionType: SessionType;
    semester: Semester;
    isPublished: boolean;
    weekParity: WeekParity;
    subgroup: string | null;
    originalSessionId: string | null;
    qrToken: string | null;
    qrExpiresAt: Date | null;
    attendanceOpenedAt: Date | null;
    attendanceClosedAt: Date | null;
    teacherAbsencePresumedAt: Date | null;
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
      replacementTeacherId: classSession.replacementTeacherId,
      courseId: classSession.courseId,
      startsAt: classSession.startsAt,
      endsAt: classSession.endsAt,
      status: classSession.status,
      isPublished: classSession.isPublished,
      qrToken: classSession.qrToken,
      qrExpiresAt: classSession.qrExpiresAt,
      attendanceOpenedAt: classSession.attendanceOpenedAt,
      attendanceClosedAt: classSession.attendanceClosedAt,
      teacherAbsencePresumedAt: classSession.teacherAbsencePresumedAt,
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
      replacementTeacherId: classSession.replacementTeacherId,
      courseId: classSession.courseId,
      startsAt: classSession.startsAt,
      endsAt: classSession.endsAt,
      status: classSession.status,
      isPublished: classSession.isPublished,
      qrToken: classSession.qrToken,
      qrExpiresAt: classSession.qrExpiresAt,
      attendanceOpenedAt: classSession.attendanceOpenedAt,
      attendanceClosedAt: classSession.attendanceClosedAt,
      teacherAbsencePresumedAt: classSession.teacherAbsencePresumedAt,
    })
    .from(classSession)
    .where(eq(classSession.qrToken, token))
    .limit(1);
  return rows[0];
}

// Enrolled modules are derived from the published sessions of the student's
// group. Debt modules are added by the materials service.
export async function listEnrolledCourseIds(
  groupId: string,
  semester?: Semester,
): Promise<string[]> {
  const conditions: SQL[] = [
    eq(classSession.groupId, groupId),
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

export async function listRooms(departmentId?: string) {
  const condition = departmentId
    ? or(isNull(room.departmentId), eq(room.departmentId, departmentId))
    : undefined;

  return db
    .select({
      id: room.id,
      name: room.name,
      building: room.building,
      capacity: room.capacity,
      type: room.type,
      status: room.status,
      equipment: room.equipment,
      departmentId: room.departmentId,
      departmentName: department.name,
      attributedById: room.attributedById,
      attributedByName: attributedBy.name,
      attributedAt: room.attributedAt,
      createdAt: room.createdAt,
      updatedAt: room.updatedAt,
    })
    .from(room)
    .leftJoin(department, eq(room.departmentId, department.id))
    .leftJoin(attributedBy, eq(room.attributedById, attributedBy.id))
    .where(condition)
    .orderBy(asc(room.name));
}

export async function findRoomById(id: string) {
  const rows = await db.select().from(room).where(eq(room.id, id)).limit(1);
  return rows[0];
}

export async function createRoomRecord(input: {
  name: string;
  building?: string;
  capacity?: number;
  type?: 'AMPHI' | 'TD' | 'TP' | 'LABO';
  status?: 'AVAILABLE' | 'MAINTENANCE';
  equipment?: string;
  departmentId: string | null;
  attributedById?: string | null;
  attributedAt?: Date | null;
}) {
  const rows = await db.insert(room).values(input).returning();
  return rows[0];
}

export async function updateRoomAttributionRecord(
  id: string,
  input: { departmentId: string | null; attributedById: string; attributedAt: Date },
) {
  const rows = await db.update(room).set(input).where(eq(room.id, id)).returning();
  return rows[0];
}

// E-05 / RG-07: roster size per group, used by the conflict report.
export async function countActiveStudentsByGroup(
  departmentId?: string,
): Promise<Map<string, number>> {
  const conditions: SQL[] = [eq(user.role, 'STUDENT'), eq(user.status, 'ACTIVE')];
  if (departmentId) {
    conditions.push(eq(user.departmentId, departmentId));
  }
  const rows = await db
    .select({ groupId: user.groupId, value: count() })
    .from(user)
    .where(and(...conditions, isNotNull(user.groupId)))
    .groupBy(user.groupId);
  return new Map(
    rows
      .filter((row): row is { groupId: string; value: number } => Boolean(row.groupId))
      .map((row) => [row.groupId, Number(row.value)]),
  );
}

export async function listDepartmentGroups(departmentId: string) {
  return db
    .select({
      id: academicGroup.id,
      name: academicGroup.name,
      specialization: academicGroup.specialization,
      section: academicGroup.section,
      level: academicGroup.level,
      departmentId: academicGroup.departmentId,
    })
    .from(academicGroup)
    .where(eq(academicGroup.departmentId, departmentId))
    .orderBy(asc(academicGroup.name));
}

// Teachers who actually have at least one session in the department, including
// replacements. This keeps the A3 filter bar useful without exposing accounts.
export async function listDepartmentTeachers(departmentId: string) {
  return db
    .selectDistinct({ id: user.id, name: user.name })
    .from(classSession)
    .innerJoin(course, eq(classSession.courseId, course.id))
    .innerJoin(
      user,
      or(
        eq(classSession.teacherId, user.id),
        eq(classSession.replacementTeacherId, user.id),
      ) as SQL,
    )
    .where(eq(course.departmentId, departmentId))
    .orderBy(asc(user.name));
}

export async function listCourses(departmentId?: string) {
  return db
    .select()
    .from(course)
    .where(departmentId ? eq(course.departmentId, departmentId) : undefined)
    .orderBy(asc(course.code));
}

export async function findCourseById(id: string) {
  const rows = await db.select().from(course).where(eq(course.id, id)).limit(1);
  return rows[0];
}

export async function updateCourseRecord(
  id: string,
  patch: {
    absenceThreshold?: number;
    countAbsences?: boolean;
    countLectures?: boolean;
  },
) {
  const rows = await db.update(course).set(patch).where(eq(course.id, id)).returning();
  return rows[0];
}

export async function createCourseRecord(input: {
  code: string;
  name: string;
  level?: string;
  teachingHours?: number;
  absenceThreshold?: number;
  countAbsences?: boolean;
  countLectures?: boolean;
  departmentId: string;
}) {
  const rows = await db.insert(course).values(input).returning();
  return rows[0];
}

// Sessions that started at least 15 minutes ago and never opened attendance
// are candidates for the "teacher presumed absent" rule.
export async function listSessionsAwaitingTeacherPresence(now: Date) {
  const cutoff = new Date(now.getTime() - 15 * 60 * 1000);
  return db
    .select({
      id: classSession.id,
      courseId: classSession.courseId,
      groupId: classSession.groupId,
      teacherId: classSession.teacherId,
      replacementTeacherId: classSession.replacementTeacherId,
      startsAt: classSession.startsAt,
    })
    .from(classSession)
    .where(
      and(
        eq(classSession.status, 'SCHEDULED'),
        eq(classSession.isPublished, true),
        lt(classSession.startsAt, cutoff),
        isNull(classSession.attendanceOpenedAt),
        isNull(classSession.teacherAbsencePresumedAt),
      ),
    )
    .limit(100);
}
