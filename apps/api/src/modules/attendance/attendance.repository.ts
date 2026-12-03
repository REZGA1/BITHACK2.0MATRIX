import { and, asc, desc, eq, gte, lte, sql, type SQL } from 'drizzle-orm';
import { db } from '../../shared/db.js';
import { user } from '../auth/auth.schema.js';
import { academicGroup } from '../departments/departments.schema.js';
import { classSession, course } from '../timetable/timetable.schema.js';
import { attendanceRecord } from './attendance.schema.js';

export type GroupStudent = {
  id: string;
  firstName: string;
  lastName: string;
  name: string;
  email: string;
};

export type SessionAttendanceRow = {
  studentId: string;
  firstName: string;
  lastName: string;
  name: string;
  status: 'PRESENT' | 'ABSENT' | 'LATE' | 'EXCUSED';
  recordedAt: Date;
};

export type StudentAttendanceRow = {
  sessionId: string;
  courseCode: string;
  courseName: string;
  startsAt: Date;
  status: 'PRESENT' | 'ABSENT' | 'LATE' | 'EXCUSED';
};

export type StudentSummaryRow = {
  courseCode: string;
  courseName: string;
  total: number;
  present: number;
  late: number;
  absent: number;
  excused: number;
};

export type AttendanceStatsFilters = {
  departmentId?: string;
  teacherId?: string;
  groupId?: string;
  courseId?: string;
  studentId?: string;
  from?: Date;
  to?: Date;
};

export type AttendanceStatsRow = {
  studentId: string;
  studentName: string;
  groupId: string;
  groupName: string;
  courseCode: string;
  courseName: string;
  total: number;
  present: number;
  late: number;
  absent: number;
  excused: number;
};

export async function listGroupStudents(groupId: string): Promise<GroupStudent[]> {
  return db
    .select({
      id: user.id,
      firstName: user.firstName,
      lastName: user.lastName,
      name: user.name,
      email: user.email,
    })
    .from(user)
    .where(and(eq(user.groupId, groupId), eq(user.role, 'STUDENT'), eq(user.status, 'ACTIVE')))
    .orderBy(asc(user.lastName), asc(user.firstName));
}

export async function listSessionAttendance(sessionId: string): Promise<SessionAttendanceRow[]> {
  return db
    .select({
      studentId: attendanceRecord.studentId,
      firstName: user.firstName,
      lastName: user.lastName,
      name: user.name,
      status: attendanceRecord.status,
      recordedAt: attendanceRecord.recordedAt,
    })
    .from(attendanceRecord)
    .innerJoin(user, eq(attendanceRecord.studentId, user.id))
    .where(eq(attendanceRecord.sessionId, sessionId))
    .orderBy(asc(user.lastName), asc(user.firstName));
}

export async function upsertAttendanceRecords(input: {
  sessionId: string;
  recordedById: string;
  records: { studentId: string; status: 'PRESENT' | 'ABSENT' | 'LATE' | 'EXCUSED' }[];
}): Promise<void> {
  await db.transaction(async (tx) => {
    for (const record of input.records) {
      await tx
        .insert(attendanceRecord)
        .values({
          sessionId: input.sessionId,
          studentId: record.studentId,
          status: record.status,
          recordedById: input.recordedById,
        })
        .onConflictDoUpdate({
          target: [attendanceRecord.sessionId, attendanceRecord.studentId],
          set: {
            status: record.status,
            recordedById: input.recordedById,
            recordedAt: new Date(),
            updatedAt: new Date(),
          },
        });
    }
  });
}

export async function listStudentAttendance(studentId: string): Promise<StudentAttendanceRow[]> {
  return db
    .select({
      sessionId: classSession.id,
      courseCode: course.code,
      courseName: course.name,
      startsAt: classSession.startsAt,
      status: attendanceRecord.status,
    })
    .from(attendanceRecord)
    .innerJoin(classSession, eq(attendanceRecord.sessionId, classSession.id))
    .innerJoin(course, eq(classSession.courseId, course.id))
    .where(eq(attendanceRecord.studentId, studentId))
    .orderBy(desc(classSession.startsAt))
    .limit(300);
}

export async function getStudentSummary(studentId: string): Promise<StudentSummaryRow[]> {
  const rows = await db
    .select({
      courseCode: course.code,
      courseName: course.name,
      total: sql<number>`count(*)::int`,
      present: sql<number>`count(*) filter (where ${attendanceRecord.status} = 'PRESENT')::int`,
      late: sql<number>`count(*) filter (where ${attendanceRecord.status} = 'LATE')::int`,
      absent: sql<number>`count(*) filter (where ${attendanceRecord.status} = 'ABSENT')::int`,
      excused: sql<number>`count(*) filter (where ${attendanceRecord.status} = 'EXCUSED')::int`,
    })
    .from(attendanceRecord)
    .innerJoin(classSession, eq(attendanceRecord.sessionId, classSession.id))
    .innerJoin(course, eq(classSession.courseId, course.id))
    .where(eq(attendanceRecord.studentId, studentId))
    .groupBy(course.code, course.name)
    .orderBy(asc(course.name));

  return rows;
}

export async function getAttendanceStats(
  filters: AttendanceStatsFilters,
): Promise<AttendanceStatsRow[]> {
  const conditions: SQL[] = [];

  if (filters.departmentId) {
    conditions.push(eq(course.departmentId, filters.departmentId));
  }
  if (filters.teacherId) {
    conditions.push(eq(classSession.teacherId, filters.teacherId));
  }
  if (filters.groupId) {
    conditions.push(eq(classSession.groupId, filters.groupId));
  }
  if (filters.courseId) {
    conditions.push(eq(classSession.courseId, filters.courseId));
  }
  if (filters.studentId) {
    conditions.push(eq(attendanceRecord.studentId, filters.studentId));
  }
  if (filters.from) {
    conditions.push(gte(classSession.startsAt, filters.from));
  }
  if (filters.to) {
    conditions.push(lte(classSession.startsAt, filters.to));
  }

  return db
    .select({
      studentId: attendanceRecord.studentId,
      studentName: user.name,
      groupId: classSession.groupId,
      groupName: academicGroup.name,
      courseCode: course.code,
      courseName: course.name,
      total: sql<number>`count(*)::int`,
      present: sql<number>`count(*) filter (where ${attendanceRecord.status} = 'PRESENT')::int`,
      late: sql<number>`count(*) filter (where ${attendanceRecord.status} = 'LATE')::int`,
      absent: sql<number>`count(*) filter (where ${attendanceRecord.status} = 'ABSENT')::int`,
      excused: sql<number>`count(*) filter (where ${attendanceRecord.status} = 'EXCUSED')::int`,
    })
    .from(attendanceRecord)
    .innerJoin(classSession, eq(attendanceRecord.sessionId, classSession.id))
    .innerJoin(course, eq(classSession.courseId, course.id))
    .innerJoin(academicGroup, eq(classSession.groupId, academicGroup.id))
    .innerJoin(user, eq(attendanceRecord.studentId, user.id))
    .where(conditions.length > 0 ? and(...conditions) : undefined)
    .groupBy(
      attendanceRecord.studentId,
      user.name,
      classSession.groupId,
      academicGroup.name,
      course.code,
      course.name,
    )
    .orderBy(asc(user.name), asc(course.name));
}
