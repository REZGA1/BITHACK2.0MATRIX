import { HttpError } from '../../shared/http-error.js';
import { recordAudit } from '../audit/audit.repository.js';
import type { Actor } from '../auth/auth.actor.js';
import { findDepartmentById, findGroupById } from '../departments/departments.repository.js';
import {
  createNotificationsForUsers,
  listChefsForDepartment,
} from '../notifications/notifications.repository.js';
import { findUserById } from '../users/users.repository.js';
import {
  addNeedRecord,
  closeCampaignRecord,
  createAssignmentRecord,
  createCampaignRecord,
  findAssignmentById,
  findCampaignById,
  findCourseForCampaign,
  findPreference,
  getDepartmentSettings,
  listAllActiveTeachers,
  listAllCampaigns,
  listAssignmentsForCampaign,
  listAssignmentsForTeacher,
  listCampaignsForDepartment,
  listDepartmentTeachers,
  listCampaignsForTeacher,
  listCampaignsAwaitingOpeningNotification,
  listDepartmentSettings,
  listEligibleTeachers,
  listNeeds,
  listOpenCampaignsDueForReminder,
  listPermanentTeachers,
  listPreferenceChoices,
  listPreferencesForCampaign,
  listReplacementSessionsForTeacher,
  listSubmittedTeacherIds,
  markOpeningNotified,
  markReminderSent,
  savePreference,
  updateAssignmentRecord,
  upsertDepartmentSettings,
  type AssignmentRow,
  type ChoiceInput,
} from './teaching.repository.js';
import type {
  AssignmentInput,
  CreateCampaignInput,
  EligibleTeachersQuery,
  PreferenceInput,
  UpdateAssignmentInput,
  UpdateSettingsInput,
} from './teaching.validation.js';

const SESSION_HOURS = 1.5;

type WorkloadCounts = { lecture: number; tutorial: number; practical: number };

function emptyCounts(): WorkloadCounts {
  return { lecture: 0, tutorial: 0, practical: 0 };
}

function countType(counts: WorkloadCounts, type: AssignmentRow['sessionType']) {
  if (type === 'LECTURE') {
    counts.lecture += 1;
  } else if (type === 'TUTORIAL') {
    counts.tutorial += 1;
  } else {
    counts.practical += 1;
  }
}

type WorkloadEntry = {
  departmentId: string;
  departmentName: string;
  tdWeight: number | null;
  tpWeight: number | null;
  counts: WorkloadCounts;
  hours: number | null;
  configured: boolean;
};

// RG-15: one CM counts 1.5 h, one TD/TP counts weight × 1.5 h. A missing
// department weight makes the entry not computable instead of guessing.
function addToEntry(entry: WorkloadEntry, sessionType: AssignmentRow['sessionType']): void {
  countType(entry.counts, sessionType);
  if (sessionType === 'LECTURE') {
    if (entry.hours !== null) {
      entry.hours += SESSION_HOURS;
    }
    return;
  }
  const weight = sessionType === 'TUTORIAL' ? entry.tdWeight : entry.tpWeight;
  if (weight === null) {
    entry.configured = false;
    entry.hours = null;
  } else if (entry.hours !== null) {
    entry.hours += weight * SESSION_HOURS;
  }
}

