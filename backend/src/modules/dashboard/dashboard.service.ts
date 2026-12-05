import { and, count, eq, type SQL } from 'drizzle-orm';
import { db } from '../../shared/db.js';
import { HttpError } from '../../shared/http-error.js';
import {
  getAbsenceCounters,
  type StudentCourseCounter,
} from '../attendance/attendance.repository.js';
import { user } from '../auth/auth.schema.js';
import type { Actor } from '../auth/auth.actor.js';
import { getChargesDashboard } from '../teaching/teaching.service.js';
import { listAbsencesForScope } from '../teacher-absences/teacher-absences.repository.js';
import { getRoomOccupancy, getRooms } from '../timetable/timetable.service.js';
import { listSessions } from '../timetable/timetable.repository.js';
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

const ALGERIA_DATE = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Africa/Algiers',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

const ALGERIA_WEEKDAY = new Intl.DateTimeFormat('en-US', {
  timeZone: 'Africa/Algiers',
  weekday: 'short',
});

const WEEK_OFFSET: Record<string, number> = {
  Sat: 0,
  Sun: 1,
  Mon: 2,
  Tue: 3,
  Wed: 4,
  Thu: 5,
  Fri: 6,
};

function currentWeekStart(): string {
  const now = new Date();
  const offset = WEEK_OFFSET[ALGERIA_WEEKDAY.format(now)] ?? 0;
  // Friday is the non-teaching day; the current week starts on the preceding
  // Saturday and Friday is the last day before the next week.
  const daysBack = offset === 6 ? 6 : offset;
  return ALGERIA_DATE.format(new Date(now.getTime() - daysBack * 24 * 3600 * 1000));
}

export async function getDashboard(actor: Actor, query: DashboardQuery) {
  const departmentId = scopeDepartment(actor);
  const [counters, rosterStudents, absences, charges, roomRows, allSessions] = await Promise.all([
    getAbsenceCounters({
      departmentId,
      courseId: query.courseId,
      groupId: query.groupId,
    }),
    countRosterStudents(departmentId),
    listAbsencesForScope(departmentId),
    getChargesDashboard(departmentId),
    getRooms(actor),
    listSessions({ departmentId: departmentId ?? undefined }),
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

  // TB-02: a confirmed absence on a cancelled session is "to replace/make up"
  // until a replacement or a linked make-up session exists.
  const makeupOriginals = new Set(
    allSessions
      .map((session) => session.originalSessionId)
      .filter((id): id is string => Boolean(id)),
  );
  const absenceRows = absences.map((row) => {
    const toReplace =
      row.status === 'CONFIRMED' &&
      row.sessionStatus === 'CANCELLED' &&
      !row.replacementTeacherId &&
      !makeupOriginals.has(row.sessionId);
    return { ...row, toReplace };
  });

  const absenceByTeacher = new Map<
    string,
    { teacherId: string; teacherName: string; count: number; confirmed: number; toReplace: number }
  >();
  const absenceByCourse = new Map<
    string,
    { courseId: string; courseCode: string; courseName: string; count: number; toReplace: number }
  >();
  for (const row of absenceRows) {
    const teacher = absenceByTeacher.get(row.teacherId) ?? {
      teacherId: row.teacherId,
      teacherName: row.teacherName,
      count: 0,
      confirmed: 0,
      toReplace: 0,
    };
    teacher.count += 1;
    teacher.confirmed += row.status === 'CONFIRMED' ? 1 : 0;
    teacher.toReplace += row.toReplace ? 1 : 0;
    absenceByTeacher.set(row.teacherId, teacher);

    const course = absenceByCourse.get(row.courseId) ?? {
      courseId: row.courseId,
      courseCode: row.courseCode,
      courseName: row.courseName,
      count: 0,
      toReplace: 0,
    };
    course.count += 1;
    course.toReplace += row.toReplace ? 1 : 0;
    absenceByCourse.set(row.courseId, course);
  }

  const weekStart = currentWeekStart();
  const scopedRooms = departmentId
    ? roomRows.filter((room) => room.departmentId === departmentId)
    : roomRows;
  const roomOccupancy = await Promise.all(
    scopedRooms.map(async (room) => {
      const occupancy = await getRoomOccupancy(actor, room.id, { weekStart });
      return {
        id: room.id,
        name: room.name,
        type: room.type,
        status: room.status,
        capacity: room.capacity,
        departmentId: room.departmentId,
        departmentName: room.departmentName,
        occupancyRate: occupancy.occupancyRate,
        occupiedSlots: occupancy.occupiedSlots,
        totalSlots: occupancy.totalSlots,
      };
    }),
  );

  return {
    scope: departmentId ? ('DEPARTMENT' as const) : ('UNIVERSITY' as const),
    totals: {
      students: rosterStudents,
      courses: courseIds.size,
      counters: enriched.length,
      countedAbsences: enriched.reduce((sum, counter) => sum + counter.countedAbsences, 0),
      beyondThreshold: beyondThreshold.length,
    },
    teacherAbsences: {
      totals: {
        declared: absenceRows.filter((row) => row.origin === 'DECLARED').length,
        presumed: absenceRows.filter((row) => row.status === 'PRESUMED').length,
        confirmed: absenceRows.filter((row) => row.status === 'CONFIRMED').length,
        toReplace: absenceRows.filter((row) => row.toReplace).length,
      },
      byTeacher: [...absenceByTeacher.values()].sort((a, b) =>
        a.teacherName.localeCompare(b.teacherName, 'fr'),
      ),
      byCourse: [...absenceByCourse.values()].sort((a, b) =>
        a.courseCode.localeCompare(b.courseCode),
      ),
      rows: absenceRows.slice(0, 100).map((row) => ({
        id: row.id,
        teacherId: row.teacherId,
        teacherName: row.teacherName,
        courseCode: row.courseCode,
        courseName: row.courseName,
        groupName: row.groupName,
        status: row.status,
        origin: row.origin,
        sessionStatus: row.sessionStatus,
        sessionStartsAt: row.sessionStartsAt,
        toReplace: row.toReplace,
      })),
    },
    charges,
    rooms: {
      weekStart,
      averageRate:
        roomOccupancy.length === 0
          ? 0
          : Math.round(
              (roomOccupancy.reduce((sum, room) => sum + room.occupancyRate, 0) /
                roomOccupancy.length) *
                10,
            ) / 10,
      rows: roomOccupancy.sort((a, b) => a.name.localeCompare(b.name, 'fr')),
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
