import { and, asc, desc, eq, gt, inArray, isNull, lte, or, sql, type SQL } from 'drizzle-orm';
import { db } from '../../shared/db.js';
import type { SessionType } from '../auth/auth.constants.js';
import { user } from '../auth/auth.schema.js';
import {
  academicGroup,
  department,
  departmentSettings,
} from '../departments/departments.schema.js';
import { classSession, course } from '../timetable/timetable.schema.js';
import {
  teachingAssignment,
  teachingCampaign,
  teachingNeed,
  teachingPreference,
  teachingPreferenceChoice,
  type AssignmentOrigin,
  type AssignmentStatus,
  type CampaignStatus,
} from './teaching.schema.js';

export type CampaignRow = {
  id: string;
  departmentId: string;
  departmentName: string;
  semester: 'S1' | 'S2';
  label: string | null;
  opensAt: Date;
  closesAt: Date;
  status: CampaignStatus;
  openedNotifiedAt: Date | null;
  reminderSentAt: Date | null;
};

export type PreferenceChoiceRow = {
  id: string;
  rank: number;
  courseId: string;
  courseCode: string;
  courseName: string;
  specialization: string;
  level: string;
  sessionType: SessionType;
  preferredSlots: string[];
  unavailableSlots: string[];
  remarks: string | null;
};

export type AssignmentRow = {
  id: string;
  campaignId: string | null;
  teacherId: string;
  teacherName: string;
  courseId: string;
  courseCode: string;
  courseName: string;
  groupId: string;
  groupName: string;
  departmentId: string;
  departmentName: string;
  sessionType: SessionType;
  origin: AssignmentOrigin;
  status: AssignmentStatus;
  sessionId: string | null;
  createdAt: Date;
};

const campaignSelection = {
  id: teachingCampaign.id,
  departmentId: teachingCampaign.departmentId,
  departmentName: department.name,
  semester: teachingCampaign.semester,
  label: teachingCampaign.label,
  opensAt: teachingCampaign.opensAt,
  closesAt: teachingCampaign.closesAt,
  status: teachingCampaign.status,
  openedNotifiedAt: teachingCampaign.openedNotifiedAt,
  reminderSentAt: teachingCampaign.reminderSentAt,
};

export async function listCampaignsForTeacher(
  teacherId: string,
  departmentId: string | null,
): Promise<CampaignRow[]> {
  const scope: SQL = departmentId
    ? (or(
        eq(teachingCampaign.departmentId, departmentId),
        sql`exists (
          select 1 from teaching_assignment ta
          where ta.campaign_id = ${teachingCampaign.id}
            and ta.teacher_id = ${teacherId}
        )`,
      ) as SQL)
    : sql`exists (
        select 1 from teaching_assignment ta
        where ta.campaign_id = ${teachingCampaign.id}
          and ta.teacher_id = ${teacherId}
      )`;

  return db
    .select(campaignSelection)
    .from(teachingCampaign)
    .innerJoin(department, eq(teachingCampaign.departmentId, department.id))
    .where(scope)
    .orderBy(desc(teachingCampaign.opensAt));
}

export async function findCampaignById(id: string): Promise<CampaignRow | undefined> {
  const rows = await db
    .select(campaignSelection)
    .from(teachingCampaign)
    .innerJoin(department, eq(teachingCampaign.departmentId, department.id))
    .where(eq(teachingCampaign.id, id))
    .limit(1);
  return rows[0];
}

export async function listCampaignsForDepartment(departmentId: string): Promise<CampaignRow[]> {
  return db
    .select(campaignSelection)
    .from(teachingCampaign)
    .innerJoin(department, eq(teachingCampaign.departmentId, department.id))
    .where(eq(teachingCampaign.departmentId, departmentId))
    .orderBy(desc(teachingCampaign.opensAt));
}

