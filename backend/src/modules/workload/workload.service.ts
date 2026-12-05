import { and, asc, desc, eq, inArray } from 'drizzle-orm';
import { HttpError } from '../../shared/http-error.js';
import { db } from '../../shared/db.js';
import { recordAudit } from '../audit/audit.repository.js';
import {
  createNotificationsForUsers,
  listChefsForDepartment,
} from '../notifications/notifications.repository.js';
import { user } from '../auth/auth.schema.js';
import { course } from '../timetable/timetable.schema.js';
import {
  academicGroup,
} from '../departments/departments.schema.js';
import type { Actor } from '../auth/auth.actor.js';
import { assertDepartmentInActorFaculty, listActorDepartmentIds } from '../departments/faculty-access.service.js';
import {
  departmentWorkloadSettings,
  preferenceCampaign,
  teacherPreference,
  teacherWorkloadProfile,
  teachingNeed,
  workloadAllocation,
} from './workload.schema.js';

type SessionType = 'LECTURE' | 'TUTORIAL' | 'PRACTICAL';

function requireChef(actor: Actor): string {
  if (actor.role !== 'CHEF_DE_DEPARTEMENT' || !actor.departmentId) {
    throw new HttpError(
      403,
      'FORBIDDEN',
      'Only a Chef de département can manage workload campaigns',
    );
  }

  return actor.departmentId;
}

function requiredText(value: unknown, label: string): string {
  if (typeof value !== 'string' || !value.trim()) {
    throw new HttpError(400, 'VALIDATION_ERROR', `${label} is required`);
  }

  return value.trim();
}

function requiredDate(value: unknown, label: string): Date {
  const date = new Date(String(value));

  if (!value || Number.isNaN(date.getTime())) {
    throw new HttpError(400, 'VALIDATION_ERROR', `${label} is invalid`);
  }

  return date;
}

function requiredPositiveInteger(value: unknown, label: string): number {
  const number = Number(value);

  if (!Number.isInteger(number) || number < 1) {
    throw new HttpError(
      400,
      'VALIDATION_ERROR',
      `${label} must be a positive integer`,
    );
  }

  return number;
}

function validateSessionType(value: unknown): SessionType {
  if (
    value !== 'LECTURE' &&
    value !== 'TUTORIAL' &&
    value !== 'PRACTICAL'
  ) {
    throw new HttpError(400, 'VALIDATION_ERROR', 'Invalid session type');
  }

  return value;
}

async function getCampaignForDepartment(
  campaignId: string,
  departmentId: string,
) {
  const [campaign] = await db
    .select()
    .from(preferenceCampaign)
    .where(
      and(
        eq(preferenceCampaign.id, campaignId),
        eq(preferenceCampaign.departmentId, departmentId),
      ),
    )
    .limit(1);

  if (!campaign) {
    throw new HttpError(404, 'NOT_FOUND', 'Campaign not found');
  }

  return campaign;
}

async function getCampaignForActor(actor: Actor, campaignId: string) {
  const [campaign] = await db
    .select()
    .from(preferenceCampaign)
    .where(eq(preferenceCampaign.id, campaignId))
    .limit(1);
  if (!campaign) throw new HttpError(404, 'NOT_FOUND', 'Campaign not found');
  if (actor.role === 'DOYEN') {
    await assertDepartmentInActorFaculty(actor, campaign.departmentId);
  } else if (actor.role === 'CHEF_DE_DEPARTEMENT' && actor.departmentId === campaign.departmentId) {
    return campaign;
  } else {
    throw new HttpError(403, 'FORBIDDEN', 'You cannot access this campaign');
  }
  return campaign;
}

async function notifyDepartmentTeachers(
  departmentId: string,
  input: {
    type:
      | 'WORKLOAD_CAMPAIGN_OPENED'
      | 'WORKLOAD_PREFERENCES_SUBMITTED'
      | 'WORKLOAD_REMINDER'
      | 'WORKLOAD_ALLOCATED';
    title: string;
    message: string;
    relatedEntityId?: string;
  },
): Promise<void> {
  const teachers = await db
    .select({ id: user.id })
    .from(user)
    .where(
      and(
        eq(user.departmentId, departmentId),
        eq(user.role, 'TEACHER'),
        eq(user.status, 'ACTIVE'),
      ),
    );

  await createNotificationsForUsers(
    teachers.map((teacher) => teacher.id),
    input,
  );
}

