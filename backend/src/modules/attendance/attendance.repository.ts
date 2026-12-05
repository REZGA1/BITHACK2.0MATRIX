import { and, asc, desc, eq, gte, lte, ne, sql, type SQL } from 'drizzle-orm';
import { db } from '../../shared/db.js';
import type { AttendanceMode, JustificationStatus } from '../auth/auth.constants.js';
import { user } from '../auth/auth.schema.js';
import { listDebtStudentsForSession } from '../debts/debts.repository.js';
import { academicGroup, department } from '../departments/departments.schema.js';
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
  endsAt: Date;
  status: 'PRESENT' | 'ABSENT' | 'LATE' | 'EXCUSED';
  mode: AttendanceMode;
  counted: boolean;
  justificationId: string | null;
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

// A session sheet contains the home-group students and every active debt
// student registered for the same course + group.
export async function listSessionStudents(sessionId: string): Promise<GroupStudent[]> {
  const rows = await db
    .select({
      groupId: classSession.groupId,
    })
    .from(classSession)
    .where(eq(classSession.id, sessionId))
    .limit(1);
  const session = rows[0];
  if (!session) {
    return [];
  }

  const [home, debts] = await Promise.all([
    listGroupStudents(session.groupId),
    listDebtStudentsForSession(sessionId),
  ]);
  const byId = new Map<string, GroupStudent>();
  for (const student of [...home, ...debts]) {
    byId.set(student.id, student);
  }
  return [...byId.values()].sort((a, b) =>
    `${a.lastName} ${a.firstName}`.localeCompare(`${b.lastName} ${b.firstName}`, 'fr'),
  );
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

// QR check-in must not update an existing record: a second scan is a duplicate.
export async function createAttendanceIfAbsent(input: {
  sessionId: string;
  studentId: string;
  recordedById: string;
  mode: AttendanceMode;
}): Promise<boolean> {
  const rows = await db
    .insert(attendanceRecord)
    .values({
      sessionId: input.sessionId,
      studentId: input.studentId,
      status: 'PRESENT',
      mode: input.mode,
      recordedById: input.recordedById,
    })
    .onConflictDoNothing({
      target: [attendanceRecord.sessionId, attendanceRecord.studentId],
    })
    .returning({ id: attendanceRecord.id });
  return rows.length > 0;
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
      sessionType: classSession.sessionType,
      startsAt: classSession.startsAt,
      endsAt: classSession.endsAt,
      countAbsences: course.countAbsences,
      countLectures: course.countLectures,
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
      faculty: department.faculty,
      groupName: academicGroup.name,
      groupSection: academicGroup.section,
      subgroup: user.subgroup,
    })
    .from(user)
    .leftJoin(department, eq(user.departmentId, department.id))
    .leftJoin(academicGroup, eq(user.groupId, academicGroup.id))
    .where(eq(user.id, studentId))
    .limit(1);
  return rows[0];
}

export async function hasAbsenceAlert(
  studentId: string,
  courseId: string,
  level: 'WARNING' | 'EXCEEDED',
): Promise<boolean> {
  const rows = await db
    .select({ id: absenceAlert.id })
    .from(absenceAlert)
    .where(
      and(
        eq(absenceAlert.studentId, studentId),
        eq(absenceAlert.courseId, courseId),
        eq(absenceAlert.level, level),
      ),
    )
    .limit(1);
  return rows.length > 0;
}

export async function clearAbsenceAlerts(studentId: string, courseId: string): Promise<void> {
  await db
    .delete(absenceAlert)
    .where(and(eq(absenceAlert.studentId, studentId), eq(absenceAlert.courseId, courseId)));
}

export async function clearAbsenceAlertLevel(
  studentId: string,
  courseId: string,
  level: 'WARNING' | 'EXCEEDED',
): Promise<void> {
  await db
    .delete(absenceAlert)
    .where(
      and(
        eq(absenceAlert.studentId, studentId),
        eq(absenceAlert.courseId, courseId),
        eq(absenceAlert.level, level),
      ),
    );
}

export async function createAbsenceAlertRecord(input: {
  studentId: string;
  courseId: string;
  sessionId?: string | null;
  threshold: number;
  rate: number;
  level: 'WARNING' | 'EXCEEDED';
}): Promise<boolean> {
  const rows = await db
    .insert(absenceAlert)
    .values(input)
    .onConflictDoNothing({
      target: [absenceAlert.studentId, absenceAlert.courseId, absenceAlert.level],
    })
    .returning({ id: absenceAlert.id });
  return rows.length > 0;
}

export async function listStudentAbsenceAlerts(studentId: string) {
  return db
    .select({
      id: absenceAlert.id,
      courseId: absenceAlert.courseId,
      level: absenceAlert.level,
      threshold: absenceAlert.threshold,
      triggeredAt: absenceAlert.triggeredAt,
    })
    .from(absenceAlert)
    .where(eq(absenceAlert.studentId, studentId))
    .orderBy(desc(absenceAlert.triggeredAt));
}

const attendanceSelection = {
  attendanceId: attendanceRecord.id,
  sessionId: classSession.id,
  courseId: course.id,
  courseCode: course.code,
  courseName: course.name,
  sessionType: classSession.sessionType,
  startsAt: classSession.startsAt,
  endsAt: classSession.endsAt,
  status: attendanceRecord.status,
  mode: attendanceRecord.mode,
  counted: sql<boolean>`(${course.countAbsences} and (${classSession.sessionType} <> 'LECTURE' or ${course.countLectures}) and ${absenceJustification.status} is distinct from 'ACCEPTED')`,
  justificationId: absenceJustification.id,
  justificationStatus: absenceJustification.status,
  justificationReason: absenceJustification.reason,
  justificationSubmittedAt: absenceJustification.submittedAt,
};

