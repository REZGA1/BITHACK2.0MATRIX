import { and, asc, desc, eq, type SQL } from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';
import { db } from '../../shared/db.js';
import type { JustificationStatus } from '../auth/auth.constants.js';
import { user } from '../auth/auth.schema.js';
import { absenceJustification, attendanceRecord } from '../attendance/attendance.schema.js';
import { classSession, course } from '../timetable/timetable.schema.js';

export type JustificationRow = {
  id: string;
  attendanceId: string;
  studentId: string;
  studentName: string;
  studentEmail: string;
  courseId: string;
  courseCode: string;
  courseName: string;
  sessionId: string;
  sessionStartsAt: Date;
  departmentId: string;
  objectKey: string;
  fileName: string;
  contentType: string;
  size: number;
  status: JustificationStatus;
  studentReason: string | null;
  reason: string | null;
  submittedAt: Date;
  reviewedAt: Date | null;
  reviewedByName: string | null;
};

const reviewer = alias(user, 'justification_reviewer');

const justificationSelection = {
  id: absenceJustification.id,
  attendanceId: absenceJustification.attendanceId,
  studentId: absenceJustification.studentId,
  studentName: user.name,
  studentEmail: user.email,
  courseId: course.id,
  courseCode: course.code,
  courseName: course.name,
  sessionId: classSession.id,
  sessionStartsAt: classSession.startsAt,
  departmentId: course.departmentId,
  objectKey: absenceJustification.objectKey,
  fileName: absenceJustification.fileName,
  contentType: absenceJustification.contentType,
  size: absenceJustification.size,
  status: absenceJustification.status,
  studentReason: absenceJustification.studentReason,
  reason: absenceJustification.reason,
  submittedAt: absenceJustification.submittedAt,
  reviewedAt: absenceJustification.reviewedAt,
  reviewedByName: reviewer.name,
};

function justificationQuery() {
  return db
    .select(justificationSelection)
    .from(absenceJustification)
    .innerJoin(attendanceRecord, eq(absenceJustification.attendanceId, attendanceRecord.id))
    .innerJoin(classSession, eq(attendanceRecord.sessionId, classSession.id))
    .innerJoin(course, eq(classSession.courseId, course.id))
    .innerJoin(user, eq(absenceJustification.studentId, user.id))
    .leftJoin(reviewer, eq(absenceJustification.reviewedById, reviewer.id));
}

export async function findJustificationById(id: string): Promise<JustificationRow | undefined> {
  const rows = await justificationQuery().where(eq(absenceJustification.id, id)).limit(1);
  return rows[0];
}

export async function findJustificationByAttendanceId(
  attendanceId: string,
): Promise<JustificationRow | undefined> {
  const rows = await justificationQuery()
    .where(eq(absenceJustification.attendanceId, attendanceId))
    .limit(1);
  return rows[0];
}

export async function createJustificationRecord(input: {
  attendanceId: string;
  studentId: string;
  objectKey: string;
  fileName: string;
  contentType: string;
  size: number;
  studentReason?: string | null;
}): Promise<JustificationRow> {
  const rows = await db.insert(absenceJustification).values(input).returning({
    id: absenceJustification.id,
  });
  const created = rows[0];
  if (!created) {
    throw new Error('Created justification could not be read');
  }
  const result = await findJustificationById(created.id);
  if (!result) {
    throw new Error('Created justification could not be read');
  }
  return result;
}

export async function replaceRejectedJustification(
  id: string,
  input: {
    objectKey: string;
    fileName: string;
    contentType: string;
    size: number;
    studentReason?: string | null;
  },
): Promise<void> {
  await db
    .update(absenceJustification)
    .set({
      ...input,
      status: 'PENDING',
      studentReason: input.studentReason ?? null,
      reason: null,
      submittedAt: new Date(),
      reviewedAt: null,
      reviewedById: null,
    })
    .where(eq(absenceJustification.id, id));
}

export async function reviewJustificationRecord(
  id: string,
  input: { status: JustificationStatus; reason: string | null; reviewedById: string },
): Promise<void> {
  await db
    .update(absenceJustification)
    .set({
      status: input.status,
      reason: input.reason,
      reviewedById: input.reviewedById,
      reviewedAt: new Date(),
    })
    .where(eq(absenceJustification.id, id));
}

export async function listJustificationsForStudent(studentId: string): Promise<JustificationRow[]> {
  return justificationQuery()
    .where(eq(absenceJustification.studentId, studentId))
    .orderBy(desc(absenceJustification.submittedAt));
}

export async function listJustificationsForReview(
  departmentId: string | undefined,
  status?: JustificationStatus,
): Promise<JustificationRow[]> {
  const conditions: SQL[] = [];
  if (departmentId) {
    conditions.push(eq(course.departmentId, departmentId));
  }
  if (status) {
    conditions.push(eq(absenceJustification.status, status));
  }

  return justificationQuery()
    .where(conditions.length > 0 ? and(...conditions) : undefined)
    .orderBy(asc(absenceJustification.status), desc(absenceJustification.submittedAt));
}