export async function listNeeds(campaignId: string) {
  return db
    .select({
      id: teachingNeed.id,
      courseId: teachingNeed.courseId,
      courseCode: course.code,
      courseName: course.name,
      groupId: teachingNeed.groupId,
      groupName: academicGroup.name,
      sessionType: teachingNeed.sessionType,
      expectedCount: teachingNeed.expectedCount,
    })
    .from(teachingNeed)
    .innerJoin(course, eq(teachingNeed.courseId, course.id))
    .leftJoin(academicGroup, eq(teachingNeed.groupId, academicGroup.id))
    .where(eq(teachingNeed.campaignId, campaignId))
    .orderBy(asc(course.code), asc(teachingNeed.sessionType));
}

export async function findPreference(campaignId: string, teacherId: string) {
  const rows = await db
    .select()
    .from(teachingPreference)
    .where(
      and(
        eq(teachingPreference.campaignId, campaignId),
        eq(teachingPreference.teacherId, teacherId),
      ),
    )
    .limit(1);
  return rows[0];
}

export async function listPreferenceChoices(preferenceId: string): Promise<PreferenceChoiceRow[]> {
  return db
    .select({
      id: teachingPreferenceChoice.id,
      rank: teachingPreferenceChoice.rank,
      courseId: teachingPreferenceChoice.courseId,
      courseCode: course.code,
      courseName: course.name,
      specialization: teachingPreferenceChoice.specialization,
      level: teachingPreferenceChoice.level,
      sessionType: teachingPreferenceChoice.sessionType,
      preferredSlots: teachingPreferenceChoice.preferredSlots,
      unavailableSlots: teachingPreferenceChoice.unavailableSlots,
      remarks: teachingPreferenceChoice.remarks,
    })
    .from(teachingPreferenceChoice)
    .innerJoin(course, eq(teachingPreferenceChoice.courseId, course.id))
    .where(eq(teachingPreferenceChoice.preferenceId, preferenceId))
    .orderBy(asc(teachingPreferenceChoice.rank));
}

export type ChoiceInput = {
  rank: number;
  courseId: string;
  specialization: string;
  level: string;
  sessionType: SessionType;
  preferredSlots: string[];
  unavailableSlots: string[];
  remarks?: string | null;
};

export async function savePreference(input: {
  campaignId: string;
  teacherId: string;
  choices: ChoiceInput[];
}) {
  return db.transaction(async (tx) => {
    const existing = await tx
      .select()
      .from(teachingPreference)
      .where(
        and(
          eq(teachingPreference.campaignId, input.campaignId),
          eq(teachingPreference.teacherId, input.teacherId),
        ),
      )
      .limit(1);

    let preferenceId = existing[0]?.id;
    const now = new Date();
    if (preferenceId) {
      const updated = await tx
        .update(teachingPreference)
        .set({ updatedAt: now })
        .where(eq(teachingPreference.id, preferenceId))
        .returning({ id: teachingPreference.id });
      preferenceId = updated[0]!.id;
      await tx
        .delete(teachingPreferenceChoice)
        .where(eq(teachingPreferenceChoice.preferenceId, preferenceId));
    } else {
      const inserted = await tx
        .insert(teachingPreference)
        .values({
          campaignId: input.campaignId,
          teacherId: input.teacherId,
          submittedAt: now,
          updatedAt: now,
        })
        .returning({ id: teachingPreference.id });
      preferenceId = inserted[0]!.id;
    }

    await tx.insert(teachingPreferenceChoice).values(
      input.choices.map((choice) => ({
        preferenceId: preferenceId!,
        rank: choice.rank,
        courseId: choice.courseId,
        specialization: choice.specialization,
        level: choice.level,
        sessionType: choice.sessionType,
        preferredSlots: choice.preferredSlots,
        unavailableSlots: choice.unavailableSlots,
        remarks: choice.remarks ?? null,
      })),
    );

    return preferenceId;
  });
}

export type CampaignPreferenceRow = {
  id: string;
  teacherId: string;
  teacherName: string;
  submittedAt: Date | null;
  updatedAt: Date | null;
};

export async function listPreferencesForCampaign(
  campaignId: string,
): Promise<CampaignPreferenceRow[]> {
  return db
    .select({
      id: teachingPreference.id,
      teacherId: teachingPreference.teacherId,
      teacherName: user.name,
      submittedAt: teachingPreference.submittedAt,
      updatedAt: teachingPreference.updatedAt,
    })
    .from(teachingPreference)
    .innerJoin(user, eq(teachingPreference.teacherId, user.id))
    .where(eq(teachingPreference.campaignId, campaignId))
    .orderBy(asc(user.name));
}