function attendanceQuery() {
  return db
    .select(attendanceSelection)
    .from(attendanceRecord)
    .innerJoin(classSession, eq(attendanceRecord.sessionId, classSession.id))
    .innerJoin(course, eq(classSession.courseId, course.id))
    .leftJoin(absenceJustification, eq(absenceJustification.attendanceId, attendanceRecord.id));
}

export async function listStudentAttendance(studentId: string): Promise<StudentAttendanceRow[]> {
  return attendanceQuery()
    .where(and(eq(attendanceRecord.studentId, studentId), studentVisibleSession()))
    .orderBy(desc(classSession.startsAt))
    .limit(300);
}

export async function listStudentAbsences(studentId: string): Promise<StudentAttendanceRow[]> {
  return attendanceQuery()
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
  countAbsences: boolean;
  countLectures: boolean;
  total: number;
  countedTotal: number;
  absent: number;
  justified: number;
  countedAbsences: number;
  rate: number;
};

function toRate(absent: number, total: number): number {
  if (total === 0) {
    return 0;
  }
  return Math.max(0, Math.round((absent / total) * 100));
}

function rateSelection() {
  return {
    courseId: course.id,
    courseCode: course.code,
    courseName: course.name,
    threshold: course.absenceThreshold,
    countAbsences: course.countAbsences,
    countLectures: course.countLectures,
    total: sql<number>`count(*)::int`,
    countedTotal: sql<number>`count(*) filter (where ${course.countAbsences} and (${classSession.sessionType} <> 'LECTURE' or ${course.countLectures}))::int`,
    absent: sql<number>`count(*) filter (where ${attendanceRecord.status} = 'ABSENT')::int`,
    justified: sql<number>`count(*) filter (where ${attendanceRecord.status} = 'ABSENT' and ${absenceJustification.status} = 'ACCEPTED')::int`,
    countedAbsences: sql<number>`count(*) filter (where ${attendanceRecord.status} = 'ABSENT' and ${absenceJustification.status} is distinct from 'ACCEPTED' and ${course.countAbsences} and (${classSession.sessionType} <> 'LECTURE' or ${course.countLectures}))::int`,
  };
}

export async function getStudentAbsenceRates(studentId: string): Promise<ModuleAbsenceRate[]> {
  const rows = await db
    .select(rateSelection())
    .from(attendanceRecord)
    .innerJoin(classSession, eq(attendanceRecord.sessionId, classSession.id))
    .innerJoin(course, eq(classSession.courseId, course.id))
    .leftJoin(absenceJustification, eq(absenceJustification.attendanceId, attendanceRecord.id))
    .where(and(eq(attendanceRecord.studentId, studentId), studentVisibleSession()))
    .groupBy(
      course.id,
      course.code,
      course.name,
      course.absenceThreshold,
      course.countAbsences,
      course.countLectures,
    )
    .orderBy(asc(course.name));

  return rows.map((row) => ({
    ...row,
    rate: toRate(row.countedAbsences, row.countedTotal),
  }));
}

export async function getAbsenceRateForCourse(
  studentId: string,
  courseId: string,
): Promise<ModuleAbsenceRate | undefined> {
  const rows = await db
    .select(rateSelection())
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
    .groupBy(
      course.id,
      course.code,
      course.name,
      course.absenceThreshold,
      course.countAbsences,
      course.countLectures,
    )
    .limit(1);

  const row = rows[0];
  return row ? { ...row, rate: toRate(row.countedAbsences, row.countedTotal) } : undefined;
}

export type StudentCourseCounter = ModuleAbsenceRate & {
  studentId: string;
  studentName: string;
  groupId: string;
  groupName: string;
  departmentId: string;
  departmentName: string;
};

// N1/N2/N3 dashboard: same counter as the Student view, for a whole department
// or for the whole university. Only published, non-cancelled sessions count.
export async function getAbsenceCounters(input: {
  departmentId?: string;
  courseId?: string;
  groupId?: string;
}): Promise<StudentCourseCounter[]> {
  const conditions: SQL[] = [studentVisibleSession() as SQL];
  if (input.departmentId) {
    conditions.push(eq(course.departmentId, input.departmentId));
  }
  if (input.courseId) {
    conditions.push(eq(course.id, input.courseId));
  }
  if (input.groupId) {
    conditions.push(eq(classSession.groupId, input.groupId));
  }

  const rows = await db
    .select({
      studentId: attendanceRecord.studentId,
      studentName: user.name,
      groupId: classSession.groupId,
      groupName: academicGroup.name,
      departmentId: course.departmentId,
      departmentName: department.name,
      ...rateSelection(),
    })
    .from(attendanceRecord)
    .innerJoin(classSession, eq(attendanceRecord.sessionId, classSession.id))
    .innerJoin(course, eq(classSession.courseId, course.id))
    .innerJoin(academicGroup, eq(classSession.groupId, academicGroup.id))
    .innerJoin(department, eq(course.departmentId, department.id))
    .innerJoin(user, eq(attendanceRecord.studentId, user.id))
    .leftJoin(absenceJustification, eq(absenceJustification.attendanceId, attendanceRecord.id))
    .where(and(...conditions))
    .groupBy(
      attendanceRecord.studentId,
      user.name,
      classSession.groupId,
      academicGroup.name,
      course.departmentId,
      department.name,
      course.id,
      course.code,
      course.name,
      course.absenceThreshold,
      course.countAbsences,
      course.countLectures,
    )
    .orderBy(asc(department.name), asc(academicGroup.name), asc(user.name), asc(course.name));

  return rows.map((row) => ({
    ...row,
    rate: toRate(row.countedAbsences, row.countedTotal),
  }));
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
