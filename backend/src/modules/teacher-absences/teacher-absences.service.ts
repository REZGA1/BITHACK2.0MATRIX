import path from 'node:path';
import { GetObjectCommand, PutObjectCommand } from '@aws-sdk/client-s3';
import { HttpError } from '../../shared/http-error.js';
import { s3, UPLOADS_BUCKET } from '../../shared/storage.js';
import { recordAudit } from '../audit/audit.repository.js';
import type { Actor } from '../auth/auth.actor.js';
import {
  createNotificationsForUsers,
  listChefsForDepartment,
} from '../notifications/notifications.repository.js';
import { findSessionById, updateSessionRecord } from '../timetable/timetable.repository.js';
import {
  createAbsenceRecord,
  findAbsenceById,
  findAbsenceBySession,
  listAbsenceAudit,
  listAbsencesForDepartment,
  listAbsencesForTeacher,
  listGroupStudentIds,
  listSessionsAwaitingPresence,
  updateAbsenceRecord,
} from './teacher-absences.repository.js';
import type {
  DecisionInput,
  DeclareAbsenceInput,
  RegularizeInput,
} from './teacher-absences.validation.js';

const MAX_ATTACHMENT_BYTES = 10 * 1024 * 1024;
const ALLOWED_TYPES = new Set(['application/pdf', 'image/jpeg', 'image/png', 'image/webp']);

function isSessionTeacher(
  actor: Actor,
  session: { teacherId: string; replacementTeacherId: string | null },
) {
  return actor.id === session.teacherId || actor.id === session.replacementTeacherId;
}