export async function listCampaigns(actor: Actor) {
  if (actor.role === 'TEACHER' && actor.departmentId) {
    return db
      .select()
      .from(preferenceCampaign)
      .where(
        and(
          eq(preferenceCampaign.departmentId, actor.departmentId),
          inArray(preferenceCampaign.status, ['OPEN', 'CLOSED', 'VALIDATED']),
        ),
      )
      .orderBy(desc(preferenceCampaign.createdAt));
  }

  if (actor.role === 'DOYEN') {
    const departmentIds = await listActorDepartmentIds(actor);
    if (departmentIds.length === 0) return [];
    return db
      .select()
      .from(preferenceCampaign)
      .where(inArray(preferenceCampaign.departmentId, departmentIds))
      .orderBy(desc(preferenceCampaign.createdAt));
  }
  const departmentId = requireChef(actor);

  return db
    .select()
    .from(preferenceCampaign)
    .where(eq(preferenceCampaign.departmentId, departmentId))
    .orderBy(desc(preferenceCampaign.createdAt));
}

export async function createCampaign(
  actor: Actor,
  input: {
    semester: unknown;
    title: unknown;
    startsAt: unknown;
    closesAt: unknown;
  },
) {
  const departmentId = requireChef(actor);
  const semester = requiredText(input.semester, 'Semester');
  const title = requiredText(input.title, 'Campaign title');
  const startsAt = requiredDate(input.startsAt, 'Start date');
  const closesAt = requiredDate(input.closesAt, 'Closing date');

  if (!['S1', 'S2'].includes(semester)) {
    throw new HttpError(400, 'VALIDATION_ERROR', 'Semester must be S1 or S2');
  }

  if (closesAt <= startsAt) {
    throw new HttpError(
      400,
      'VALIDATION_ERROR',
      'Closing date must be after the start date',
    );
  }

  const [campaign] = await db
    .insert(preferenceCampaign)
    .values({
      departmentId,
      semester,
      title,
      startsAt,
      closesAt,
      status: 'OPEN',
      openedAt: new Date(),
      createdById: actor.id,
    })
    .returning();

  await notifyDepartmentTeachers(departmentId, {
    type: 'WORKLOAD_CAMPAIGN_OPENED',
    title: 'Nouvelle campagne de vœux',
    message: `La campagne "${title}" est ouverte. Soumettez vos préférences avant la date limite.`,
    relatedEntityId: campaign.id,
  });

  await recordAudit({
    actorId: actor.id,
    action: 'WORKLOAD_CAMPAIGN_CREATED',
    details: {
      campaignId: campaign.id,
      departmentId,
      semester,
      title,
    },
  });

  return campaign;
}

export async function closeCampaign(actor: Actor, campaignId: string) {
  const departmentId = requireChef(actor);
  const campaign = await getCampaignForDepartment(campaignId, departmentId);

  if (campaign.status !== 'OPEN') {
    throw new HttpError(
      409,
      'CAMPAIGN_NOT_OPEN',
      'Only an open campaign can be closed',
    );
  }

  const [updated] = await db
    .update(preferenceCampaign)
    .set({
      status: 'CLOSED',
      closedAt: new Date(),
      updatedAt: new Date(),
    })
    .where(eq(preferenceCampaign.id, campaignId))
    .returning();

  await recordAudit({
    actorId: actor.id,
    action: 'WORKLOAD_CAMPAIGN_CLOSED',
    details: { campaignId },
  });

  return updated;
}

