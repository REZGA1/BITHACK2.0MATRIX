import { and, asc, eq, inArray, type SQL } from 'drizzle-orm';
import { db } from '../../shared/db.js';
import { user } from '../auth/auth.schema.js';
import { academicGroup } from '../departments/departments.schema.js';
import { progressGrade } from './grades.schema.js';

export type GradeRow = {
  id: string;
  studentId: string;
  studentName: string;
  studentEmail: string;
  groupId: string | null;
  groupName: string | null;
  courseCode: string;
  courseName: string;
  grade: string;
  credits: number;
  semester: string;
  academicYear: string;
  source: string;
  syncedAt: Date;
};

export type GradeFilters = {
  departmentId?: string;
  departmentIds?: string[];
  groupId?: string;
  studentId?: string;
  courseCode?: string;
  semester?: string;
};

const gradeSelection = {
  id: progressGrade.id,
  studentId: progressGrade.studentId,
  studentName: user.name,
  studentEmail: user.email,
  groupId: user.groupId,
  groupName: academicGroup.name,
  courseCode: progressGrade.courseCode,
  courseName: progressGrade.courseName,
  grade: progressGrade.grade,
  credits: progressGrade.credits,
  semester: progressGrade.semester,
  academicYear: progressGrade.academicYear,
  source: progressGrade.source,
  syncedAt: progressGrade.syncedAt,
};

function gradeQuery() {
  return db
    .select(gradeSelection)
    .from(progressGrade)
    .innerJoin(user, eq(progressGrade.studentId, user.id))
    .leftJoin(academicGroup, eq(user.groupId, academicGroup.id));
}

export async function listGrades(filters: GradeFilters): Promise<GradeRow[]> {
  const conditions: SQL[] = [];

  if (filters.departmentId) {
    conditions.push(eq(user.departmentId, filters.departmentId));
  }
  if (filters.departmentIds) {
    if (filters.departmentIds.length === 0) return [];
    conditions.push(inArray(user.departmentId, filters.departmentIds));
  }
  if (filters.groupId) {
    conditions.push(eq(user.groupId, filters.groupId));
  }
  if (filters.studentId) {
    conditions.push(eq(progressGrade.studentId, filters.studentId));
  }
  if (filters.courseCode) {
    conditions.push(eq(progressGrade.courseCode, filters.courseCode));
  }
  if (filters.semester) {
    conditions.push(eq(progressGrade.semester, filters.semester));
  }

  return gradeQuery()
    .where(conditions.length > 0 ? and(...conditions) : undefined)
    .orderBy(asc(user.name), asc(progressGrade.courseCode));
}

export async function listGradesForStudent(studentId: string): Promise<GradeRow[]> {
  return gradeQuery()
    .where(eq(progressGrade.studentId, studentId))
    .orderBy(asc(progressGrade.semester), asc(progressGrade.courseCode));
}