function formatSession(startsAt: Date): string {
  return startsAt.toLocaleString('fr-FR', {
    weekday: 'long',
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function timelineFor(row: NonNullable<Awaited<ReturnType<typeof findAbsenceById>>>) {
  const steps: {
    action: string;
    status: string;
    actor: string;
    at: Date;
    reason: string | null;
  }[] = [];

  if (row.origin === 'DECLARED' && row.declaredAt) {
    steps.push({
      action: 'Absence déclarée',
      status: 'DECLARED',
      actor: row.teacherName,
      at: row.declaredAt,
      reason: row.declaredReason,
    });
  }
  if (row.detectedAt) {
    steps.push({
      action: 'Absence présumée détectée automatiquement',
      status: 'PRESUMED',
      actor: 'Détection automatique',
      at: row.detectedAt,
      reason: null,
    });
  }
  if (row.regularizedAt) {
    steps.push({
      action: 'Régularisation soumise',
      status: 'REGULARIZATION_SUBMITTED',
      actor: row.teacherName,
      at: row.regularizedAt,
      reason: row.regularizationReason,
    });
  }
  if (row.decidedAt) {
    steps.push({
      action: row.status === 'LIFTED' ? 'Absence levée par N1' : 'Absence confirmée par N1',
      status: row.status,
      actor: row.decidedByName ?? 'Chef de département',
      at: row.decidedAt,
      reason: row.decisionReason,
    });
  }

  return steps.sort((a, b) => a.at.getTime() - b.at.getTime());
}

export async function declareAbsence(actor: Actor, input: DeclareAbsenceInput) {
  if (actor.role !== 'TEACHER') {
    throw new HttpError(403, 'FORBIDDEN', 'Only a teacher can declare an absence');
  }

  const now = new Date();
  const created: string[] = [];
  const sessionIds = [...new Set(input.sessionIds)];

  for (const sessionId of sessionIds) {
    const session = await findSessionById(sessionId);
    if (!session) {
      throw new HttpError(404, 'SESSION_NOT_FOUND', `Session ${sessionId} not found`);
    }
    if (!isSessionTeacher(actor, session)) {
      throw new HttpError(403, 'FORBIDDEN', 'You do not teach this session');
    }
    if (session.status === 'CANCELLED') {
      throw new HttpError(409, 'SESSION_CANCELLED', 'This session is already cancelled');
    }
    if (session.startsAt.getTime() <= now.getTime()) {
      throw new HttpError(
        400,
        'SESSION_STARTED',
        'An absence must be declared before the session starts',
      );
    }
    const existing = await findAbsenceBySession(sessionId);
    if (existing) {
      throw new HttpError(409, 'ABSENCE_EXISTS', 'An absence already exists for this session');
    }

    const absenceId = await createAbsenceRecord({
      sessionId,
      teacherId: actor.id,
      origin: 'DECLARED',
      status: 'DECLARED',
      declaredReason: input.reason,
      declaredAt: now,
    });
    if (!absenceId) {
      throw new HttpError(409, 'ABSENCE_EXISTS', 'An absence already exists for this session');
    }

    await updateSessionRecord(sessionId, {
      status: 'CANCELLED',
      qrToken: null,
      qrExpiresAt: null,
      attendanceClosedAt: now,
    });

    const [studentIds, chefIds] = await Promise.all([
      listGroupStudentIds(session.groupId),
      listChefsForDepartment(session.departmentId),
    ]);
    await createNotificationsForUsers(studentIds, {
      type: 'SESSION_CANCELLED',
      title: 'Séance annulée',
      message: `La séance ${session.courseName} du ${formatSession(session.startsAt)} est annulée (absence de l’enseignant).`,
      relatedEntityId: sessionId,
    });
    await createNotificationsForUsers(chefIds, {
      type: 'TEACHER_ABSENCE',
      title: 'Absence d’enseignant déclarée',
      message: `${session.courseName} du ${formatSession(session.startsAt)} : absence déclarée. Motif : ${input.reason}`,
      relatedEntityId: sessionId,
    });

    await recordAudit({
      actorId: actor.id,
      targetUserId: actor.id,
      action: 'TEACHER_ABSENCE_DECLARED',
      details: {
        absenceId,
        sessionId,
        reason: input.reason,
        before: { sessionStatus: session.status },
        after: { sessionStatus: 'CANCELLED', absenceStatus: 'DECLARED' },
      },
    });

    created.push(absenceId);
  }

  return { absenceIds: created, count: created.length };
}

export async function getMyAbsences(actor: Actor) {
  if (actor.role !== 'TEACHER') {
    throw new HttpError(403, 'FORBIDDEN', 'Only a teacher can read their own absences');
  }
  const rows = await listAbsencesForTeacher(actor.id);
  return Promise.all(
    rows.map(async (row) => ({
      ...row,
      timeline: timelineFor(row),
      audit: await listAbsenceAudit(row.id),
    })),
  );
}

export async function getAbsenceDetail(actor: Actor, absenceId: string) {
  const row = await findAbsenceById(absenceId);
  if (!row) {
    throw new HttpError(404, 'ABSENCE_NOT_FOUND', 'Teacher absence not found');
  }
  if (actor.role === 'TEACHER') {
    if (row.teacherId !== actor.id) {
      throw new HttpError(403, 'FORBIDDEN', 'This absence is not yours');
    }
  } else if (actor.role === 'CHEF_DE_DEPARTEMENT') {
    if (!actor.departmentId || row.departmentId !== actor.departmentId) {
      throw new HttpError(403, 'FORBIDDEN', 'This absence is not in your department');
    }
  } else {
    throw new HttpError(403, 'FORBIDDEN', 'You cannot read this absence');
  }
  return { ...row, timeline: timelineFor(row), audit: await listAbsenceAudit(row.id) };
}

export async function regularizeAbsence(actor: Actor, absenceId: string, input: RegularizeInput) {
  if (actor.role !== 'TEACHER') {
    throw new HttpError(403, 'FORBIDDEN', 'Only the concerned teacher can regularize');
  }
  const row = await findAbsenceById(absenceId);
  if (!row) {
    throw new HttpError(404, 'ABSENCE_NOT_FOUND', 'Teacher absence not found');
  }
  if (row.teacherId !== actor.id) {
    throw new HttpError(403, 'FORBIDDEN', 'This absence is not yours');
  }
  if (row.origin !== 'DETECTED' || !['PRESUMED', 'REGULARIZATION_SUBMITTED'].includes(row.status)) {
    throw new HttpError(
      409,
      'ABSENCE_NOT_REGULARIZABLE',
      'Only an automatically detected presumed absence can be regularized',
    );
  }

  const now = new Date();
  await updateAbsenceRecord(absenceId, {
    status: 'REGULARIZATION_SUBMITTED',
    regularizationReason: input.reason,
    regularizedAt: now,
  });

  const chefIds = await listChefsForDepartment(row.departmentId);
  await createNotificationsForUsers(chefIds, {
    type: 'TEACHER_ABSENCE',
    title: 'Régularisation d’absence à traiter',
    message: `${row.teacherName} a régularisé son absence du ${formatSession(row.sessionStartsAt)}. Motif : ${input.reason}`,
    relatedEntityId: absenceId,
  });

  await recordAudit({
    actorId: actor.id,
    targetUserId: actor.id,
    action: 'TEACHER_ABSENCE_REGULARIZED',
    details: {
      absenceId,
      sessionId: row.sessionId,
      reason: input.reason,
      before: { status: row.status },
      after: { status: 'REGULARIZATION_SUBMITTED' },
    },
  });

  return getAbsenceDetail(actor, absenceId);
}

export async function decideAbsence(actor: Actor, absenceId: string, input: DecisionInput) {
  if (actor.role !== 'CHEF_DE_DEPARTEMENT' || !actor.departmentId) {
    throw new HttpError(403, 'FORBIDDEN', 'Only the Chef de département can decide');
  }
  const row = await findAbsenceById(absenceId);
  if (!row) {
    throw new HttpError(404, 'ABSENCE_NOT_FOUND', 'Teacher absence not found');
  }
  if (row.departmentId !== actor.departmentId) {
    throw new HttpError(403, 'FORBIDDEN', 'You can only decide for your own department');
  }
  if (['CONFIRMED', 'LIFTED'].includes(row.status)) {
    throw new HttpError(409, 'ABSENCE_ALREADY_DECIDED', 'This absence is already decided');
  }

  const now = new Date();
  const status = input.decision === 'CONFIRM' ? 'CONFIRMED' : 'LIFTED';
  await updateAbsenceRecord(absenceId, {
    status,
    decidedById: actor.id,
    decidedAt: now,
    decisionReason: input.reason ?? null,
  });

  if (status === 'CONFIRMED') {
    await updateSessionRecord(row.sessionId, {
      status: 'CANCELLED',
      qrToken: null,
      qrExpiresAt: null,
      attendanceClosedAt: now,
      teacherAbsencePresumedAt: row.sessionStartsAt,
    });
  } else {
    await updateSessionRecord(row.sessionId, {
      status: 'SCHEDULED',
      teacherAbsencePresumedAt: null,
      attendanceClosedAt: null,
    });
  }

  await recordAudit({
    actorId: actor.id,
    targetUserId: row.teacherId,
    action: 'TEACHER_ABSENCE_DECIDED',
    details: {
      absenceId,
      sessionId: row.sessionId,
      decision: input.decision,
      reason: input.reason ?? null,
      before: { status: row.status },
      after: { status },
    },
  });

  return getAbsenceDetail(actor, absenceId);
}

export async function listDepartmentAbsences(actor: Actor) {
  if (actor.role !== 'CHEF_DE_DEPARTEMENT' || !actor.departmentId) {
    throw new HttpError(403, 'FORBIDDEN', 'Only the Chef de département can list absences');
  }
  const rows = await listAbsencesForDepartment(actor.departmentId);
  return rows.map((row) => ({ ...row, timeline: timelineFor(row) }));
}

export async function attachDeclarationFile(
  actor: Actor,
  absenceId: string,
  fileName: string,
  rawContentType: string,
  body: Buffer,
) {
  if (actor.role !== 'TEACHER') {
    throw new HttpError(403, 'FORBIDDEN', 'Only a teacher can attach a document');
  }
  const row = await findAbsenceById(absenceId);
  if (!row) {
    throw new HttpError(404, 'ABSENCE_NOT_FOUND', 'Teacher absence not found');
  }
  if (row.teacherId !== actor.id) {
    throw new HttpError(403, 'FORBIDDEN', 'This absence is not yours');
  }
  if (body.length === 0) {
    throw new HttpError(400, 'EMPTY_FILE', 'The file is empty');
  }
  if (body.length > MAX_ATTACHMENT_BYTES) {
    throw new HttpError(413, 'FILE_TOO_LARGE', 'The file is too large');
  }
  const contentType = rawContentType.split(';')[0]?.trim().toLowerCase() ?? '';
  if (!ALLOWED_TYPES.has(contentType)) {
    throw new HttpError(400, 'INVALID_FILE_TYPE', 'Only PDF, JPEG, PNG or WebP files are accepted');
  }

  const safeName = path
    .basename(fileName)
    .replace(/[^\w.\- ]+/g, '_')
    .slice(0, 120);
  const objectKey = `teacher-absences/${actor.id}/${absenceId}/${Date.now()}-${safeName}`;
  await s3.send(
    new PutObjectCommand({
      Bucket: UPLOADS_BUCKET,
      Key: objectKey,
      Body: body,
      ContentType: contentType,
    }),
  );

  await updateAbsenceRecord(absenceId, {
    attachmentObjectKey: objectKey,
    attachmentFileName: safeName,
    attachmentContentType: contentType,
    attachmentSize: body.length,
  });
  await recordAudit({
    actorId: actor.id,
    targetUserId: actor.id,
    action: 'TEACHER_ABSENCE_ATTACHMENT_ADDED',
    details: { absenceId, fileName: safeName, contentType, size: body.length },
  });
  return getAbsenceDetail(actor, absenceId);
}

// RG-14 automatic detection, idempotent per dated session.
export async function detectTeacherAbsences(now = new Date()): Promise<number> {
  const candidates = await listSessionsAwaitingPresence(now);
  let detected = 0;

  for (const candidate of candidates) {
    const existing = await findAbsenceBySession(candidate.id);
    if (existing) {
      if (!existing.detectedAt) {
        await updateAbsenceRecord(existing.id, { detectedAt: now });
      }
      await updateSessionRecord(candidate.id, { teacherAbsencePresumedAt: now });
      continue;
    }

    const absenceId = await createAbsenceRecord({
      sessionId: candidate.id,
      teacherId: candidate.teacherId,
      origin: 'DETECTED',
      status: 'PRESUMED',
      detectedAt: now,
    });
    if (!absenceId) {
      continue;
    }
    await updateSessionRecord(candidate.id, { teacherAbsencePresumedAt: now });

    const [studentIds, chefIds] = await Promise.all([
      listGroupStudentIds(candidate.groupId),
      listChefsForDepartment(candidate.departmentId),
    ]);
    await createNotificationsForUsers(studentIds, {
      type: 'TEACHER_ABSENCE',
      title: 'Enseignant présumé absent',
      message:
        'La présence n’a pas été ouverte dans les 15 minutes suivant le début de la séance. Le Chef de département a été informé.',
      relatedEntityId: candidate.id,
    });
    await createNotificationsForUsers(chefIds, {
      type: 'TEACHER_ABSENCE',
      title: 'Enseignant présumé absent',
      message: `Aucune présence n’a été ouverte pour la séance du ${formatSession(candidate.startsAt)}.`,
      relatedEntityId: candidate.id,
    });
    await createNotificationsForUsers([candidate.teacherId], {
      type: 'TEACHER_ABSENCE_TO_REGULARIZE',
      title: 'Absence présumée à régulariser',
      message: `Votre séance du ${formatSession(candidate.startsAt)} a été marquée « enseignant absent présumé ». Vous pouvez la régulariser avec un motif.`,
      relatedEntityId: candidate.id,
    });

    await recordAudit({
      actorId: null,
      targetUserId: candidate.teacherId,
      action: 'TEACHER_ABSENCE_DETECTED',
      details: {
        absenceId,
        sessionId: candidate.id,
        detectedAt: now.toISOString(),
        after: { sessionStatus: 'PRESUMED', absenceStatus: 'PRESUMED' },
      },
    });
    detected += 1;
  }

  return detected;
}

export async function downloadAbsenceAttachment(actor: Actor, absenceId: string) {
  const row = await findAbsenceById(absenceId);
  if (!row) {
    throw new HttpError(404, 'ABSENCE_NOT_FOUND', 'Teacher absence not found');
  }
  const allowed =
    (actor.role === 'TEACHER' && row.teacherId === actor.id) ||
    (actor.role === 'CHEF_DE_DEPARTEMENT' && actor.departmentId === row.departmentId);
  if (!allowed) {
    throw new HttpError(403, 'FORBIDDEN', 'You cannot access this attachment');
  }
  if (!row.attachmentObjectKey || !row.attachmentFileName || !row.attachmentContentType) {
    throw new HttpError(404, 'FILE_NOT_FOUND', 'No attachment is available');
  }

  const object = await s3.send(
    new GetObjectCommand({ Bucket: UPLOADS_BUCKET, Key: row.attachmentObjectKey }),
  );
  if (!object.Body) {
    throw new HttpError(404, 'FILE_NOT_FOUND', 'The file is no longer available');
  }

  return {
    body: Buffer.from(await object.Body.transformToByteArray()),
    contentType: row.attachmentContentType,
    fileName: row.attachmentFileName,
  };
}