export async function listNeeds(actor: Actor, campaignId: string) {
  const campaign = actor.role === 'TEACHER' && actor.departmentId
    ? await getCampaignForDepartment(campaignId, actor.departmentId)
    : await getCampaignForActor(actor, campaignId);
  const departmentId = campaign.departmentId;
  if (actor.role === 'TEACHER' && campaign.status === 'DRAFT') {
    throw new HttpError(404, 'NOT_FOUND', 'Campaign not found');
  }

  return db
    .select({
      id: teachingNeed.id,
      campaignId: teachingNeed.campaignId,
      courseId: teachingNeed.courseId,
      courseCode: course.code,
      courseName: course.name,
      sessionType: teachingNeed.sessionType,
      specialization: teachingNeed.specialization,
      level: teachingNeed.level,
      section: teachingNeed.section,
      groupId: teachingNeed.groupId,
      groupName: academicGroup.name,
      quantity: teachingNeed.quantity,
      notes: teachingNeed.notes,
      createdAt: teachingNeed.createdAt,
    })
    .from(teachingNeed)
    .innerJoin(course, eq(course.id, teachingNeed.courseId))
    .leftJoin(academicGroup, eq(academicGroup.id, teachingNeed.groupId))
    .where(
      and(
        eq(teachingNeed.campaignId, campaignId),
        eq(teachingNeed.departmentId, departmentId),
      ),
    )
    .orderBy(asc(course.code));
}

export async function createNeed(
  actor: Actor,
  campaignId: string,
  input: {
    courseId: unknown;
    sessionType: unknown;
    specialization: unknown;
    level: unknown;
    section: unknown;
    groupId?: unknown;
    quantity?: unknown;
    notes?: unknown;
  },
) {
  const departmentId = requireChef(actor);
  const campaign = await getCampaignForDepartment(campaignId, departmentId);

  if (campaign.status !== 'OPEN') {
    throw new HttpError(
      409,
      'CAMPAIGN_NOT_OPEN',
      'Teaching needs can only be changed while the campaign is open',
    );
  }

  const courseId = requiredText(input.courseId, 'Course');
  const sessionType = validateSessionType(input.sessionType);
  const specialization = requiredText(input.specialization, 'Specialization');
  const level = requiredText(input.level, 'Level');
  const section = requiredText(input.section, 'Section');
  const quantity =
    input.quantity === undefined
      ? 1
      : requiredPositiveInteger(input.quantity, 'Quantity');

  const [selectedCourse] = await db
    .select({ id: course.id })
    .from(course)
    .where(
      and(
        eq(course.id, courseId),
        eq(course.departmentId, departmentId),
      ),
    )
    .limit(1);

  if (!selectedCourse) {
    throw new HttpError(
      404,
      'COURSE_NOT_FOUND',
      'The course does not belong to your department',
    );
  }

  let groupId: string | null = null;

  if (input.groupId) {
    groupId = requiredText(input.groupId, 'Group');

    const [selectedGroup] = await db
      .select({ id: academicGroup.id })
      .from(academicGroup)
      .where(
        and(
          eq(academicGroup.id, groupId),
          eq(academicGroup.departmentId, departmentId),
        ),
      )
      .limit(1);

    if (!selectedGroup) {
      throw new HttpError(
        404,
        'GROUP_NOT_FOUND',
        'The group does not belong to your department',
      );
    }
  }

  const [need] = await db
    .insert(teachingNeed)
    .values({
      campaignId,
      departmentId,
      courseId,
      sessionType,
      specialization,
      level,
      section,
      groupId,
      quantity,
      notes:
        typeof input.notes === 'string' && input.notes.trim()
          ? input.notes.trim()
          : null,
    })
    .returning();

  await recordAudit({
    actorId: actor.id,
    action: 'WORKLOAD_NEED_CREATED',
    details: { campaignId, needId: need.id, quantity },
  });

  return need;
}

export async function listPreferences(actor: Actor, campaignId: string) {
  await getCampaignForActor(actor, campaignId);

  return db
    .select({
      id: teacherPreference.id,
      teacherId: teacherPreference.teacherId,
      teacherName: user.name,
      teacherEmail: user.email,
      courseId: teacherPreference.courseId,
      courseCode: course.code,
      courseName: course.name,
      sessionType: teacherPreference.sessionType,
      specialization: teacherPreference.specialization,
      level: teacherPreference.level,
      section: teacherPreference.section,
      rank: teacherPreference.rank,
      preferredSlots: teacherPreference.preferredSlots,
      unavailableSlots: teacherPreference.unavailableSlots,
      remarks: teacherPreference.remarks,
      updatedAt: teacherPreference.updatedAt,
    })
    .from(teacherPreference)
    .innerJoin(user, eq(user.id, teacherPreference.teacherId))
    .innerJoin(course, eq(course.id, teacherPreference.courseId))
    .where(eq(teacherPreference.campaignId, campaignId))
    .orderBy(asc(user.name), asc(teacherPreference.rank));
}

