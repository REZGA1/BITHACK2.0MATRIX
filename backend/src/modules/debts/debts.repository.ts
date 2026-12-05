import { and, asc, eq, inArray, sql } from 'drizzle-orm';
import { db } from '../../shared/db.js';
import type { Semester } from '../auth/auth.constants.js';
import { user } from '../auth/auth.schema.js';
import { academicGroup } from '../departments/departments.schema.js';
import { classSession, course } from '../timetable/timetable.schema.js';
import { debtSessionChoice, studentDebt } from './debts.schema.js';

export type DebtRow = {
  id: string;
  studentId: string;
  courseId: string;
  courseCode: string;
  courseName: string;
  groupId: string;
  groupName: string;
  groupLevel: string | null;
  groupSection: string | null;
  semester: Semester;
  status: 'ACTIVE' | 'CLOSED';
  createdAt: Date;
};

const debtSelection = {
  id: studentDebt.id,
  studentId: studentDebt.studentId,
  courseId: studentDebt.courseId,
  courseCode: course.code,
  courseName: course.name,
  groupId: studentDebt.groupId,
  groupName: academicGroup.name,
  groupLevel: academicGroup.level,
  groupSection: academicGroup.section,
  semester: studentDebt.semester,
  status: studentDebt.status,
  createdAt: studentDebt.createdAt,
};

function debtQuery() {
  return db
    .select(debtSelection)
    .from(studentDebt)
    .innerJoin(course, eq(studentDebt.courseId, course.id))
    .innerJoin(academicGroup, eq(studentDebt.groupId, academicGroup.id));
}

export async function listDebtsForStudent(
  studentId: string,
  semester?: Semester,
): Promise<DebtRow[]> {
  const conditions = [eq(studentDebt.studentId, studentId), eq(studentDebt.status, 'ACTIVE')];
  if (semester) {
    conditions.push(eq(studentDebt.semester, semester));
  }
  return debtQuery()
    .where(and(...conditions))
    .orderBy(asc(course.code));
}

export async function findDebtById(id: string): Promise<DebtRow | undefined> {
  const rows = await debtQuery().where(eq(studentDebt.id, id)).limit(1);
  return rows[0];
}

export async function listActiveDebtCourseIds(studentId: string): Promise<string[]> {
  const rows = await db
    .selectDistinct({ courseId: studentDebt.courseId })
    .from(studentDebt)
    .where(and(eq(studentDebt.studentId, studentId), eq(studentDebt.status, 'ACTIVE')));
  return rows.map((row) => row.courseId);
}

export async function findActiveDebtForCourseGroup(
  studentId: string,
  courseId: string,
  groupId: string,
): Promise<DebtRow | undefined> {
  const rows = await debtQuery()
    .where(
      and(
        eq(studentDebt.studentId, studentId),
        eq(studentDebt.courseId, courseId),
        eq(studentDebt.groupId, groupId),
        eq(studentDebt.status, 'ACTIVE'),
      ),
    )
    .limit(1);
  return rows[0];
}

export async function listDebtStudentIdsForCourseGroup(
  courseId: string,
  groupId: string,
): Promise<string[]> {
  const rows = await db
    .select({ studentId: studentDebt.studentId })
    .from(studentDebt)
    .innerJoin(user, eq(studentDebt.studentId, user.id))
    .where(
      and(
        eq(studentDebt.courseId, courseId),
        eq(studentDebt.groupId, groupId),
        eq(studentDebt.status, 'ACTIVE'),
        eq(user.status, 'ACTIVE'),
        eq(user.role, 'STUDENT'),
      ),
    );
  return rows.map((row) => row.studentId);
}

export async function listDebtStudentsForSession(sessionId: string) {
  return db
    .selectDistinct({
      id: user.id,
      firstName: user.firstName,
      lastName: user.lastName,
      name: user.name,
      email: user.email,
    })
    .from(studentDebt)
    .innerJoin(classSession, eq(classSession.courseId, studentDebt.courseId))
    .innerJoin(user, eq(studentDebt.studentId, user.id))
    .where(
      and(
        eq(classSession.id, sessionId),
        eq(studentDebt.groupId, classSession.groupId),
        eq(studentDebt.status, 'ACTIVE'),
        eq(user.status, 'ACTIVE'),
        eq(user.role, 'STUDENT'),
      ),
    )
    .orderBy(asc(user.lastName), asc(user.firstName));
}

// RG-08: how many indebted students would have their debt session overlap a
// session in their home group. Used as a non-blocking warning for N1.
export async function countDebtOverlaps(input: {
  courseId: string;
  groupId: string;
  startsAt: Date;
  endsAt: Date;
}): Promise<number> {
  const rows = await db
    .select({ count: sql<number>`count(distinct ${studentDebt.studentId})` })
    .from(studentDebt)
    .innerJoin(user, eq(studentDebt.studentId, user.id))
    .innerJoin(
      classSession,
      and(
        eq(classSession.groupId, user.groupId),
        eq(classSession.status, 'SCHEDULED'),
        sql`${classSession.startsAt} < ${input.endsAt}`,
        sql`${classSession.endsAt} > ${input.startsAt}`,
      ),
    )
    .where(
      and(
        eq(studentDebt.status, 'ACTIVE'),
        eq(studentDebt.courseId, input.courseId),
        eq(studentDebt.groupId, input.groupId),
      ),
    );

  return Number(rows[0]?.count ?? 0);
}

export async function setDebtSessionChoice(debtId: string, sessionId: string): Promise<void> {
  await db
    .insert(debtSessionChoice)
    .values({ debtId, sessionId })
    .onConflictDoNothing({
      target: [debtSessionChoice.debtId, debtSessionChoice.sessionId],
    });
}

export async function listDebtSessionChoices(debtId: string): Promise<string[]> {
  const rows = await db
    .select({ sessionId: debtSessionChoice.sessionId })
    .from(debtSessionChoice)
    .where(eq(debtSessionChoice.debtId, debtId));
  return rows.map((row) => row.sessionId);
}

// Students registered for the same group + course, including debt students.
export async function listStudentsForCourseGroup(
  courseId: string,
  groupId: string,
): Promise<string[]> {
  const home = await db
    .select({ id: user.id })
    .from(user)
    .where(and(eq(user.groupId, groupId), eq(user.role, 'STUDENT'), eq(user.status, 'ACTIVE')));
  const debts = await db
    .select({ id: studentDebt.studentId })
    .from(studentDebt)
    .where(
      and(
        eq(studentDebt.courseId, courseId),
        eq(studentDebt.groupId, groupId),
        eq(studentDebt.status, 'ACTIVE'),
      ),
    );
  return [...new Set([...home.map((row) => row.id), ...debts.map((row) => row.id)])];
}

export async function countOpenDebtsForStudents(
  studentIds: string[],
): Promise<{ studentId: string; count: number }[]> {
  if (studentIds.length === 0) {
    return [];
  }
  return db
    .select({
      studentId: studentDebt.studentId,
      count: sql<number>`count(*)::int`,
    })
    .from(studentDebt)
    .where(and(inArray(studentDebt.studentId, studentIds), eq(studentDebt.status, 'ACTIVE')))
    .groupBy(studentDebt.studentId);
}