function referenceForGrade(
  grade: string | null,
  references: Record<string, number> | null | undefined,
): number | null {
  if (!grade || !references) {
    return null;
  }
  const key = Object.keys(references).find(
    (candidate) => candidate.toLowerCase() === grade.toLowerCase(),
  );
  if (!key) {
    return null;
  }
  const value = references[key];
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

export type Workload = Awaited<ReturnType<typeof getTeacherWorkload>>;

// RG-15: (CM + TD × tdWeight + TP × tpWeight) × 1.5 h, using N1 settings.
// When a weight is not configured, the total is reported as not computable
// rather than silently inventing a value. Shared by the Teacher screen and by
// the N1 charges workflow (V-04 / TB-03).
async function computeWorkloadForTeacher(teacherId: string) {
  const profile = await findUserById(teacherId);
  if (!profile) {
    throw new HttpError(404, 'USER_NOT_FOUND', 'Teacher profile not found');
  }

  const [assignmentRows, replacementSessions] = await Promise.all([
    listAssignmentsForTeacher(teacherId),
    listReplacementSessionsForTeacher(teacherId),
  ]);
  const assignments = assignmentRows.filter((assignment) => assignment.status === 'VALIDATED');

  const departmentIds = [
    ...new Set([
      ...assignments.map((assignment) => assignment.departmentId),
      ...replacementSessions.map((session) => session.departmentId),
    ]),
  ];
  if (profile.departmentId) {
    departmentIds.push(profile.departmentId);
  }
  const settingsRows = await listDepartmentSettings([...new Set(departmentIds)]);
  const settingsByDepartment = new Map(
    settingsRows.map((settings) => [settings.departmentId, settings]),
  );

  const byDepartment = new Map<string, WorkloadEntry>();

  const entryFor = (departmentId: string, departmentName: string): WorkloadEntry => {
    const settings = settingsByDepartment.get(departmentId);
    return (
      byDepartment.get(departmentId) ?? {
        departmentId,
        departmentName,
        tdWeight: settings?.tdWeight ?? null,
        tpWeight: settings?.tpWeight ?? null,
        counts: emptyCounts(),
        hours: 0,
        configured: true,
      }
    );
  };

  for (const assignment of assignments) {
    const entry = entryFor(assignment.departmentId, assignment.departmentName);
    addToEntry(entry, assignment.sessionType);
    byDepartment.set(assignment.departmentId, entry);
  }

  // AE-06: the designated replacement carries the session in their volume.
  for (const session of replacementSessions) {
    const entry = entryFor(session.departmentId, session.departmentName);
    addToEntry(entry, session.sessionType);
    byDepartment.set(session.departmentId, entry);
  }

  const departments = [...byDepartment.values()].map((entry) => ({
    ...entry,
    hours: entry.hours === null ? null : Number(entry.hours.toFixed(2)),
  }));

  const counts = departments.reduce<WorkloadCounts>((total, entry) => {
    total.lecture += entry.counts.lecture;
    total.tutorial += entry.counts.tutorial;
    total.practical += entry.counts.practical;
    return total;
  }, emptyCounts());

  const configured = departments.every((entry) => entry.configured);
  const totalHours = configured
    ? Number(departments.reduce((sum, entry) => sum + (entry.hours ?? 0), 0).toFixed(2))
    : null;

  const primaryDepartmentId = profile.departmentId;
  const primarySettings = primaryDepartmentId
    ? settingsByDepartment.get(primaryDepartmentId)
    : undefined;
  const referenceHours = referenceForGrade(
    profile.grade,
    primarySettings?.referenceWorkloadByGrade,
  );
  const difference =
    totalHours !== null && referenceHours !== null
      ? Number((totalHours - referenceHours).toFixed(2))
      : null;

  let status: 'UNDERLOAD' | 'OVERLOAD' | 'BALANCED' | 'UNKNOWN' = 'UNKNOWN';
  if (difference !== null) {
    status = difference > 0 ? 'OVERLOAD' : difference < 0 ? 'UNDERLOAD' : 'BALANCED';
  }

  return {
    teacherId,
    teacherStatus: profile.teacherStatus,
    grade: profile.grade,
    counts,
    departments,
    totalHours,
    referenceHours,
    difference,
    status,
    configured,
    formula: '(CM + TD × pondération TD + TP × pondération TP) × 1,5 h',
  };
}

export async function getTeacherWorkload(actor: Actor) {
  if (actor.role !== 'TEACHER') {
    throw new HttpError(403, 'FORBIDDEN', 'Only teachers can read their own workload');
  }
  return computeWorkloadForTeacher(actor.id);
}

// D-03/D-05: N1/N2/N3 editions compute the same RG-15 volume as the teacher.
export async function getWorkloadForTeacher(teacherId: string) {
  return computeWorkloadForTeacher(teacherId);
}

function campaignState(
  campaign: NonNullable<Awaited<ReturnType<typeof findCampaignById>>>,
  isPermanent: boolean,
) {
  const now = Date.now();
  const withinDates = campaign.opensAt.getTime() <= now && now <= campaign.closesAt.getTime();
  const open = campaign.status === 'OPEN' && withinDates;
  return {
    canSubmit: isPermanent && open,
    locked: campaign.status === 'CLOSED' || now > campaign.closesAt.getTime(),
    isPermanent,
  };
}

export async function getMyTeachingOverview(actor: Actor) {
  if (actor.role !== 'TEACHER') {
    throw new HttpError(403, 'FORBIDDEN', 'Only teachers have a teaching overview');
  }

  const profile = await findUserById(actor.id);
  if (!profile) {
    throw new HttpError(404, 'USER_NOT_FOUND', 'Teacher profile not found');
  }

  const campaigns = await listCampaignsForTeacher(actor.id, actor.departmentId);
  const assignments = await listAssignmentsForTeacher(actor.id);
  const workload = await getTeacherWorkload(actor);

  const campaignRows = await Promise.all(
    campaigns.map(async (campaign) => {
      const preference = await findPreference(campaign.id, actor.id);
      const state = campaignState(campaign, profile.teacherStatus === 'PERMANENT');
      return {
        ...campaign,
        ...state,
        hasSubmitted: Boolean(preference),
        submittedAt: preference?.submittedAt ?? null,
      };
    }),
  );

  return {
    campaigns: campaignRows,
    assignments,
    workload,
    profile: {
      teacherStatus: profile.teacherStatus,
      grade: profile.grade,
      departmentName: profile.departmentName,
      faculty: profile.faculty,
    },
  };
}

export async function getCampaignDetail(actor: Actor, campaignId: string) {
  if (actor.role !== 'TEACHER') {
    throw new HttpError(403, 'FORBIDDEN', 'Only teachers can read a preference campaign');
  }
  const profile = await findUserById(actor.id);
  const campaign = await findCampaignById(campaignId);
  if (!profile || !campaign) {
    throw new HttpError(404, 'CAMPAIGN_NOT_FOUND', 'Preference campaign not found');
  }

  const assignments = await listAssignmentsForTeacher(actor.id);
  const belongsToCampaignDepartment =
    campaign.departmentId === actor.departmentId ||
    assignments.some(
      (assignment) =>
        assignment.campaignId === campaignId || assignment.departmentId === campaign.departmentId,
    );
  if (!belongsToCampaignDepartment) {
    throw new HttpError(403, 'FORBIDDEN', 'This campaign is not in your department');
  }

  const [needs, preference] = await Promise.all([
    listNeeds(campaignId),
    findPreference(campaignId, actor.id),
  ]);
  const choices = preference ? await listPreferenceChoices(preference.id) : [];

  return {
    ...campaign,
    ...campaignState(campaign, profile.teacherStatus === 'PERMANENT'),
    needs,
    preference: preference
      ? {
          id: preference.id,
          submittedAt: preference.submittedAt,
          updatedAt: preference.updatedAt,
          choices,
        }
      : null,
  };
}

export async function submitPreference(actor: Actor, campaignId: string, input: PreferenceInput) {
  if (actor.role !== 'TEACHER') {
    throw new HttpError(403, 'FORBIDDEN', 'Only teachers can submit a preference form');
  }
  const profile = await findUserById(actor.id);
  if (!profile) {
    throw new HttpError(404, 'USER_NOT_FOUND', 'Teacher profile not found');
  }
  if (profile.teacherStatus !== 'PERMANENT') {
    throw new HttpError(
      403,
      'VACATAIRE_NO_PREFERENCES',
      'A vacataire teacher does not fill a preference form (RG-22)',
    );
  }

  const campaign = await findCampaignById(campaignId);
  if (!campaign) {
    throw new HttpError(404, 'CAMPAIGN_NOT_FOUND', 'Preference campaign not found');
  }
  if (campaign.departmentId !== actor.departmentId) {
    throw new HttpError(403, 'FORBIDDEN', 'This campaign is not in your department');
  }

  const now = new Date();
  if (
    campaign.status !== 'OPEN' ||
    now.getTime() < campaign.opensAt.getTime() ||
    now.getTime() > campaign.closesAt.getTime()
  ) {
    throw new HttpError(409, 'CAMPAIGN_CLOSED', 'The preference campaign is closed');
  }

  if (input.choices.length < 3) {
    throw new HttpError(
      400,
      'MINIMUM_THREE_CHOICES',
      'At least three ranked choices are required (RG-17)',
    );
  }

  const ranks = new Set<number>();
  const choices: ChoiceInput[] = [];
  for (const choice of input.choices) {
    if (ranks.has(choice.rank)) {
      throw new HttpError(400, 'DUPLICATE_RANK', 'Each choice must have a distinct rank');
    }
    ranks.add(choice.rank);

    const course = await findCourseForCampaign(choice.courseId);
    if (!course) {
      throw new HttpError(400, 'INVALID_COURSE', 'One of the selected modules does not exist');
    }
    if (course.departmentId !== campaign.departmentId) {
      throw new HttpError(
        400,
        'COURSE_DEPARTMENT_MISMATCH',
        'A preference module must belong to the campaign department',
      );
    }

    choices.push({
      rank: choice.rank,
      courseId: choice.courseId,
      specialization: choice.specialization,
      level: choice.level,
      sessionType: choice.sessionType,
      preferredSlots: choice.preferredSlots,
      unavailableSlots: choice.unavailableSlots,
      remarks: choice.remarks ?? null,
    });
  }

  choices.sort((a, b) => a.rank - b.rank);
  const preferenceId = await savePreference({
    campaignId,
    teacherId: actor.id,
    choices,
  });

  const chefIds = await listChefsForDepartment(campaign.departmentId);
  await createNotificationsForUsers(chefIds, {
    type: 'PREFERENCE_SUBMITTED',
    title: 'Fiche de vœux soumise',
    message: `${profile.firstName} ${profile.lastName} a soumis sa fiche de vœux (${campaign.semester}).`,
    relatedEntityId: campaignId,
  });

  await recordAudit({
    actorId: actor.id,
    targetUserId: actor.id,
    action: 'TEACHING_PREFERENCE_SUBMITTED',
    details: {
      campaignId,
      preferenceId,
      choices: choices.map((choice) => ({
        rank: choice.rank,
        courseId: choice.courseId,
        sessionType: choice.sessionType,
      })),
      submittedAt: now.toISOString(),
    },
  });

  return getCampaignDetail(actor, campaignId);
}

export async function getMyAssignments(actor: Actor) {
  if (actor.role !== 'TEACHER') {
    throw new HttpError(403, 'FORBIDDEN', 'Only teachers can read their assignments');
  }
  const [assignments, workload] = await Promise.all([
    listAssignmentsForTeacher(actor.id),
    getTeacherWorkload(actor),
  ]);
  return { assignments, workload };
}

// V-07: the session form asks which teachers may be placed on a subject/type/
// group. Only validated assignments are returned, with their wish rank.
export async function getEligibleTeachers(actor: Actor, query: EligibleTeachersQuery) {
  if (actor.role !== 'CHEF_DE_DEPARTEMENT' && actor.role !== 'DOYEN') {
    throw new HttpError(
      403,
      'FORBIDDEN',
      'Only the Chef de département or the Doyen can list eligible teachers',
    );
  }

  const course = await findCourseForCampaign(query.courseId);
  if (!course) {
    throw new HttpError(404, 'COURSE_NOT_FOUND', 'The selected module does not exist');
  }
  if (
    actor.role === 'CHEF_DE_DEPARTEMENT' &&
    (!actor.departmentId || course.departmentId !== actor.departmentId)
  ) {
    throw new HttpError(403, 'FORBIDDEN', 'This module is not in your department');
  }

  const group = await findGroupById(query.groupId);
  if (!group || group.departmentId !== course.departmentId) {
    throw new HttpError(
      400,
      'INVALID_GROUP',
      'The selected group does not belong to the module department',
    );
  }

  return { teachers: await listEligibleTeachers(query) };
}

// ---------------------------------------------------------------------------
// Shared N1 backend support. No N1 UI is added in this phase.
// ---------------------------------------------------------------------------

function requireOwnDepartment(actor: Actor): string {
  if (actor.role !== 'CHEF_DE_DEPARTEMENT' || !actor.departmentId) {
    throw new HttpError(403, 'FORBIDDEN', 'Only the Chef de département can manage this');
  }
  return actor.departmentId;
}

// V-01: permanent teachers are notified when the campaign actually opens, not
// when a future-dated campaign row is created.
async function notifyCampaignOpened(
  campaignId: string,
  departmentId: string,
  semester: 'S1' | 'S2',
  closesAt: Date,
): Promise<void> {
  const teachers = await listPermanentTeachers(departmentId);
  if (teachers.length > 0) {
    await createNotificationsForUsers(
      teachers.map((teacher) => teacher.id),
      {
        type: 'PREFERENCE_CAMPAIGN_OPENED',
        title: 'Campagne de vœux ouverte',
        message: `La campagne de vœux ${semester} est ouverte jusqu’au ${closesAt.toLocaleDateString('fr-FR')}.`,
        relatedEntityId: campaignId,
      },
    );
  }
  await markOpeningNotified(campaignId);
}

export async function notifyOpenedCampaigns(now = new Date()): Promise<number> {
  const campaigns = await listCampaignsAwaitingOpeningNotification(now);
  for (const campaign of campaigns) {
    await notifyCampaignOpened(
      campaign.id,
      campaign.departmentId,
      campaign.semester,
      campaign.closesAt,
    );
  }
  return campaigns.length;
}

export async function createCampaign(actor: Actor, input: CreateCampaignInput) {
  const departmentId = requireOwnDepartment(actor);
  const department = await findDepartmentById(departmentId);
  if (!department) {
    throw new HttpError(404, 'DEPARTMENT_NOT_FOUND', 'Department not found');
  }

  const opensAt = new Date(input.opensAt);
  const closesAt = new Date(input.closesAt);
  if (!(opensAt < closesAt)) {
    throw new HttpError(400, 'INVALID_DATES', 'The opening date must precede the closing date');
  }

  const campaignId = await createCampaignRecord({
    departmentId,
    semester: input.semester,
    label: input.label ?? null,
    opensAt,
    closesAt,
    createdById: actor.id,
  });

  for (const need of input.needs ?? []) {
    const course = await findCourseForCampaign(need.courseId);
    if (!course || course.departmentId !== departmentId) {
      throw new HttpError(
        400,
        'INVALID_COURSE',
        'A campaign need must reference a module of the department',
      );
    }
    await addNeedRecord({
      campaignId,
      courseId: need.courseId,
      groupId: need.groupId ?? null,
      sessionType: need.sessionType,
      expectedCount: need.expectedCount ?? 1,
    });
  }

  const now = new Date();
  if (opensAt.getTime() <= now.getTime() && closesAt.getTime() > now.getTime()) {
    await notifyCampaignOpened(campaignId, departmentId, input.semester, closesAt);
  }
  await recordAudit({
    actorId: actor.id,
    action: 'TEACHING_CAMPAIGN_OPENED',
    details: { campaignId, departmentId, semester: input.semester, opensAt, closesAt },
  });

  return campaignId;
}

export async function listDepartmentCampaigns(actor: Actor) {
  const departmentId = requireOwnDepartment(actor);
  return listCampaignsForDepartment(departmentId);
}

export async function closeCampaign(actor: Actor, campaignId: string) {
  const departmentId = requireOwnDepartment(actor);
  const campaign = await findCampaignById(campaignId);
  if (!campaign) {
    throw new HttpError(404, 'CAMPAIGN_NOT_FOUND', 'Preference campaign not found');
  }
  if (campaign.departmentId !== departmentId) {
    throw new HttpError(403, 'FORBIDDEN', 'You can only manage your own department');
  }
  if (campaign.status === 'CLOSED') {
    return campaign;
  }

  await closeCampaignRecord(campaignId);
  await recordAudit({
    actorId: actor.id,
    action: 'TEACHING_CAMPAIGN_CLOSED',
    details: { campaignId, departmentId, closedAt: new Date().toISOString() },
  });
  return findCampaignById(campaignId);
}

async function notifyAssignment(teacherId: string, assignment: AssignmentRow, updated: boolean) {
  await createNotificationsForUsers([teacherId], {
    type: updated ? 'WORKLOAD_UPDATED' : 'WORKLOAD_ASSIGNED',
    title: updated ? 'Charge d’enseignement modifiée' : 'Charge d’enseignement affectée',
    message: `${assignment.courseCode} — ${assignment.courseName} (${assignment.sessionType}, ${assignment.groupName}) : ${updated ? 'votre charge a été modifiée' : 'une charge vous a été affectée'}.`,
    relatedEntityId: assignment.id,
  });
}

export async function validateAssignment(actor: Actor, input: AssignmentInput) {
  const departmentId = requireOwnDepartment(actor);
  const [teacher, course] = await Promise.all([
    findUserById(input.teacherId),
    findCourseForCampaign(input.courseId),
  ]);
  if (!teacher || teacher.role !== 'TEACHER' || teacher.status !== 'ACTIVE') {
    throw new HttpError(400, 'INVALID_TEACHER', 'The selected teacher is not active');
  }
  if (!course || course.departmentId !== departmentId) {
    throw new HttpError(403, 'FORBIDDEN', 'The module is not in your department');
  }

  const assignmentId = await createAssignmentRecord({
    campaignId: input.campaignId ?? null,
    teacherId: input.teacherId,
    courseId: input.courseId,
    groupId: input.groupId,
    departmentId,
    sessionType: input.sessionType,
    origin: input.origin ?? (teacher.teacherStatus === 'VACATAIRE' ? 'DIRECT' : 'PREFERENCE'),
    status: 'VALIDATED',
    createdById: actor.id,
  });

  const assignment = await findAssignmentById(assignmentId);
  if (assignment) {
    await notifyAssignment(input.teacherId, assignment, false);
  }
  await recordAudit({
    actorId: actor.id,
    targetUserId: input.teacherId,
    action: 'TEACHING_ASSIGNMENT_VALIDATED',
    details: { assignmentId, after: assignment, departmentId },
  });

  return assignment;
}

export async function updateAssignment(
  actor: Actor,
  assignmentId: string,
  input: UpdateAssignmentInput,
) {
  const departmentId = requireOwnDepartment(actor);
  const existing = await findAssignmentById(assignmentId);
  if (!existing) {
    throw new HttpError(404, 'ASSIGNMENT_NOT_FOUND', 'Assignment not found');
  }
  if (existing.departmentId !== departmentId) {
    throw new HttpError(403, 'FORBIDDEN', 'You can only manage your own department');
  }

  await updateAssignmentRecord(assignmentId, {
    ...(input.status !== undefined ? { status: input.status } : {}),
    ...(input.origin !== undefined ? { origin: input.origin } : {}),
    ...(input.sessionType !== undefined ? { sessionType: input.sessionType } : {}),
  });

  const updated = await findAssignmentById(assignmentId);
  if (updated) {
    await notifyAssignment(updated.teacherId, updated, true);
  }
  await recordAudit({
    actorId: actor.id,
    targetUserId: existing.teacherId,
    action: 'TEACHING_ASSIGNMENT_UPDATED',
    details: { assignmentId, before: existing, after: updated },
  });

  return updated;
}

export async function updateDepartmentSettings(actor: Actor, input: UpdateSettingsInput) {
  const departmentId = requireOwnDepartment(actor);
  const before = await getDepartmentSettings(departmentId);
  await upsertDepartmentSettings({
    departmentId,
    updatedById: actor.id,
    tdWeight: input.tdWeight,
    tpWeight: input.tpWeight,
    referenceWorkloadByGrade: input.referenceWorkloadByGrade,
    teacherAbsenceGraceMinutes: input.teacherAbsenceGraceMinutes,
    preferenceReminderDays: input.preferenceReminderDays,
    ramadanSlots: input.ramadanSlots,
    updatedAt: new Date(),
  });
  const after = await getDepartmentSettings(departmentId);
  await recordAudit({
    actorId: actor.id,
    action: 'DEPARTMENT_SETTINGS_UPDATED',
    details: { departmentId, before, after },
  });
  return after;
}

// ---------------------------------------------------------------------------
// N1 charges workflow (V-01 → V-06, TB-03).
// ---------------------------------------------------------------------------

const DEFAULT_SETTINGS = {
  tdWeight: null as number | null,
  tpWeight: null as number | null,
  referenceWorkloadByGrade: {} as Record<string, number>,
  teacherAbsenceGraceMinutes: 15,
  preferenceReminderDays: 2,
  ramadanSlots: [] as { start: string; end: string }[],
};

export async function getDepartmentSettingsForActor(actor: Actor) {
  const departmentId = requireOwnDepartment(actor);
  const row = await getDepartmentSettings(departmentId);
  return {
    departmentId,
    tdWeight: row?.tdWeight ?? DEFAULT_SETTINGS.tdWeight,
    tpWeight: row?.tpWeight ?? DEFAULT_SETTINGS.tpWeight,
    referenceWorkloadByGrade:
      row?.referenceWorkloadByGrade ?? DEFAULT_SETTINGS.referenceWorkloadByGrade,
    teacherAbsenceGraceMinutes:
      row?.teacherAbsenceGraceMinutes ?? DEFAULT_SETTINGS.teacherAbsenceGraceMinutes,
    preferenceReminderDays: row?.preferenceReminderDays ?? DEFAULT_SETTINGS.preferenceReminderDays,
    ramadanSlots: row?.ramadanSlots ?? DEFAULT_SETTINGS.ramadanSlots,
    updatedAt: row?.updatedAt ?? null,
  };
}

function assignmentCoversNeed(
  assignment: Pick<AssignmentRow, 'courseId' | 'groupId' | 'sessionType'>,
  need: { courseId: string; groupId: string | null; sessionType: string },
): boolean {
  if (assignment.courseId !== need.courseId || assignment.sessionType !== need.sessionType) {
    return false;
  }
  return need.groupId === null || assignment.groupId === need.groupId;
}

export async function getCampaignAdmin(actor: Actor, campaignId: string) {
  const departmentId = requireOwnDepartment(actor);
  const campaign = await findCampaignById(campaignId);
  if (!campaign) {
    throw new HttpError(404, 'CAMPAIGN_NOT_FOUND', 'Preference campaign not found');
  }
  if (campaign.departmentId !== departmentId) {
    throw new HttpError(403, 'FORBIDDEN', 'You can only manage your own department');
  }

  const [needs, assignments, preferences, permanentTeachers, submittedIds, settings] =
    await Promise.all([
      listNeeds(campaignId),
      listAssignmentsForCampaign(campaignId),
      listPreferencesForCampaign(campaignId),
      listPermanentTeachers(departmentId),
      listSubmittedTeacherIds(campaignId),
      getDepartmentSettingsForActor(actor),
    ]);

  const preferenceDetails = await Promise.all(
    preferences.map(async (preference) => ({
      ...preference,
      choices: await listPreferenceChoices(preference.id),
    })),
  );

  const teacherIds = [
    ...new Set([
      ...permanentTeachers.map((teacher) => teacher.id),
      ...preferenceDetails.map((preference) => preference.teacherId),
      ...assignments.map((assignment) => assignment.teacherId),
    ]),
  ];
  const teachers = await Promise.all(
    teacherIds.map(async (teacherId) => {
      const profile = await findUserById(teacherId);
      const workload = await computeWorkloadForTeacher(teacherId);
      return {
        id: teacherId,
        name: profile?.name ?? teacherId,
        grade: profile?.grade ?? null,
        teacherStatus: profile?.teacherStatus ?? null,
        email: profile?.email ?? null,
        permanent: permanentTeachers.some((teacher) => teacher.id === teacherId),
        hasSubmitted: submittedIds.includes(teacherId),
        workload,
      };
    }),
  );

  const needsWithCoverage = needs.map((need) => {
    const matched = assignments.filter((assignment) => assignmentCoversNeed(assignment, need));
    const validated = matched.filter((assignment) => assignment.status === 'VALIDATED');
    return {
      ...need,
      coveredCount: matched.length,
      validatedCount: validated.length,
      covered: matched.length >= need.expectedCount,
      assignmentIds: matched.map((assignment) => assignment.id),
    };
  });

  const expectedTotal = needs.reduce((sum, need) => sum + need.expectedCount, 0);
  const coveredTotal = needsWithCoverage.reduce(
    (sum, need) => sum + Math.min(need.expectedCount, need.coveredCount),
    0,
  );
  const submittedCount = permanentTeachers.filter((teacher) =>
    submittedIds.includes(teacher.id),
  ).length;

  return {
    campaign,
    settings,
    needs: needsWithCoverage,
    assignments,
    preferences: preferenceDetails,
    teachers,
    stats: {
      permanentTeachers: permanentTeachers.length,
      submitted: submittedCount,
      missing: permanentTeachers.length - submittedCount,
      submissionRate:
        permanentTeachers.length === 0
          ? 0
          : Math.round((submittedCount / permanentTeachers.length) * 100),
      expectedTotal,
      coveredTotal,
      uncoveredNeeds: needsWithCoverage.filter((need) => !need.covered).length,
      proposed: assignments.filter((assignment) => assignment.status === 'PROPOSED').length,
      validated: assignments.filter((assignment) => assignment.status === 'VALIDATED').length,
      underloaded: teachers.filter((teacher) => teacher.workload.status === 'UNDERLOAD').length,
      overloaded: teachers.filter((teacher) => teacher.workload.status === 'OVERLOAD').length,
    },
  };
}

// V-04: automatic proposal. It fills only uncovered needs, preferring the
// lowest wish rank and then the least loaded candidate. Nothing is validated
// automatically: the Chef reviews and validates (V-06).
export async function buildAssignmentProposal(actor: Actor, campaignId: string) {
  const departmentId = requireOwnDepartment(actor);
  const campaign = await findCampaignById(campaignId);
  if (!campaign) {
    throw new HttpError(404, 'CAMPAIGN_NOT_FOUND', 'Preference campaign not found');
  }
  if (campaign.departmentId !== departmentId) {
    throw new HttpError(403, 'FORBIDDEN', 'You can only manage your own department');
  }

  const [needs, existing, preferences] = await Promise.all([
    listNeeds(campaignId),
    listAssignmentsForCampaign(campaignId),
    listPreferencesForCampaign(campaignId),
  ]);
  const preferenceChoices = await Promise.all(
    preferences.map(async (preference) => ({
      teacherId: preference.teacherId,
      choices: await listPreferenceChoices(preference.id),
    })),
  );

  const loadByTeacher = new Map<string, number>();
  for (const assignment of existing) {
    loadByTeacher.set(assignment.teacherId, (loadByTeacher.get(assignment.teacherId) ?? 0) + 1);
  }

  const created: string[] = [];
  const uncovered: {
    courseCode: string;
    courseName: string;
    groupName: string | null;
    sessionType: string;
  }[] = [];

  for (const need of needs) {
    const matched = existing.filter((assignment) => assignmentCoversNeed(assignment, need));
    let remaining = need.expectedCount - matched.length;
    if (remaining <= 0) {
      continue;
    }

    // An assignment always targets one group. A section-level need without a
    // group cannot be proposed automatically.
    if (!need.groupId) {
      uncovered.push({
        courseCode: need.courseCode,
        courseName: need.courseName,
        groupName: null,
        sessionType: need.sessionType,
      });
      continue;
    }

    const assignedTeachers = new Set(matched.map((assignment) => assignment.teacherId));
    const candidates = preferenceChoices
      .flatMap((preference) =>
        preference.choices
          .filter(
            (choice) =>
              choice.courseId === need.courseId && choice.sessionType === need.sessionType,
          )
          .map((choice) => ({ teacherId: preference.teacherId, rank: choice.rank })),
      )
      .filter((candidate) => !assignedTeachers.has(candidate.teacherId))
      .sort(
        (a, b) =>
          a.rank - b.rank ||
          (loadByTeacher.get(a.teacherId) ?? 0) - (loadByTeacher.get(b.teacherId) ?? 0),
      );

    for (const candidate of candidates) {
      if (remaining <= 0) {
        break;
      }
      if (assignedTeachers.has(candidate.teacherId)) {
        continue;
      }
      const assignmentId = await createAssignmentRecord({
        campaignId,
        teacherId: candidate.teacherId,
        courseId: need.courseId,
        groupId: need.groupId,
        departmentId,
        sessionType: need.sessionType,
        origin: 'PREFERENCE',
        status: 'PROPOSED',
        createdById: actor.id,
      });
      created.push(assignmentId);
      assignedTeachers.add(candidate.teacherId);
      loadByTeacher.set(candidate.teacherId, (loadByTeacher.get(candidate.teacherId) ?? 0) + 1);
      remaining -= 1;
    }

    if (remaining > 0) {
      uncovered.push({
        courseCode: need.courseCode,
        courseName: need.courseName,
        groupName: need.groupName,
        sessionType: need.sessionType,
      });
    }
  }

  await recordAudit({
    actorId: actor.id,
    action: 'TEACHING_ASSIGNMENT_PROPOSED',
    details: { campaignId, departmentId, created, uncovered },
  });

  return { createdCount: created.length, uncovered, assignmentIds: created };
}

// V-06: the Chef validates the reviewed proposal. Every proposed assignment is
// validated and the teacher is notified (RG-16 trace).
export async function validateCampaignAssignments(actor: Actor, campaignId: string) {
  const departmentId = requireOwnDepartment(actor);
  const campaign = await findCampaignById(campaignId);
  if (!campaign) {
    throw new HttpError(404, 'CAMPAIGN_NOT_FOUND', 'Preference campaign not found');
  }
  if (campaign.departmentId !== departmentId) {
    throw new HttpError(403, 'FORBIDDEN', 'You can only manage your own department');
  }

  const assignments = await listAssignmentsForCampaign(campaignId);
  const proposed = assignments.filter((assignment) => assignment.status === 'PROPOSED');
  for (const assignment of proposed) {
    await updateAssignmentRecord(assignment.id, { status: 'VALIDATED' });
    await notifyAssignment(assignment.teacherId, { ...assignment, status: 'VALIDATED' }, true);
  }

  await recordAudit({
    actorId: actor.id,
    action: 'TEACHING_ASSIGNMENT_BATCH_VALIDATED',
    details: { campaignId, departmentId, assignmentIds: proposed.map((entry) => entry.id) },
  });

  return { validated: proposed.length };
}

// TB-03: charges and wishes indicators for the N1/N2 dashboard.
export async function getChargesDashboard(departmentId?: string) {
  const campaigns = departmentId
    ? await listCampaignsForDepartment(departmentId)
    : await listAllCampaigns();

  const rows = [];
  for (const campaign of campaigns) {
    const [needs, assignments, permanentTeachers, submittedIds] = await Promise.all([
      listNeeds(campaign.id),
      listAssignmentsForCampaign(campaign.id),
      listPermanentTeachers(campaign.departmentId),
      listSubmittedTeacherIds(campaign.id),
    ]);
    const expectedTotal = needs.reduce((sum, need) => sum + need.expectedCount, 0);
    const coveredTotal = needs.reduce(
      (sum, need) =>
        sum +
        Math.min(
          need.expectedCount,
          assignments.filter((assignment) => assignmentCoversNeed(assignment, need)).length,
        ),
      0,
    );
    rows.push({
      id: campaign.id,
      departmentId: campaign.departmentId,
      departmentName: campaign.departmentName,
      semester: campaign.semester,
      label: campaign.label,
      status: campaign.status,
      opensAt: campaign.opensAt,
      closesAt: campaign.closesAt,
      permanentTeachers: permanentTeachers.length,
      submitted: permanentTeachers.filter((teacher) => submittedIds.includes(teacher.id)).length,
      submissionRate:
        permanentTeachers.length === 0
          ? 0
          : Math.round(
              (permanentTeachers.filter((teacher) => submittedIds.includes(teacher.id)).length /
                permanentTeachers.length) *
                100,
            ),
      expectedTotal,
      coveredTotal,
      uncovered: expectedTotal - coveredTotal,
    });
  }

  const teachers = departmentId
    ? await listDepartmentTeachers(departmentId)
    : await listAllActiveTeachers();
  const workloads = await Promise.all(
    teachers.map((teacher) => computeWorkloadForTeacher(teacher.id)),
  );

  return {
    campaigns: rows,
    teachers: workloads.length,
    underloaded: workloads.filter((workload) => workload.status === 'UNDERLOAD').length,
    overloaded: workloads.filter((workload) => workload.status === 'OVERLOAD').length,
  };
}

// RG-17: remind only permanent teachers who have not submitted, once.
export async function sendPreferenceReminders(now = new Date()): Promise<number> {
  const campaigns = await listOpenCampaignsDueForReminder(now);
  let sent = 0;
  for (const campaign of campaigns) {
    const [teachers, submitted] = await Promise.all([
      listPermanentTeachers(campaign.departmentId),
      listSubmittedTeacherIds(campaign.id),
    ]);
    const missing = teachers.filter((teacher) => !submitted.includes(teacher.id));
    if (missing.length > 0) {
      await createNotificationsForUsers(
        missing.map((teacher) => teacher.id),
        {
          type: 'PREFERENCE_REMINDER',
          title: 'Relance : fiche de vœux non soumise',
          message: `La campagne ${campaign.semester} se clôture le ${campaign.closesAt.toLocaleDateString('fr-FR')}. Merci de soumettre votre fiche.`,
          relatedEntityId: campaign.id,
        },
      );
      sent += missing.length;
    }
    await markReminderSent(campaign.id);
  }
  return sent;
}