export async function listAssignmentsForCampaign(campaignId: string): Promise<AssignmentRow[]> {
  return db
    .select({
      id: teachingAssignment.id,
      campaignId: teachingAssignment.campaignId,
      teacherId: teachingAssignment.teacherId,
      teacherName: user.name,
      courseId: teachingAssignment.courseId,
      courseCode: course.code,
      courseName: course.name,
      groupId: teachingAssignment.groupId,
      groupName: academicGroup.name,
      departmentId: teachingAssignment.departmentId,
      departmentName: department.name,
      sessionType: teachingAssignment.sessionType,
      origin: teachingAssignment.origin,
      status: teachingAssignment.status,
      sessionId: teachingAssignment.sessionId,
      createdAt: teachingAssignment.createdAt,
    })
    .from(teachingAssignment)
    .innerJoin(user, eq(teachingAssignment.teacherId, user.id))
    .innerJoin(course, eq(teachingAssignment.courseId, course.id))
    .innerJoin(academicGroup, eq(teachingAssignment.groupId, academicGroup.id))
    .innerJoin(department, eq(teachingAssignment.departmentId, department.id))
    .where(eq(teachingAssignment.campaignId, campaignId))
    .orderBy(asc(course.code), asc(academicGroup.name), asc(user.name));
}

// Teachers who belong to the department, either by primary attachment or by a
// validated assignment there (cross-department teacher). Used by V-04 to show
// every eligible load.
export async function listDepartmentTeachers(departmentId: string) {
  return db
    .selectDistinctOn([user.id], {
      id: user.id,
      name: user.name,
      firstName: user.firstName,
      lastName: user.lastName,
      email: user.email,
      grade: user.grade,
      teacherStatus: user.teacherStatus,
    })
    .from(user)
    .leftJoin(teachingAssignment, eq(teachingAssignment.teacherId, user.id))
    .where(
      and(
        eq(user.role, 'TEACHER'),
        eq(user.status, 'ACTIVE'),
        or(
          eq(user.departmentId, departmentId),
          and(
            eq(teachingAssignment.departmentId, departmentId),
            eq(teachingAssignment.status, 'VALIDATED'),
          ),
        ),
      ),
    )
    .orderBy(asc(user.id));
}

export async function listTeacherOptions(departmentId?: string) {
  return db
    .select({
      id: user.id,
      name: user.name,
      grade: user.grade,
      teacherStatus: user.teacherStatus,
      departmentId: user.departmentId,
      departmentName: department.name,
    })
    .from(user)
    .leftJoin(department, eq(user.departmentId, department.id))
    .where(
      and(
        eq(user.role, 'TEACHER'),
        eq(user.status, 'ACTIVE'),
        departmentId ? eq(user.departmentId, departmentId) : undefined,
      ),
    )
    .orderBy(asc(user.lastName), asc(user.firstName));
}

export async function listAllActiveTeachers() {
  return db
    .select({ id: user.id })
    .from(user)
    .where(and(eq(user.role, 'TEACHER'), eq(user.status, 'ACTIVE')))
    .orderBy(asc(user.lastName), asc(user.firstName));
}

export async function listAllCampaigns(): Promise<CampaignRow[]> {
  return db
    .select(campaignSelection)
    .from(teachingCampaign)
    .innerJoin(department, eq(teachingCampaign.departmentId, department.id))
    .orderBy(desc(teachingCampaign.opensAt));
}

export async function listPermanentTeachers(departmentId: string) {
  return db
    .select({ id: user.id, name: user.name, email: user.email, grade: user.grade })
    .from(user)
    .where(
      and(
        eq(user.role, 'TEACHER'),
        eq(user.status, 'ACTIVE'),
        eq(user.teacherStatus, 'PERMANENT'),
        eq(user.departmentId, departmentId),
      ),
    );
}