export async function getMyPreferences(
  actor: Actor,
  campaignId: string,
) {
  if (actor.role !== 'TEACHER' || !actor.departmentId) {
    throw new HttpError(403, 'FORBIDDEN', 'Teacher access required');
  }

  const [campaign] = await db
    .select()
    .from(preferenceCampaign)
    .where(
      and(
        eq(preferenceCampaign.id, campaignId),
        eq(preferenceCampaign.departmentId, actor.departmentId),
      ),
    )
    .limit(1);

  if (!campaign) {
    throw new HttpError(404, 'NOT_FOUND', 'Campaign not found');
  }

  return db
    .select()
    .from(teacherPreference)
    .where(
      and(
        eq(teacherPreference.campaignId, campaignId),
        eq(teacherPreference.teacherId, actor.id),
      ),
    )
    .orderBy(asc(teacherPreference.rank));
}

export async function saveMyPreferences(
  actor: Actor,
  campaignId: string,
  input: {
    preferences: unknown;
  },
) {
  if (actor.role !== 'TEACHER' || !actor.departmentId) {
    throw new HttpError(403, 'FORBIDDEN', 'Teacher access required');
  }

  const [campaign] = await db
    .select()
    .from(preferenceCampaign)
    .where(
      and(
        eq(preferenceCampaign.id, campaignId),
        eq(preferenceCampaign.departmentId, actor.departmentId),
      ),
    )
    .limit(1);

  if (!campaign) {
    throw new HttpError(404, 'NOT_FOUND', 'Campaign not found');
  }

  if (
    campaign.status !== 'OPEN' ||
    new Date() < campaign.startsAt ||
    new Date() > campaign.closesAt
  ) {
    throw new HttpError(
      409,
      'CAMPAIGN_CLOSED',
      'The preference campaign is not accepting submissions',
    );
  }

  if (!Array.isArray(input.preferences) || input.preferences.length < 3) {
    throw new HttpError(
      400,
      'MINIMUM_PREFERENCES',
      'At least three ranked preferences are required',
    );
  }

  const preferences = input.preferences as unknown[];
  if (
    preferences.some(
      (item) => item === null || typeof item !== 'object' || Array.isArray(item),
    )
  ) {
    throw new HttpError(400, 'INVALID_PREFERENCES', 'Each preference must be an object');
  }
  const preferenceItems = preferences as Array<Record<string, unknown>>;
  const ranks = preferenceItems.map((item) => Number(item.rank));

  if (
    ranks.some((rank) => !Number.isInteger(rank) || rank < 1) ||
    new Set(ranks).size !== ranks.length
  ) {
    throw new HttpError(
      400,
      'INVALID_RANKS',
      'Preference ranks must be unique positive integers',
    );
  }

  const courseIds = [
    ...new Set(
      preferenceItems.map((item) => requiredText(item.courseId, 'Course')),
    ),
  ];

  const validCourses = await db
    .select({ id: course.id })
    .from(course)
    .where(
      and(
        eq(course.departmentId, actor.departmentId),
        inArray(course.id, courseIds),
      ),
    );

  if (validCourses.length !== courseIds.length) {
    throw new HttpError(
      400,
      'INVALID_COURSE',
      'Every preferred course must belong to your department',
    );
  }

  const campaignNeeds = await db
    .select({
      courseId: teachingNeed.courseId,
      sessionType: teachingNeed.sessionType,
      specialization: teachingNeed.specialization,
      level: teachingNeed.level,
      section: teachingNeed.section,
    })
    .from(teachingNeed)
    .where(
      and(
        eq(teachingNeed.campaignId, campaignId),
        eq(teachingNeed.departmentId, actor.departmentId),
      ),
    );
  const needKey = (item: {
    courseId: string;
    sessionType: string;
    specialization: string;
    level: string;
    section: string | null;
  }) =>
    [
      item.courseId,
      item.sessionType,
      item.specialization,
      item.level,
      item.section ?? '',
    ];
  const keyOfNeed = (item: Parameters<typeof needKey>[0]) => JSON.stringify(needKey(item));
  const availableNeedKeys = new Set(campaignNeeds.map(keyOfNeed));
  const submittedNeedKeys = new Set<string>();
  for (const item of preferenceItems) {
    const selectedNeed = {
      courseId: requiredText(item.courseId, 'Course'),
      sessionType: validateSessionType(item.sessionType),
      specialization: requiredText(item.specialization, 'Specialization'),
      level: requiredText(item.level, 'Level'),
      section:
        typeof item.section === 'string' && item.section.trim()
          ? item.section.trim()
          : null,
    };
    const key = keyOfNeed(selectedNeed);
    if (!availableNeedKeys.has(key)) {
      throw new HttpError(
        400,
        'INVALID_PREFERENCE',
        'Every preference must match a need published in this campaign',
      );
    }
    submittedNeedKeys.add(key);
  }
  if (submittedNeedKeys.size < 3) {
    throw new HttpError(
      400,
      'MINIMUM_PREFERENCES',
      'Select at least three different teaching needs',
    );
  }

  const values = preferenceItems.map((item) => {
    const preferredSlots = Array.isArray(item.preferredSlots)
      ? item.preferredSlots.filter(
          (slot): slot is string => typeof slot === 'string',
        )
      : [];

    const unavailableSlots = Array.isArray(item.unavailableSlots)
      ? item.unavailableSlots.filter(
          (slot): slot is string => typeof slot === 'string',
        )
      : [];

    return {
      campaignId,
      teacherId: actor.id,
      courseId: requiredText(item.courseId, 'Course'),
      sessionType: validateSessionType(item.sessionType),
      specialization: requiredText(item.specialization, 'Specialization'),
      level: requiredText(item.level, 'Level'),
      section: typeof item.section === 'string' ? item.section.trim() || null : null,
      rank: Number(item.rank),
      preferredSlots,
      unavailableSlots,
      remarks:
        typeof item.remarks === 'string' && item.remarks.trim()
          ? item.remarks.trim()
          : null,
    };
  });

  await db.transaction(async (tx) => {
    await tx
      .delete(teacherPreference)
      .where(
        and(
          eq(teacherPreference.campaignId, campaignId),
          eq(teacherPreference.teacherId, actor.id),
        ),
      );

    await tx.insert(teacherPreference).values(values);
  });

  const chefs = await listChefsForDepartment(actor.departmentId);

  await createNotificationsForUsers(chefs, {
    type: 'WORKLOAD_PREFERENCES_SUBMITTED',
    title: 'Vœux enseignants reçus',
    message: `${actor.id} a soumis ses préférences pour la campagne "${campaign.title}".`,
    relatedEntityId: campaignId,
  });

  await recordAudit({
    actorId: actor.id,
    action: 'WORKLOAD_PREFERENCES_SUBMITTED',
    details: {
      campaignId,
      preferenceCount: values.length,
    },
  });

  return values;
}

