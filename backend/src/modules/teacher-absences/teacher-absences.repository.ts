import { and, asc, desc, eq, isNull, lte, sql } from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';
import { db } from '../../shared/db.js';
import { auditLog } from '../audit/audit.schema.js';
import { user } from '../auth/auth.schema.js';
import {
  academicGroup,
  department,
  departmentSettings,
} from '../departments/departments.schema.js';
import { classSession, course } from '../timetable/timetable.schema.js';
import {
  teacherAbsence,
  type TeacherAbsenceOrigin,
  type TeacherAbsenceStatus,
} from './teacher-absences.schema.js';

export type TeacherAbsenceRow = {
  id: string;
  sessionId: string;
  teacherId: string;
  teacherName: string;
  origin: TeacherAbsenceOrigin;
  status: TeacherAbsenceStatus;
  declaredReason: string | null;
  regularizationReason: string | null;
  attachmentObjectKey: string | null;
  attachmentFileName: string | null;
  attachmentContentType: string | null;
  attachmentSize: number | null;
  declaredAt: Date | null;
  detectedAt: Date | null;
  regularizedAt: Date | null;
  decidedById: string | null;
  decidedByName: string | null;
  decidedAt: Date | null;
  decisionReason: string | null;
  sessionStartsAt: Date;
  sessionEndsAt: Date;
  courseId: string;
  courseCode: string;
  courseName: string;
  groupId: string;
  groupName: string;
  departmentId: string;
  departmentName: string;
  sessionStatus: 'SCHEDULED' | 'CANCELLED';
  replacementTeacherId: string | null;
  createdAt: Date;
};

const decisionUser = alias(user, 'decided_by_user');

const absenceSelection = {
  id: teacherAbsence.id,
  sessionId: teacherAbsence.sessionId,
  teacherId: teacherAbsence.teacherId,
  teacherName: user.name,
  origin: teacherAbsence.origin,
  status: teacherAbsence.status,
  declaredReason: teacherAbsence.declaredReason,
  regularizationReason: teacherAbsence.regularizationReason,
  attachmentObjectKey: teacherAbsence.attachmentObjectKey,
  attachmentFileName: teacherAbsence.attachmentFileName,
  attachmentContentType: teacherAbsence.attachmentContentType,
  attachmentSize: teacherAbsence.attachmentSize,
  declaredAt: teacherAbsence.declaredAt,
  detectedAt: teacherAbsence.detectedAt,
  regularizedAt: teacherAbsence.regularizedAt,
  decidedById: teacherAbsence.decidedById,
  decidedByName: decisionUser.name,
  decidedAt: teacherAbsence.decidedAt,
  decisionReason: teacherAbsence.decisionReason,
  sessionStartsAt: classSession.startsAt,
  sessionEndsAt: classSession.endsAt,
  courseId: course.id,
  courseCode: course.code,
  courseName: course.name,
  groupId: classSession.groupId,
  groupName: academicGroup.name,
  departmentId: course.departmentId,
  departmentName: department.name,
  sessionStatus: classSession.status,
  replacementTeacherId: classSession.replacementTeacherId,
  createdAt: teacherAbsence.createdAt,
};

function absenceQuery() {
  return db
    .select(absenceSelection)
    .from(teacherAbsence)
    .innerJoin(user, eq(teacherAbsence.teacherId, user.id))
    .leftJoin(decisionUser, eq(teacherAbsence.decidedById, decisionUser.id))
    .innerJoin(classSession, eq(teacherAbsence.sessionId, classSession.id))
    .innerJoin(course, eq(classSession.courseId, course.id))
    .innerJoin(academicGroup, eq(classSession.groupId, academicGroup.id))
    .innerJoin(department, eq(course.departmentId, department.id));
}

export async function findAbsenceById(id: string): Promise<TeacherAbsenceRow | undefined> {
  const rows = await absenceQuery().where(eq(teacherAbsence.id, id)).limit(1);
  return rows[0];
}

export async function findAbsenceBySession(sessionId: string) {
  const rows = await db
    .select()
    .from(teacherAbsence)
    .where(eq(teacherAbsence.sessionId, sessionId))
    .limit(1);
  return rows[0];
}

export async function listAbsencesForTeacher(teacherId: string): Promise<TeacherAbsenceRow[]> {
  return absenceQuery()
    .where(eq(teacherAbsence.teacherId, teacherId))
    .orderBy(desc(classSession.startsAt));
}