export async function listSubmittedTeacherIds(campaignId: string): Promise<string[]> {
  const rows = await db
    .select({ teacherId: teachingPreference.teacherId })
    .from(teachingPreference)
    .where(eq(teachingPreference.campaignId, campaignId));
  return rows.map((row) => row.teacherId);
}

export async function listAssignmentsForTeacher(teacherId: string): Promise<AssignmentRow[]> {
  return db
    .select({
      id: teachingAssignment.id,
      campaignId: teachingAssignment.campaignId,
      teacherId: teachingAssignment.teacherId,
      teacherName: user.name,
      courseId: teachingAssignment.courseId,
      courseCode: course.code,
      courseName: course.name,
      groupId: teachingAssignment.groupId,
      groupName: academicGroup.name,
      departmentId: teachingAssignment.departmentId,
      departmentName: department.name,
      sessionType: teachingAssignment.sessionType,
      origin: teachingAssignment.origin,
      status: teachingAssignment.status,
      sessionId: teachingAssignment.sessionId,
      createdAt: teachingAssignment.createdAt,
    })
    .from(teachingAssignment)
    .innerJoin(user, eq(teachingAssignment.teacherId, user.id))
    .innerJoin(course, eq(teachingAssignment.courseId, course.id))
    .innerJoin(academicGroup, eq(teachingAssignment.groupId, academicGroup.id))
    .innerJoin(department, eq(teachingAssignment.departmentId, department.id))
    .where(eq(teachingAssignment.teacherId, teacherId))
    .orderBy(asc(department.name), asc(course.code), asc(academicGroup.name));
}

// V-07: only a validated assignment for this subject, type and group qualifies
// a teacher to be placed on a session.
export async function isTeacherAssigned(input: {
  teacherId: string;
  courseId: string;
  groupId: string;
  sessionType: SessionType;
}): Promise<boolean> {
  const rows = await db
    .select({ id: teachingAssignment.id })
    .from(teachingAssignment)
    .where(
      and(
        eq(teachingAssignment.teacherId, input.teacherId),
        eq(teachingAssignment.courseId, input.courseId),
        eq(teachingAssignment.groupId, input.groupId),
        eq(teachingAssignment.sessionType, input.sessionType),
        eq(teachingAssignment.status, 'VALIDATED'),
      ),
    )
    .limit(1);
  return Boolean(rows[0]);
}

// V-07: eligible teachers for the session form. Only a validated assignment
// for the exact subject, group and session type qualifies. The teacher's
// lowest wish rank and declared slots are returned so the UI can propose the
// preferred teachers first.
export type EligibleTeacherRow = {
  id: string;
  name: string;
  firstName: string;
  lastName: string;
  teacherStatus: string | null;
  grade: string | null;
  preferenceRank: number | null;
  preferredSlots: string[];
  unavailableSlots: string[];
};