export async function listAllocations(actor: Actor, campaignId: string) {
  const departmentId = requireChef(actor);
  await getCampaignForDepartment(campaignId, departmentId);

  return db
    .select({
      id: workloadAllocation.id,
      campaignId: workloadAllocation.campaignId,
      needId: workloadAllocation.needId,
      courseId: teachingNeed.courseId,
      courseCode: course.code,
      courseName: course.name,
      sessionType: teachingNeed.sessionType,
      specialization: teachingNeed.specialization,
      level: teachingNeed.level,
      section: teachingNeed.section,
      quantityNeeded: teachingNeed.quantity,
      assignedCount: workloadAllocation.assignedCount,
      teacherId: workloadAllocation.teacherId,
      teacherName: user.name,
      isSubstitute: workloadAllocation.isSubstitute,
      status: workloadAllocation.status,
      assignedById: workloadAllocation.assignedById,
    })
    .from(workloadAllocation)
    .innerJoin(teachingNeed, eq(teachingNeed.id, workloadAllocation.needId))
    .innerJoin(course, eq(course.id, teachingNeed.courseId))
    .innerJoin(user, eq(user.id, workloadAllocation.teacherId))
    .where(eq(workloadAllocation.campaignId, campaignId))
    .orderBy(asc(course.code), asc(user.name));
}

