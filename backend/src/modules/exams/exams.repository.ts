import { and, asc, eq, gt, inArray, lt, or, sql, type SQL } from 'drizzle-orm';
import { db } from '../../shared/db.js';
import type { Semester } from '../auth/auth.constants.js';
import { academicGroup } from '../departments/departments.schema.js';
import { course, room } from '../timetable/timetable.schema.js';
import { exam, examRoom } from './exams.schema.js';

export type ExamRow = {
  id: string;
  courseId: string;
  courseCode: string;
  courseName: string;
  groupId: string;
  groupName: string;
  groupSection: string | null;
  startsAt: Date;
  endsAt: Date;
  semester: Semester;
  status: 'SCHEDULED' | 'CANCELLED';
  notes: string | null;
};

export type ExamRoomRow = {
  examId: string;
  roomId: string;
  roomName: string;
  roomBuilding: string | null;
  section: string | null;
  subgroup: string | null;
};

export async function listPublishedExamsForStudent(input: {
  studentId: string;
  groupId: string;
  from?: Date;
  to?: Date;
  semester?: Semester;
}): Promise<ExamRow[]> {
  const conditions: SQL[] = [
    eq(exam.isPublished, true),
    or(
      eq(exam.groupId, input.groupId),
      sql`exists (
        select 1 from student_debt
        where student_debt.student_id = ${input.studentId}
          and student_debt.course_id = ${exam.courseId}
          and student_debt.group_id = ${exam.groupId}
          and student_debt.status = 'ACTIVE'
      )`,
    ) as SQL,
  ];
  if (input.from) {
    conditions.push(gt(exam.endsAt, input.from));
  }
  if (input.to) {
    conditions.push(lt(exam.startsAt, input.to));
  }
  if (input.semester) {
    conditions.push(eq(exam.semester, input.semester));
  }

  return db
    .select({
      id: exam.id,
      courseId: exam.courseId,
      courseCode: course.code,
      courseName: course.name,
      groupId: exam.groupId,
      groupName: academicGroup.name,
      groupSection: academicGroup.section,
      startsAt: exam.startsAt,
      endsAt: exam.endsAt,
      semester: exam.semester,
      status: exam.status,
      notes: exam.notes,
    })
    .from(exam)
    .innerJoin(course, eq(exam.courseId, course.id))
    .innerJoin(academicGroup, eq(exam.groupId, academicGroup.id))
    .where(and(...conditions))
    .orderBy(asc(exam.startsAt));
}

export async function listRoomsForExams(examIds: string[]): Promise<ExamRoomRow[]> {
  if (examIds.length === 0) {
    return [];
  }
  return db
    .select({
      examId: examRoom.examId,
      roomId: room.id,
      roomName: room.name,
      roomBuilding: room.building,
      section: examRoom.section,
      subgroup: examRoom.subgroup,
    })
    .from(examRoom)
    .innerJoin(room, eq(examRoom.roomId, room.id))
    .where(inArray(examRoom.examId, examIds))
    .orderBy(asc(room.name));
}
