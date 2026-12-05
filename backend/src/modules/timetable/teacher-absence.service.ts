import { and, eq } from 'drizzle-orm';
import { db } from '../../shared/db.js';
import { HttpError } from '../../shared/http-error.js';
import { recordAudit } from '../audit/audit.repository.js';
import type { Actor } from '../auth/auth.actor.js';
import { listActorDepartmentIds } from '../departments/faculty-access.service.js';
import { user } from '../auth/auth.schema.js';
import {
  createNotificationsForUsers,
  listActiveStudentsInGroup,
} from '../notifications/notifications.repository.js';
import {
  createTeacherAbsenceRecord,
  findSessionsAffectedByAbsence,
  listTeacherAbsenceRecords,
} from './timetable.repository.js';
import type { CreateTeacherAbsenceInput } from './teacher-absence.validation.js';

function requireChef(actor: Actor): string {
  if (actor.role !== 'CHEF_DE_DEPARTEMENT' || !actor.departmentId) {
    throw new HttpError(403, 'FORBIDDEN', 'Only a department head can manage teacher absences');
  }
  return actor.departmentId;
}

async function requireDepartmentTeacher(id: string, departmentId: string) {
  const [teacher] = await db
    .select({ id: user.id, name: user.name })
    .from(user)
    .where(
      and(
        eq(user.id, id),
        eq(user.role, 'TEACHER'),
        eq(user.status, 'ACTIVE'),
        eq(user.departmentId, departmentId),
      ),
    )
    .limit(1);
  if (!teacher) {
    throw new HttpError(404, 'TEACHER_NOT_FOUND', 'Active teacher not found in your department');
  }
  return teacher;
}

export async function listDepartmentTeacherAbsences(actor: Actor) {
  const departmentIds =
    actor.role === 'DOYEN' ? await listActorDepartmentIds(actor) : [requireChef(actor)];
  const recordsByDepartment = await Promise.all(
    departmentIds.map(async (departmentId) => ({
      departmentId,
      records: await listTeacherAbsenceRecords(departmentId),
    })),
  );
  return Promise.all(
    recordsByDepartment.flatMap(({ departmentId, records }) =>
      records.map(async (record) => ({
        ...record,
        impactedSessions: await findSessionsAffectedByAbsence({
          departmentId,
          teacherId: record.teacherId,
          startsAt: record.startsAt,
          endsAt: record.endsAt,
        }),
      })),
    ),
  );
}

export async function createDepartmentTeacherAbsence(
  actor: Actor,
  input: CreateTeacherAbsenceInput,
) {
  const departmentId = requireChef(actor);
  const teacher = await requireDepartmentTeacher(input.teacherId, departmentId);
  const substituteTeacherId = input.substituteTeacherId ?? null;
  if (substituteTeacherId) {
    if (substituteTeacherId === teacher.id) {
      throw new HttpError(400, 'INVALID_SUBSTITUTE', 'The absent teacher cannot substitute themself');
    }
    await requireDepartmentTeacher(substituteTeacherId, departmentId);
  }

  const startsAt = new Date(input.startsAt);
  const endsAt = new Date(input.endsAt);
  const impactedSessions = await findSessionsAffectedByAbsence({
    departmentId,
    teacherId: teacher.id,
    startsAt,
    endsAt,
  });
  const absence = await createTeacherAbsenceRecord({
    departmentId,
    teacherId: teacher.id,
    startsAt,
    endsAt,
    reason: input.reason,
    substituteTeacherId,
    recordedById: actor.id,
  });

  const recipientIds = new Set<string>([teacher.id]);
  if (substituteTeacherId) recipientIds.add(substituteTeacherId);
  for (const session of impactedSessions) {
    for (const studentId of await listActiveStudentsInGroup(session.groupId)) {
      recipientIds.add(studentId);
    }
  }
  await createNotificationsForUsers([...recipientIds], {
    type: 'TEACHER_ABSENCE_RECORDED',
    title: 'Absence enseignant enregistrée',
    message: `Une absence de ${teacher.name} a été enregistrée pour ${impactedSessions.length} séance(s).`,
    relatedEntityId: absence.id,
  });
  await recordAudit({
    actorId: actor.id,
    targetUserId: teacher.id,
    action: 'TEACHER_ABSENCE_RECORDED',
    details: {
      absenceId: absence.id,
      departmentId,
      startsAt: startsAt.toISOString(),
      endsAt: endsAt.toISOString(),
      substituteTeacherId,
      impactedSessionIds: impactedSessions.map(({ id }) => id),
    },
  });

  return { ...absence, teacherName: teacher.name, impactedSessions };
}