export async function createAllocation(
  actor: Actor,
  campaignId: string,
  input: {
    needId: unknown;
    teacherId: unknown;
    assignedCount?: unknown;
    isSubstitute?: unknown;
  },
) {
  const departmentId = requireChef(actor);
  const campaign = await getCampaignForDepartment(campaignId, departmentId);

  if (campaign.status !== 'CLOSED') {
    throw new HttpError(
      409,
      'CAMPAIGN_NOT_CLOSED',
      'Close the preference campaign before assigning workload',
    );
  }

  const needId = requiredText(input.needId, 'Teaching need');
  const teacherId = requiredText(input.teacherId, 'Teacher');
  const assignedCount =
    input.assignedCount === undefined
      ? 1
      : requiredPositiveInteger(input.assignedCount, 'Assigned count');

  const isSubstitute = input.isSubstitute === true;

  const [need] = await db
    .select()
    .from(teachingNeed)
    .where(
      and(
        eq(teachingNeed.id, needId),
        eq(teachingNeed.campaignId, campaignId),
        eq(teachingNeed.departmentId, departmentId),
      ),
    )
    .limit(1);

  if (!need) {
    throw new HttpError(404, 'NEED_NOT_FOUND', 'Teaching need not found');
  }

  const [teacher] = await db
    .select()
    .from(user)
    .where(
      and(
        eq(user.id, teacherId),
        eq(user.role, 'TEACHER'),
        eq(user.status, 'ACTIVE'),
      ),
    )
    .limit(1);

  if (!teacher) {
    throw new HttpError(404, 'TEACHER_NOT_FOUND', 'Teacher not found');
  }

  if (!isSubstitute && teacher.departmentId !== departmentId) {
    throw new HttpError(
      403,
      'TEACHER_OUTSIDE_DEPARTMENT',
      'Permanent teacher must belong to your department',
    );
  }

  const [existing] = await db
    .select()
    .from(workloadAllocation)
    .where(
      and(
        eq(workloadAllocation.needId, needId),
        eq(workloadAllocation.teacherId, teacherId),
      ),
    )
    .limit(1);

  if (existing) {
    throw new HttpError(
      409,
      'ALLOCATION_EXISTS',
      'This teacher is already assigned to this need',
    );
  }

  const currentAllocations = await db
    .select()
    .from(workloadAllocation)
    .where(eq(workloadAllocation.needId, needId));

  const alreadyAssigned = currentAllocations.reduce(
    (total, allocation) => total + allocation.assignedCount,
    0,
  );

  if (alreadyAssigned + assignedCount > need.quantity) {
    throw new HttpError(
      409,
      'NEED_CAPACITY_EXCEEDED',
      'Assigned quantity cannot exceed the required quantity',
    );
  }

  const [allocation] = await db
    .insert(workloadAllocation)
    .values({
      campaignId,
      needId,
      teacherId,
      assignedCount,
      isSubstitute,
      assignedById: actor.id,
    })
    .returning();

  await recordAudit({
    actorId: actor.id,
    targetUserId: teacherId,
    action: 'WORKLOAD_TEACHER_ASSIGNED',
    details: {
      campaignId,
      needId,
      allocationId: allocation.id,
      assignedCount,
      isSubstitute,
    },
  });

  return allocation;
}

export async function getWorkloadSettings(actor: Actor) {
  const departmentId = requireChef(actor);

  const [settings] = await db
    .select()
    .from(departmentWorkloadSettings)
    .where(eq(departmentWorkloadSettings.departmentId, departmentId))
    .limit(1);

  const profiles = await db
    .select({
      id: teacherWorkloadProfile.id,
      teacherId: teacherWorkloadProfile.teacherId,
      teacherName: user.name,
      grade: teacherWorkloadProfile.grade,
      employmentType: teacherWorkloadProfile.employmentType,
      referenceHours: teacherWorkloadProfile.referenceHours,
    })
    .from(teacherWorkloadProfile)
    .innerJoin(user, eq(user.id, teacherWorkloadProfile.teacherId))
    .where(eq(teacherWorkloadProfile.departmentId, departmentId))
    .orderBy(asc(user.name));

  return {
    settings: settings ?? null,
    profiles,
  };
}