export async function listAbsencesForDepartment(
  departmentId: string,
): Promise<TeacherAbsenceRow[]> {
  return absenceQuery()
    .where(eq(course.departmentId, departmentId))
    .orderBy(desc(classSession.startsAt));
}

// TB-02/TB-05: absences across the department or the whole university.
export async function listAbsencesForScope(departmentId?: string): Promise<TeacherAbsenceRow[]> {
  return absenceQuery()
    .where(departmentId ? eq(course.departmentId, departmentId) : undefined)
    .orderBy(desc(classSession.startsAt));
}

export async function createAbsenceRecord(input: {
  sessionId: string;
  teacherId: string;
  origin: TeacherAbsenceOrigin;
  status: TeacherAbsenceStatus;
  declaredReason?: string | null;
  declaredAt?: Date | null;
  detectedAt?: Date | null;
}) {
  const rows = await db
    .insert(teacherAbsence)
    .values({
      sessionId: input.sessionId,
      teacherId: input.teacherId,
      origin: input.origin,
      status: input.status,
      declaredReason: input.declaredReason ?? null,
      declaredAt: input.declaredAt ?? null,
      detectedAt: input.detectedAt ?? null,
    })
    .onConflictDoNothing()
    .returning({ id: teacherAbsence.id });
  return rows[0]?.id;
}

export async function updateAbsenceRecord(
  id: string,
  patch: Partial<{
    status: TeacherAbsenceStatus;
    detectedAt: Date | null;
    regularizationReason: string | null;
    regularizedAt: Date | null;
    decidedById: string | null;
    decidedAt: Date | null;
    decisionReason: string | null;
    attachmentObjectKey: string | null;
    attachmentFileName: string | null;
    attachmentContentType: string | null;
    attachmentSize: number | null;
  }>,
) {
  await db
    .update(teacherAbsence)
    .set({ ...patch, updatedAt: new Date() })
    .where(eq(teacherAbsence.id, id));
}

export async function listAbsenceAudit(absenceId: string) {
  return db
    .select({
      id: auditLog.id,
      action: auditLog.action,
      actorId: auditLog.actorId,
      actorName: user.name,
      details: auditLog.details,
      createdAt: auditLog.createdAt,
    })
    .from(auditLog)
    .leftJoin(user, eq(auditLog.actorId, user.id))
    .where(sql`${auditLog.details}->>'absenceId' = ${absenceId}`)
    .orderBy(asc(auditLog.createdAt));
}

// RG-14 with the N1-configurable grace period (default 15 minutes). Published,
// non-cancelled sessions whose attendance was never opened.
export async function listSessionsAwaitingPresence(now: Date) {
  return db
    .select({
      id: classSession.id,
      teacherId: classSession.teacherId,
      replacementTeacherId: classSession.replacementTeacherId,
      courseId: classSession.courseId,
      groupId: classSession.groupId,
      startsAt: classSession.startsAt,
      departmentId: course.departmentId,
    })
    .from(classSession)
    .innerJoin(course, eq(classSession.courseId, course.id))
    .leftJoin(departmentSettings, eq(departmentSettings.departmentId, course.departmentId))
    .where(
      and(
        eq(classSession.isPublished, true),
        eq(classSession.status, 'SCHEDULED'),
        isNull(classSession.attendanceOpenedAt),
        isNull(classSession.attendanceClosedAt),
        isNull(classSession.teacherAbsencePresumedAt),
        lte(
          classSession.startsAt,
          sql`${now}::timestamptz - (coalesce(${departmentSettings.teacherAbsenceGraceMinutes}, 15) || ' minutes')::interval`,
        ),
      ),
    );
}

export async function listActiveTeacherIds(departmentId: string) {
  const rows = await db
    .select({ id: user.id })
    .from(user)
    .where(
      and(eq(user.departmentId, departmentId), eq(user.role, 'TEACHER'), eq(user.status, 'ACTIVE')),
    );
  return rows.map((row) => row.id);
}

export async function listGroupStudentIds(groupId: string) {
  const rows = await db
    .select({ id: user.id })
    .from(user)
    .where(and(eq(user.groupId, groupId), eq(user.role, 'STUDENT'), eq(user.status, 'ACTIVE')));
  return rows.map((row) => row.id);
}