export async function listEligibleTeachers(input: {
  courseId: string;
  groupId: string;
  sessionType: SessionType;
}): Promise<EligibleTeacherRow[]> {
  const rows = await db
    .select({
      id: user.id,
      name: user.name,
      firstName: user.firstName,
      lastName: user.lastName,
      teacherStatus: user.teacherStatus,
      grade: user.grade,
    })
    .from(teachingAssignment)
    .innerJoin(user, eq(teachingAssignment.teacherId, user.id))
    .where(
      and(
        eq(teachingAssignment.courseId, input.courseId),
        eq(teachingAssignment.groupId, input.groupId),
        eq(teachingAssignment.sessionType, input.sessionType),
        eq(teachingAssignment.status, 'VALIDATED'),
        eq(user.role, 'TEACHER'),
        eq(user.status, 'ACTIVE'),
      ),
    )
    .orderBy(asc(user.lastName), asc(user.firstName));

  const unique = new Map<string, EligibleTeacherRow>();
  for (const row of rows) {
    if (!unique.has(row.id)) {
      unique.set(row.id, {
        ...row,
        preferenceRank: null,
        preferredSlots: [],
        unavailableSlots: [],
      });
    }
  }
  if (unique.size === 0) {
    return [];
  }

  const choices = await db
    .select({
      teacherId: teachingPreference.teacherId,
      rank: teachingPreferenceChoice.rank,
      preferredSlots: teachingPreferenceChoice.preferredSlots,
      unavailableSlots: teachingPreferenceChoice.unavailableSlots,
    })
    .from(teachingPreferenceChoice)
    .innerJoin(teachingPreference, eq(teachingPreferenceChoice.preferenceId, teachingPreference.id))
    .where(
      and(
        inArray(teachingPreference.teacherId, [...unique.keys()]),
        eq(teachingPreferenceChoice.courseId, input.courseId),
        eq(teachingPreferenceChoice.sessionType, input.sessionType),
      ),
    )
    .orderBy(asc(teachingPreferenceChoice.rank));

  for (const choice of choices) {
    const teacher = unique.get(choice.teacherId);
    if (!teacher || teacher.preferenceRank !== null) {
      continue;
    }
    teacher.preferenceRank = choice.rank;
    teacher.preferredSlots = choice.preferredSlots ?? [];
    teacher.unavailableSlots = choice.unavailableSlots ?? [];
  }

  return [...unique.values()].sort((a, b) => {
    const rankA = a.preferenceRank ?? Number.MAX_SAFE_INTEGER;
    const rankB = b.preferenceRank ?? Number.MAX_SAFE_INTEGER;
    if (rankA !== rankB) {
      return rankA - rankB;
    }
    return `${a.lastName} ${a.firstName}`.localeCompare(`${b.lastName} ${b.firstName}`, 'fr');
  });
}

// RG-08: slots the teacher declared unavailable in a submitted wishes sheet.
export async function listUnavailableSlotsForTeacher(input: {
  teacherId: string;
  courseId: string;
  sessionType: SessionType;
}): Promise<string[]> {
  const rows = await db
    .select({ slots: teachingPreferenceChoice.unavailableSlots })
    .from(teachingPreferenceChoice)
    .innerJoin(teachingPreference, eq(teachingPreferenceChoice.preferenceId, teachingPreference.id))
    .where(
      and(
        eq(teachingPreference.teacherId, input.teacherId),
        eq(teachingPreferenceChoice.courseId, input.courseId),
        eq(teachingPreferenceChoice.sessionType, input.sessionType),
      ),
    );
  return rows.flatMap((row) => row.slots ?? []);
}

// AE-06: a replacement session counts in the replacement teacher's volume even
// though it is not part of their validated assignment.
export async function listReplacementSessionsForTeacher(teacherId: string) {
  return db
    .select({
      departmentId: course.departmentId,
      departmentName: department.name,
      sessionType: classSession.sessionType,
    })
    .from(classSession)
    .innerJoin(course, eq(classSession.courseId, course.id))
    .innerJoin(department, eq(course.departmentId, department.id))
    .where(
      and(eq(classSession.replacementTeacherId, teacherId), eq(classSession.status, 'SCHEDULED')),
    );
}

export async function findAssignmentById(id: string): Promise<AssignmentRow | undefined> {
  const rows = await db
    .select({
      id: teachingAssignment.id,
      campaignId: teachingAssignment.campaignId,
      teacherId: teachingAssignment.teacherId,
      teacherName: user.name,
      courseId: teachingAssignment.courseId,
      courseCode: course.code,
      courseName: course.name,
      groupId: teachingAssignment.groupId,
      groupName: academicGroup.name,
      departmentId: teachingAssignment.departmentId,
      departmentName: department.name,
      sessionType: teachingAssignment.sessionType,
      origin: teachingAssignment.origin,
      status: teachingAssignment.status,
      sessionId: teachingAssignment.sessionId,
      createdAt: teachingAssignment.createdAt,
    })
    .from(teachingAssignment)
    .innerJoin(user, eq(teachingAssignment.teacherId, user.id))
    .innerJoin(course, eq(teachingAssignment.courseId, course.id))
    .innerJoin(academicGroup, eq(teachingAssignment.groupId, academicGroup.id))
    .innerJoin(department, eq(teachingAssignment.departmentId, department.id))
    .where(eq(teachingAssignment.id, id))
    .limit(1);
  return rows[0];
}

