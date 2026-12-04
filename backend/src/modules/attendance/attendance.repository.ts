import { and, asc, desc, eq, gte, lte, ne, sql, type SQL } from 'drizzle-orm';
import { db } from '../../shared/db.js';
import type { AttendanceMode, JustificationStatus } from '../auth/auth.constants.js';
import { user } from '../auth/auth.schema.js';
import { academicGroup } from '../departments/departments.schema.js';
import { classSession, course } from '../timetable/timetable.schema.js';
import { absenceAlert, absenceJustification, attendanceRecord } from './attendance.schema.js';

// A student only ever sees records for the official published timetable.
// Draft and cancelled sessions are excluded from history, absences and rates.
function studentVisibleSession() {
  return and(eq(classSession.isPublished, true), ne(classSession.status, 'CANCELLED'));
}

export type GroupStudent = {
  id: string;
  firstName: string;
  lastName: string;
  name: string;
  email: string;
};

export type SessionAttendanceRow = {
  attendanceId: string;
  studentId: string;
  firstName: string;
  lastName: string;
  name: string;
  status: 'PRESENT' | 'ABSENT' | 'LATE' | 'EXCUSED';
  mode: AttendanceMode;
  recordedAt: Date;
};

export type StudentAttendanceRow = {
  attendanceId: string;
  sessionId: string;
  courseId: string;
  courseCode: string;
  courseName: string;
  sessionType: 'LECTURE' | 'TUTORIAL' | 'PRACTICAL';
  startsAt: Date;
  status: 'PRESENT' | 'ABSENT' | 'LATE' | 'EXCUSED';
  mode: AttendanceMode;
  justificationStatus: JustificationStatus | null;
  justificationReason: string | null;
  justificationSubmittedAt: Date | null;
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
      attendanceId: attendanceRecord.id,
      studentId: attendanceRecord.studentId,
      firstName: user.firstName,
      lastName: user.lastName,
      name: user.name,
      status: attendanceRecord.status,
      mode: attendanceRecord.mode,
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
  mode?: AttendanceMode;
}): Promise<void> {
  await db.transaction(async (tx) => {
    for (const record of input.records) {
      await tx
        .insert(attendanceRecord)
        .values({
          sessionId: input.sessionId,
          studentId: record.studentId,
          status: record.status,
          mode: input.mode ?? 'MANUAL',
          recordedById: input.recordedById,
        })
        .onConflictDoUpdate({
          target: [attendanceRecord.sessionId, attendanceRecord.studentId],
          set: {
            status: record.status,
            mode: input.mode ?? 'MANUAL',
            recordedById: input.recordedById,
            recordedAt: new Date(),
            updatedAt: new Date(),
          },
        });
    }
  });
}

export async function findAttendanceForStudent(attendanceId: string, studentId: string) {
  const rows = await db
    .select({
      id: attendanceRecord.id,
      sessionId: attendanceRecord.sessionId,
      studentId: attendanceRecord.studentId,
      status: attendanceRecord.status,
      groupId: classSession.groupId,
      courseId: course.id,
      courseName: course.name,
      startsAt: classSession.startsAt,
    })
    .from(attendanceRecord)
    .innerJoin(classSession, eq(attendanceRecord.sessionId, classSession.id))
    .innerJoin(course, eq(classSession.courseId, course.id))
    .where(and(eq(attendanceRecord.id, attendanceId), eq(attendanceRecord.studentId, studentId)))
    .limit(1);
  return rows[0];
}

export async function getStudentContext(studentId: string) {
  const rows = await db
    .select({
      id: user.id,
      name: user.name,
      email: user.email,
      departmentId: user.departmentId,
      groupName: academicGroup.name,
    })
    .from(user)
    .leftJoin(academicGroup, eq(user.groupId, academicGroup.id))
    .where(eq(user.id, studentId))
    .limit(1);
  return rows[0];
}

export async function hasAbsenceAlert(studentId: string, courseId: string): Promise<boolean> {
  const rows = await db
    .select({ id: absenceAlert.id })
    .from(absenceAlert)
    .where(and(eq(absenceAlert.studentId, studentId), eq(absenceAlert.courseId, courseId)))
    .limit(1);
  return rows.length > 0;
}

export async function clearAbsenceAlert(studentId: string, courseId: string): Promise<void> {
  await db
    .delete(absenceAlert)
    .where(and(eq(absenceAlert.studentId, studentId), eq(absenceAlert.courseId, courseId)));
}

export async function createAbsenceAlertRecord(input: {
  studentId: string;
  courseId: string;
  sessionId?: string | null;
  threshold: number;
  rate: number;
}): Promise<boolean> {
  const rows = await db
    .insert(absenceAlert)
    .values(input)
    .onConflictDoNothing({ target: [absenceAlert.studentId, absenceAlert.courseId] })
    .returning({ id: absenceAlert.id });
  return rows.length > 0;
}

