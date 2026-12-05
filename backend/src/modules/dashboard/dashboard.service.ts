import { and, count, eq, type SQL } from 'drizzle-orm';
import { db } from '../../shared/db.js';
import { HttpError } from '../../shared/http-error.js';
import {
  getAbsenceCounters,
  type StudentCourseCounter,
} from '../attendance/attendance.repository.js';
import { user } from '../auth/auth.schema.js';
import type { Actor } from '../auth/auth.actor.js';
import type { DashboardQuery } from './dashboard.validation.js';

function scopeDepartment(actor: Actor): string | undefined {
  if (actor.role === 'CHEF_DE_DEPARTEMENT') {
    if (!actor.departmentId) {
      throw new HttpError(403, 'FORBIDDEN', 'Vous n’êtes affecté à aucun département.');
    }
    return actor.departmentId;
  }
  if (actor.role === 'DOYEN' || actor.role === 'RECTORAT') {
    return undefined;
  }
  throw new HttpError(403, 'FORBIDDEN', 'Vous ne pouvez pas consulter ce tableau de bord.');
}

export type DashboardCounter = StudentCourseCounter & {
  beyondThreshold: boolean;
};

async function countRosterStudents(departmentId?: string): Promise<number> {
  const conditions: SQL[] = [eq(user.role, 'STUDENT'), eq(user.status, 'ACTIVE')];
  if (departmentId) {
    conditions.push(eq(user.departmentId, departmentId));
  }
  const rows = await db
    .select({ value: count() })
    .from(user)
    .where(and(...conditions));
  return Number(rows[0]?.value ?? 0);
}

export async function getDashboard(actor: Actor, query: DashboardQuery) {
  const departmentId = scopeDepartment(actor);
  const [counters, rosterStudents] = await Promise.all([
    getAbsenceCounters({
      departmentId,
      courseId: query.courseId,
      groupId: query.groupId,
    }),
    countRosterStudents(departmentId),
  ]);

  const enriched: DashboardCounter[] = counters.map((counter) => ({
    ...counter,
    beyondThreshold: counter.countAbsences && counter.countedAbsences > counter.threshold,
  }));

  const beyondThreshold = enriched.filter((counter) => counter.beyondThreshold);
  const courseIds = new Set(enriched.map((counter) => counter.courseId));

  const departments = new Map<
    string,
    { id: string; name: string; students: Set<string>; countedAbsences: number; beyond: number }
  >();
  for (const counter of enriched) {
    const entry = departments.get(counter.departmentId) ?? {
      id: counter.departmentId,
      name: counter.departmentName,
      students: new Set<string>(),
      countedAbsences: 0,
      beyond: 0,
    };
    entry.students.add(counter.studentId);
    entry.countedAbsences += counter.countedAbsences;
    if (counter.beyondThreshold) {
      entry.beyond += 1;
    }
    departments.set(counter.departmentId, entry);
  }

  return {
    scope: departmentId ? ('DEPARTMENT' as const) : ('UNIVERSITY' as const),
    totals: {
      students: rosterStudents,
      courses: courseIds.size,
      counters: enriched.length,
      countedAbsences: enriched.reduce((sum, counter) => sum + counter.countedAbsences, 0),
      beyondThreshold: beyondThreshold.length,
    },
    departments: [...departments.values()]
      .map((entry) => ({
        id: entry.id,
        name: entry.name,
        students: entry.students.size,
        countedAbsences: entry.countedAbsences,
        beyondThreshold: entry.beyond,
      }))
      .sort((a, b) => a.name.localeCompare(b.name)),
    beyondThreshold: beyondThreshold.map((counter) => ({
      studentId: counter.studentId,
      studentName: counter.studentName,
      groupId: counter.groupId,
      groupName: counter.groupName,
      courseId: counter.courseId,
      courseCode: counter.courseCode,
      courseName: counter.courseName,
      countedAbsences: counter.countedAbsences,
      threshold: counter.threshold,
      rate: counter.rate,
    })),
    counters: enriched.map((counter) => ({
      studentId: counter.studentId,
      studentName: counter.studentName,
      groupId: counter.groupId,
      groupName: counter.groupName,
      departmentId: counter.departmentId,
      departmentName: counter.departmentName,
      courseId: counter.courseId,
      courseCode: counter.courseCode,
      courseName: counter.courseName,
      total: counter.total,
      absent: counter.absent,
      justified: counter.justified,
      countedAbsences: counter.countedAbsences,
      threshold: counter.threshold,
      countAbsences: counter.countAbsences,
      rate: counter.rate,
    })),
  };
}