export async function createAssignmentRecord(input: {
  campaignId?: string | null;
  teacherId: string;
  courseId: string;
  groupId: string;
  departmentId: string;
  sessionType: SessionType;
  origin: AssignmentOrigin;
  status: AssignmentStatus;
  sessionId?: string | null;
  createdById: string;
}) {
  const rows = await db
    .insert(teachingAssignment)
    .values({
      campaignId: input.campaignId ?? null,
      teacherId: input.teacherId,
      courseId: input.courseId,
      groupId: input.groupId,
      departmentId: input.departmentId,
      sessionType: input.sessionType,
      origin: input.origin,
      status: input.status,
      sessionId: input.sessionId ?? null,
      createdById: input.createdById,
    })
    .returning({ id: teachingAssignment.id });
  return rows[0]!.id;
}

export async function updateAssignmentRecord(
  id: string,
  patch: Partial<{
    campaignId: string | null;
    teacherId: string;
    courseId: string;
    groupId: string;
    departmentId: string;
    sessionType: SessionType;
    origin: AssignmentOrigin;
    status: AssignmentStatus;
    sessionId: string | null;
  }>,
) {
  const rows = await db
    .update(teachingAssignment)
    .set({ ...patch, updatedAt: new Date() })
    .where(eq(teachingAssignment.id, id))
    .returning({ id: teachingAssignment.id });
  return rows[0]?.id;
}

export async function findAssignmentForSession(sessionId: string) {
  const rows = await db
    .select({ id: teachingAssignment.id })
    .from(teachingAssignment)
    .where(eq(teachingAssignment.sessionId, sessionId))
    .limit(1);
  return rows[0];
}

export async function getDepartmentSettings(departmentId: string) {
  const rows = await db
    .select()
    .from(departmentSettings)
    .where(eq(departmentSettings.departmentId, departmentId))
    .limit(1);
  return rows[0];
}

export async function listDepartmentSettings(departmentIds: string[]) {
  if (departmentIds.length === 0) {
    return [];
  }
  return db
    .select()
    .from(departmentSettings)
    .where(inArray(departmentSettings.departmentId, departmentIds));
}

export async function upsertDepartmentSettings(input: {
  departmentId: string;
  updatedById: string;
  tdWeight?: number | null;
  tpWeight?: number | null;
  referenceWorkloadByGrade?: Record<string, number>;
  teacherAbsenceGraceMinutes?: number;
  preferenceReminderDays?: number;
  ramadanSlots?: { start: string; end: string }[];
  updatedAt: Date;
}) {
  await db
    .insert(departmentSettings)
    .values({
      departmentId: input.departmentId,
      tdWeight: input.tdWeight ?? null,
      tpWeight: input.tpWeight ?? null,
      referenceWorkloadByGrade: input.referenceWorkloadByGrade ?? {},
      teacherAbsenceGraceMinutes: input.teacherAbsenceGraceMinutes ?? 15,
      preferenceReminderDays: input.preferenceReminderDays ?? 2,
      ramadanSlots: input.ramadanSlots ?? [],
      updatedById: input.updatedById,
      updatedAt: input.updatedAt,
    })
    .onConflictDoUpdate({
      target: departmentSettings.departmentId,
      set: {
        ...(input.tdWeight !== undefined ? { tdWeight: input.tdWeight } : {}),
        ...(input.tpWeight !== undefined ? { tpWeight: input.tpWeight } : {}),
        ...(input.referenceWorkloadByGrade !== undefined
          ? { referenceWorkloadByGrade: input.referenceWorkloadByGrade }
          : {}),
        ...(input.teacherAbsenceGraceMinutes !== undefined
          ? { teacherAbsenceGraceMinutes: input.teacherAbsenceGraceMinutes }
          : {}),
        ...(input.preferenceReminderDays !== undefined
          ? { preferenceReminderDays: input.preferenceReminderDays }
          : {}),
        ...(input.ramadanSlots !== undefined ? { ramadanSlots: input.ramadanSlots } : {}),
        updatedById: input.updatedById,
        updatedAt: input.updatedAt,
      },
    });
}