export async function listStudentAttendance(studentId: string): Promise<StudentAttendanceRow[]> {
  return db
    .select({
      attendanceId: attendanceRecord.id,
      sessionId: classSession.id,
      courseId: course.id,
      courseCode: course.code,
      courseName: course.name,
      sessionType: classSession.sessionType,
      startsAt: classSession.startsAt,
      status: attendanceRecord.status,
      mode: attendanceRecord.mode,
      justificationStatus: absenceJustification.status,
      justificationReason: absenceJustification.reason,
      justificationSubmittedAt: absenceJustification.submittedAt,
    })
    .from(attendanceRecord)
    .innerJoin(classSession, eq(attendanceRecord.sessionId, classSession.id))
    .innerJoin(course, eq(classSession.courseId, course.id))
    .leftJoin(absenceJustification, eq(absenceJustification.attendanceId, attendanceRecord.id))
    .where(and(eq(attendanceRecord.studentId, studentId), studentVisibleSession()))
    .orderBy(desc(classSession.startsAt))
    .limit(300);
}

export async function listStudentAbsences(studentId: string): Promise<StudentAttendanceRow[]> {
  return db
    .select({
      attendanceId: attendanceRecord.id,
      sessionId: classSession.id,
      courseId: course.id,
      courseCode: course.code,
      courseName: course.name,
      sessionType: classSession.sessionType,
      startsAt: classSession.startsAt,
      status: attendanceRecord.status,
      mode: attendanceRecord.mode,
      justificationStatus: absenceJustification.status,
      justificationReason: absenceJustification.reason,
      justificationSubmittedAt: absenceJustification.submittedAt,
    })
    .from(attendanceRecord)
    .innerJoin(classSession, eq(attendanceRecord.sessionId, classSession.id))
    .innerJoin(course, eq(classSession.courseId, course.id))
    .leftJoin(absenceJustification, eq(absenceJustification.attendanceId, attendanceRecord.id))
    .where(
      and(
        eq(attendanceRecord.studentId, studentId),
        eq(attendanceRecord.status, 'ABSENT'),
        studentVisibleSession(),
      ),
    )
    .orderBy(desc(classSession.startsAt))
    .limit(300);
}

export type ModuleAbsenceRate = {
  courseId: string;
  courseCode: string;
  courseName: string;
  threshold: number;
  total: number;
  absent: number;
  justified: number;
  rate: number;
};

function toRate(absent: number, justified: number, total: number): number {
  if (total === 0) {
    return 0;
  }
  // Accepted justifications are excluded from the absence rate. Pending and
  // rejected justifications remain counted as unjustified absences.
  return Math.max(0, Math.round(((absent - justified) / total) * 100));
}

export async function getStudentAbsenceRates(studentId: string): Promise<ModuleAbsenceRate[]> {
  const rows = await db
    .select({
      courseId: course.id,
      courseCode: course.code,
      courseName: course.name,
      threshold: course.absenceThreshold,
      total: sql<number>`count(*)::int`,
      absent: sql<number>`count(*) filter (where ${attendanceRecord.status} = 'ABSENT')::int`,
      justified: sql<number>`count(*) filter (where ${attendanceRecord.status} = 'ABSENT' and ${absenceJustification.status} = 'ACCEPTED')::int`,
    })
    .from(attendanceRecord)
    .innerJoin(classSession, eq(attendanceRecord.sessionId, classSession.id))
    .innerJoin(course, eq(classSession.courseId, course.id))
    .leftJoin(absenceJustification, eq(absenceJustification.attendanceId, attendanceRecord.id))
    .where(and(eq(attendanceRecord.studentId, studentId), studentVisibleSession()))
    .groupBy(course.id, course.code, course.name, course.absenceThreshold)
    .orderBy(asc(course.name));

  return rows.map((row) => ({
    ...row,
    rate: toRate(row.absent, row.justified, row.total),
  }));
}

export async function getAbsenceRateForCourse(
  studentId: string,
  courseId: string,
): Promise<ModuleAbsenceRate | undefined> {
  const rows = await db
    .select({
      courseId: course.id,
      courseCode: course.code,
      courseName: course.name,
      threshold: course.absenceThreshold,
      total: sql<number>`count(*)::int`,
      absent: sql<number>`count(*) filter (where ${attendanceRecord.status} = 'ABSENT')::int`,
      justified: sql<number>`count(*) filter (where ${attendanceRecord.status} = 'ABSENT' and ${absenceJustification.status} = 'ACCEPTED')::int`,
    })
    .from(attendanceRecord)
    .innerJoin(classSession, eq(attendanceRecord.sessionId, classSession.id))
    .innerJoin(course, eq(classSession.courseId, course.id))
    .leftJoin(absenceJustification, eq(absenceJustification.attendanceId, attendanceRecord.id))
    .where(
      and(
        eq(attendanceRecord.studentId, studentId),
        eq(course.id, courseId),
        studentVisibleSession(),
      ),
    )
    .groupBy(course.id, course.code, course.name, course.absenceThreshold)
    .limit(1);

  const row = rows[0];
  return row ? { ...row, rate: toRate(row.absent, row.justified, row.total) } : undefined;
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
    .where(and(eq(attendanceRecord.studentId, studentId), studentVisibleSession()))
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