export async function saveWorkloadSettings(
  actor: Actor,
  input: {
    tdWeight: unknown;
    tpWeight: unknown;
    sessionDurationHours?: unknown;
  },
) {
  const departmentId = requireChef(actor);
  const tdWeight = Number(input.tdWeight);
  const tpWeight = Number(input.tpWeight);
  const sessionDurationHours =
    input.sessionDurationHours === undefined
      ? 1.5
      : Number(input.sessionDurationHours);

  if (
    !Number.isFinite(tdWeight) ||
    tdWeight < 0 ||
    !Number.isFinite(tpWeight) ||
    tpWeight < 0 ||
    !Number.isFinite(sessionDurationHours) ||
    sessionDurationHours <= 0
  ) {
    throw new HttpError(
      400,
      'INVALID_WORKLOAD_SETTINGS',
      'Weights must be non-negative and session duration must be positive',
    );
  }

  const [settings] = await db
    .insert(departmentWorkloadSettings)
    .values({
      departmentId,
      tdWeight,
      tpWeight,
      sessionDurationHours,
      updatedById: actor.id,
    })
    .onConflictDoUpdate({
      target: departmentWorkloadSettings.departmentId,
      set: {
        tdWeight,
        tpWeight,
        sessionDurationHours,
        updatedById: actor.id,
        updatedAt: new Date(),
      },
    })
    .returning();

  await recordAudit({
    actorId: actor.id,
    action: 'WORKLOAD_SETTINGS_UPDATED',
    details: {
      departmentId,
      tdWeight,
      tpWeight,
      sessionDurationHours,
    },
  });

  return settings;
}

export async function saveTeacherProfile(
  actor: Actor,
  input: {
    teacherId: unknown;
    grade: unknown;
    employmentType?: unknown;
    referenceHours?: unknown;
  },
) {
  const departmentId = requireChef(actor);
  const teacherId = requiredText(input.teacherId, 'Teacher');
  const grade = requiredText(input.grade, 'Teacher grade');
  const employmentType =
    input.employmentType === 'SUBSTITUTE' ? 'SUBSTITUTE' : 'PERMANENT';

  const referenceHours =
    input.referenceHours === undefined || input.referenceHours === null
      ? null
      : Number(input.referenceHours);

  if (
    referenceHours !== null &&
    (!Number.isFinite(referenceHours) || referenceHours < 0)
  ) {
    throw new HttpError(
      400,
      'INVALID_REFERENCE_HOURS',
      'Reference hours must be zero or greater',
    );
  }

  const [teacher] = await db
    .select()
    .from(user)
    .where(
      and(
        eq(user.id, teacherId),
        eq(user.role, 'TEACHER'),
        eq(user.status, 'ACTIVE'),
      ),
    )
    .limit(1);

  if (!teacher) {
    throw new HttpError(404, 'TEACHER_NOT_FOUND', 'Teacher not found');
  }

  if (
    employmentType === 'PERMANENT' &&
    teacher.departmentId !== departmentId
  ) {
    throw new HttpError(
      403,
      'TEACHER_OUTSIDE_DEPARTMENT',
      'Permanent teacher must belong to your department',
    );
  }

  const [profile] = await db
    .insert(teacherWorkloadProfile)
    .values({
      departmentId,
      teacherId,
      grade,
      employmentType,
      referenceHours,
    })
    .onConflictDoUpdate({
      target: [
        teacherWorkloadProfile.departmentId,
        teacherWorkloadProfile.teacherId,
      ],
      set: {
        grade,
        employmentType,
        referenceHours,
        updatedAt: new Date(),
      },
    })
    .returning();

  await recordAudit({
    actorId: actor.id,
    targetUserId: teacherId,
    action: 'TEACHER_WORKLOAD_PROFILE_UPDATED',
    details: { grade, employmentType, referenceHours },
  });

  return profile;
}