export async function findCourseForCampaign(courseId: string) {
  const rows = await db
    .select({
      id: course.id,
      code: course.code,
      name: course.name,
      level: course.level,
      departmentId: course.departmentId,
    })
    .from(course)
    .where(eq(course.id, courseId))
    .limit(1);
  return rows[0];
}

export async function createCampaignRecord(input: {
  departmentId: string;
  semester: 'S1' | 'S2';
  label?: string | null;
  opensAt: Date;
  closesAt: Date;
  createdById: string;
}) {
  const rows = await db
    .insert(teachingCampaign)
    .values({
      departmentId: input.departmentId,
      semester: input.semester,
      label: input.label ?? null,
      opensAt: input.opensAt,
      closesAt: input.closesAt,
      status: 'OPEN',
      createdById: input.createdById,
    })
    .returning({ id: teachingCampaign.id });
  return rows[0]!.id;
}

export async function closeCampaignRecord(id: string) {
  const rows = await db
    .update(teachingCampaign)
    .set({ status: 'CLOSED', updatedAt: new Date() })
    .where(eq(teachingCampaign.id, id))
    .returning({ id: teachingCampaign.id });
  return rows[0]?.id;
}

export async function markReminderSent(id: string) {
  await db
    .update(teachingCampaign)
    .set({ reminderSentAt: new Date(), updatedAt: new Date() })
    .where(eq(teachingCampaign.id, id));
}

// V-01: campaigns whose opening date has passed but whose permanent teachers
// have not been notified yet. The sweep is idempotent.
export async function listCampaignsAwaitingOpeningNotification(now: Date): Promise<CampaignRow[]> {
  return db
    .select(campaignSelection)
    .from(teachingCampaign)
    .innerJoin(department, eq(teachingCampaign.departmentId, department.id))
    .where(
      and(
        eq(teachingCampaign.status, 'OPEN'),
        lte(teachingCampaign.opensAt, now),
        gt(teachingCampaign.closesAt, now),
        isNull(teachingCampaign.openedNotifiedAt),
      ),
    );
}

export async function markOpeningNotified(id: string) {
  await db
    .update(teachingCampaign)
    .set({ openedNotifiedAt: new Date(), updatedAt: new Date() })
    .where(eq(teachingCampaign.id, id));
}

export async function addNeedRecord(input: {
  campaignId: string;
  courseId: string;
  groupId?: string | null;
  sessionType: SessionType;
  expectedCount: number;
}) {
  await db
    .insert(teachingNeed)
    .values({
      campaignId: input.campaignId,
      courseId: input.courseId,
      groupId: input.groupId ?? null,
      sessionType: input.sessionType,
      expectedCount: input.expectedCount,
    })
    .onConflictDoNothing();
}

// A teacher whose primary department differs can still be scheduled in another
// department once N1 validated an assignment there (cross-department teacher).
export async function teacherTeachesInDepartment(
  teacherId: string,
  departmentId: string,
): Promise<boolean> {
  const rows = await db
    .select({ id: teachingAssignment.id })
    .from(teachingAssignment)
    .where(
      and(
        eq(teachingAssignment.teacherId, teacherId),
        eq(teachingAssignment.departmentId, departmentId),
        eq(teachingAssignment.status, 'VALIDATED'),
      ),
    )
    .limit(1);
  return rows.length > 0;
}

export async function listOpenCampaignsDueForReminder(now: Date) {
  const rows = await db
    .select(campaignSelection)
    .from(teachingCampaign)
    .innerJoin(department, eq(teachingCampaign.departmentId, department.id))
    .leftJoin(
      departmentSettings,
      eq(departmentSettings.departmentId, teachingCampaign.departmentId),
    )
    .where(
      and(
        eq(teachingCampaign.status, 'OPEN'),
        isNull(teachingCampaign.reminderSentAt),
        gt(teachingCampaign.closesAt, now),
        sql`${teachingCampaign.closesAt} <= ${now}::timestamptz + (coalesce(${departmentSettings.preferenceReminderDays}, 2) || ' days')::interval`,
      ),
    );
  return rows;
}