export async function validateAllocations(
  actor: Actor,
  campaignId: string,
) {
  const departmentId = requireChef(actor);
  const campaign = await getCampaignForDepartment(campaignId, departmentId);

  if (campaign.status !== 'CLOSED') {
    throw new HttpError(
      409,
      'CAMPAIGN_NOT_CLOSED',
      'Close the campaign before validating allocations',
    );
  }

  const needs = await db
    .select()
    .from(teachingNeed)
    .where(
      and(
        eq(teachingNeed.campaignId, campaignId),
        eq(teachingNeed.departmentId, departmentId),
      ),
    );

  const allocations = await db
    .select()
    .from(workloadAllocation)
    .where(eq(workloadAllocation.campaignId, campaignId));

  const uncovered = needs.filter((need) => {
    const assigned = allocations
      .filter((allocation) => allocation.needId === need.id)
      .reduce((total, allocation) => total + allocation.assignedCount, 0);

    return assigned < need.quantity;
  });

  if (uncovered.length > 0) {
    throw new HttpError(
      409,
      'UNCOVERED_NEEDS',
      `${uncovered.length} teaching need(s) remain partially or fully uncovered`,
    );
  }

  const now = new Date();

  await db.transaction(async (tx) => {
    await tx
      .update(workloadAllocation)
      .set({
        status: 'VALIDATED',
        validatedAt: now,
        updatedAt: now,
      })
      .where(eq(workloadAllocation.campaignId, campaignId));

    await tx
      .update(preferenceCampaign)
      .set({
        status: 'VALIDATED',
        validatedAt: now,
        updatedAt: now,
      })
      .where(eq(preferenceCampaign.id, campaignId));
  });

  const teacherIds = [...new Set(allocations.map((item) => item.teacherId))];

  await createNotificationsForUsers(teacherIds, {
    type: 'WORKLOAD_ALLOCATED',
    title: 'Répartition des charges validée',
    message: `La répartition des charges pour "${campaign.title}" a été validée.`,
    relatedEntityId: campaignId,
  });

  await recordAudit({
    actorId: actor.id,
    action: 'WORKLOAD_ALLOCATIONS_VALIDATED',
    details: {
      campaignId,
      allocationCount: allocations.length,
      teacherCount: teacherIds.length,
    },
  });

  return {
    campaignId,
    status: 'VALIDATED' as const,
    allocationCount: allocations.length,
    teacherCount: teacherIds.length,
  };
}

export async function listDepartmentTeachers(actor: Actor) {
  const departmentIds = actor.role === 'DOYEN'
    ? await listActorDepartmentIds(actor)
    : [requireChef(actor)];
  if (departmentIds.length === 0) return [];

  return db
    .select({
      id: user.id,
      name: user.name,
      email: user.email,
      departmentId: user.departmentId,
      grade: teacherWorkloadProfile.grade,
      employmentType: teacherWorkloadProfile.employmentType,
      referenceHours: teacherWorkloadProfile.referenceHours,
    })
    .from(user)
    .leftJoin(
      teacherWorkloadProfile,
      and(
        eq(teacherWorkloadProfile.teacherId, user.id),
        eq(teacherWorkloadProfile.departmentId, user.departmentId),
      ),
    )
    .where(
      and(
        inArray(user.departmentId, departmentIds),
        eq(user.role, 'TEACHER'),
        eq(user.status, 'ACTIVE'),
      ),
    )
    .orderBy(asc(user.name));
}

export async function getCampaignDashboard(
  actor: Actor,
  campaignId: string,
) {
  const departmentId = requireChef(actor);
  const campaign = await getCampaignForDepartment(campaignId, departmentId);

  const [needs, preferences, allocations, teachers] = await Promise.all([
    listNeeds(actor, campaignId),
    listPreferences(actor, campaignId),
    listAllocations(actor, campaignId),
    listDepartmentTeachers(actor),
  ]);

  const submittedTeacherIds = new Set(
    preferences.map((preference) => preference.teacherId),
  );

  const assignedTeacherIds = new Set(
    allocations.map((allocation) => allocation.teacherId),
  );

  const needCoverage = needs.map((need) => {
    const assigned = allocations
      .filter((allocation) => allocation.needId === need.id)
      .reduce((total, allocation) => total + allocation.assignedCount, 0);

    return {
      ...need,
      assigned,
      remaining: Math.max(0, need.quantity - assigned),
      covered: assigned >= need.quantity,
    };
  });

  return {
    campaign,
    summary: {
      totalNeeds: needs.length,
      coveredNeeds: needCoverage.filter((need) => need.covered).length,
      uncoveredNeeds: needCoverage.filter((need) => !need.covered).length,
      preferencesSubmitted: submittedTeacherIds.size,
      teachersWithoutPreferences: teachers.filter(
        (teacher) => !submittedTeacherIds.has(teacher.id),
      ).length,
      teachersAssigned: assignedTeacherIds.size,
    },
    needs: needCoverage,
    preferences,
    allocations,
    teachers,
  };
}

