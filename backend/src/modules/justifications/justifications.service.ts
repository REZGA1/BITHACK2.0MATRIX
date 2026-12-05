
import path from 'node:path';
import { DeleteObjectCommand, GetObjectCommand, PutObjectCommand } from '@aws-sdk/client-s3';
import { HttpError } from '../../shared/http-error.js';
import { s3, UPLOADS_BUCKET } from '../../shared/storage.js';
import type { Actor } from '../auth/auth.actor.js';
import type { JustificationStatus } from '../auth/auth.constants.js';
import { listActorDepartmentIds } from '../departments/faculty-access.service.js';
import { findAttendanceForStudent } from '../attendance/attendance.repository.js';
import { evaluateAbsenceThreshold } from '../attendance/absence-alerts.service.js';
import { recordAudit } from '../audit/audit.repository.js';
import {
  createNotificationsForUsers,
  listChefsForDepartment,
} from '../notifications/notifications.repository.js';
import {
  createJustificationRecord,
  findJustificationById,
  findJustificationByAttendanceId,
  listJustificationsForReview,
  replaceRejectedJustification,
  reviewJustificationRecord,
  type JustificationRow,
} from './justifications.repository.js';

export const MAX_JUSTIFICATION_BYTES = 10 * 1024 * 1024;

const ALLOWED_TYPES = new Set(['application/pdf', 'image/jpeg', 'image/png', 'image/webp']);

function normalizeContentType(value: string): string {
  return value.split(';')[0]?.trim().toLowerCase() ?? '';
}

function assertFileSignature(buffer: Buffer, contentType: string): void {
  if (contentType === 'application/pdf') {
    if (buffer.subarray(0, 4).toString('latin1') !== '%PDF') {
      throw new HttpError(400, 'INVALID_FILE_TYPE', 'Le fichier n’est pas un PDF valide.');
    }
    return;
  }

  if (contentType === 'image/jpeg') {
    if (!(buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff)) {
      throw new HttpError(400, 'INVALID_FILE_TYPE', 'Le fichier n’est pas une image JPEG valide.');
    }
    return;
  }

  if (contentType === 'image/png') {
    const signature = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
    if (
      buffer.length < signature.length ||
      signature.some((byte, index) => buffer[index] !== byte)
    ) {
      throw new HttpError(400, 'INVALID_FILE_TYPE', 'Le fichier n’est pas une image PNG valide.');
    }
    return;
  }

  if (contentType === 'image/webp') {
    if (
      buffer.length < 12 ||
      buffer.toString('ascii', 0, 4) !== 'RIFF' ||
      buffer.toString('ascii', 8, 12) !== 'WEBP'
    ) {
      throw new HttpError(400, 'INVALID_FILE_TYPE', 'Le fichier n’est pas une image WebP valide.');
    }
  }
}

function sanitizeFileName(value: string): string {
  const base = path.basename(value).replace(/[^a-zA-Z0-9._-]+/g, '_');
  const trimmed = base.replace(/^_+|_+$/g, '').slice(0, 120);
  return trimmed || 'justificatif';
}

async function uploadObject(key: string, body: Buffer, contentType: string): Promise<void> {
  await s3.send(
    new PutObjectCommand({
      Bucket: UPLOADS_BUCKET,
      Key: key,
      Body: body,
      ContentType: contentType,
    }),
  );
}

async function deleteObject(key: string): Promise<void> {
  await s3
    .send(new DeleteObjectCommand({ Bucket: UPLOADS_BUCKET, Key: key }))
    .catch(() => undefined);
}

export async function submitJustification(
  actor: Actor,
  attendanceId: string,
  fileName: string,
  declaredContentType: string,
  body: Buffer,
): Promise<JustificationRow> {
  if (actor.role !== 'STUDENT') {
    throw new HttpError(403, 'FORBIDDEN', 'Seul l’étudiant concerné peut déposer un justificatif.');
  }

  const attendance = await findAttendanceForStudent(attendanceId, actor.id);
  if (!attendance) {
    throw new HttpError(404, 'ABSENCE_NOT_FOUND', 'Absence introuvable.');
  }
  if (attendance.groupId !== actor.groupId) {
    throw new HttpError(403, 'FORBIDDEN', 'Cette absence ne relève pas de votre groupe.');
  }
  if (attendance.status !== 'ABSENT') {
    throw new HttpError(409, 'NOT_ABSENT', 'Cette séance n’est pas enregistrée comme absence.');
  }

  if (body.length === 0) {
    throw new HttpError(400, 'INVALID_FILE', 'Le fichier envoyé est vide.');
  }
  if (body.length > MAX_JUSTIFICATION_BYTES) {
    throw new HttpError(413, 'FILE_TOO_LARGE', 'Le justificatif doit faire 10 Mo maximum.');
  }

  const contentType = normalizeContentType(declaredContentType);
  if (!ALLOWED_TYPES.has(contentType)) {
    throw new HttpError(400, 'INVALID_FILE_TYPE', 'Formats acceptés : PDF, JPEG, PNG ou WebP.');
  }
  assertFileSignature(body, contentType);

  const existing = await findJustificationByAttendanceId(attendanceId);
  if (existing && existing.status !== 'REJECTED') {
    throw new HttpError(
      409,
      'JUSTIFICATION_ALREADY_EXISTS',
      'Un justificatif est déjà en attente ou accepté pour cette absence.',
    );
  }

  const safeName = sanitizeFileName(fileName);
  const objectKey = `justifications/${actor.id}/${attendanceId}/${crypto.randomUUID()}-${safeName}`;
  await uploadObject(objectKey, body, contentType);

  let justification: JustificationRow;
  try {
    if (existing) {
      const replaced = await replaceRejectedJustification(existing.id, {
        objectKey,
        fileName: fileName.slice(0, 200),
        contentType,
        size: body.length,
      });

      if (!replaced) {
        throw new HttpError(
          409,
          'JUSTIFICATION_ALREADY_REVIEWED',
          'Le justificatif a changé de statut. Actualisez la page et réessayez.',
        );
      }

      await deleteObject(existing.objectKey);

      const updated = await findJustificationById(existing.id);
      if (!updated) {
        throw new HttpError(500, 'JUSTIFICATION_NOT_FOUND', 'Justificatif introuvable.');
      }
      justification = updated;
    } else {
      justification = await createJustificationRecord({
        attendanceId,
        studentId: actor.id,
        objectKey,
        fileName: fileName.slice(0, 200),
        contentType,
        size: body.length,
      });
    }
  } catch (error) {
    await deleteObject(objectKey);
    throw error;
  }

  const departmentReviewers = await listChefsForDepartment(justification.departmentId);

  await createNotificationsForUsers([actor.id], {
    type: 'JUSTIFICATION_SUBMITTED',
    title: 'Justificatif déposé',
    message: `Votre justificatif pour ${attendance.courseName} a bien été reçu le ${justification.submittedAt.toLocaleString('fr-FR')}. Statut : En attente.`,
    relatedEntityId: justification.id,
  });

  await createNotificationsForUsers(departmentReviewers, {
    type: 'JUSTIFICATION_SUBMITTED',
    title: 'Nouveau justificatif à examiner',
    message: `${justification.studentName} a déposé un justificatif pour ${justification.courseName}.`,
    relatedEntityId: justification.id,
  });

  await recordAudit({
    actorId: actor.id,
    targetUserId: actor.id,
    action: 'JUSTIFICATION_SUBMITTED',
    details: {
      justificationId: justification.id,
      attendanceId,
      courseId: justification.courseId,
      departmentId: justification.departmentId,
      resubmission: Boolean(existing),
    },
  });

  return justification;
}

export async function getJustificationsForReview(
  actor: Actor,
  status?: JustificationStatus,
): Promise<JustificationRow[]> {
  if (actor.role === 'DOYEN') {
    return listJustificationsForReview(undefined, status, await listActorDepartmentIds(actor));
  }
  if (actor.role === 'CHEF_DE_DEPARTEMENT' && actor.departmentId) {
    return listJustificationsForReview(actor.departmentId, status);
  }
  throw new HttpError(403, 'FORBIDDEN', 'Vous ne pouvez pas consulter ces justificatifs.');
}

export async function reviewJustification(
  actor: Actor,
  id: string,
  status: 'ACCEPTED' | 'REJECTED',
  reason: string | undefined,
): Promise<JustificationRow> {
  if (actor.role !== 'CHEF_DE_DEPARTEMENT') {
    throw new HttpError(403, 'FORBIDDEN', 'Seul le responsable de département peut valider.');
  }

  const justification = await findJustificationById(id);
  if (!justification) {
    throw new HttpError(404, 'JUSTIFICATION_NOT_FOUND', 'Justificatif introuvable.');
  }
  if (
    actor.role === 'CHEF_DE_DEPARTEMENT' &&
    (!actor.departmentId || actor.departmentId !== justification.departmentId)
  ) {
    throw new HttpError(403, 'FORBIDDEN', 'Ce justificatif ne relève pas de votre département.');
  }
  if (justification.status !== 'PENDING') {
    throw new HttpError(409, 'JUSTIFICATION_ALREADY_REVIEWED', 'Ce justificatif est déjà traité.');
  }
  if (status === 'REJECTED' && !reason?.trim()) {
    throw new HttpError(
      400,
      'REASON_REQUIRED',
      'Un motif est requis pour refuser un justificatif.',
    );
  }

  const normalizedReason = reason?.trim() || null;

  const reviewed = await reviewJustificationRecord(id, {
    status,
    reason: normalizedReason,
    reviewedById: actor.id,
  });

  if (!reviewed) {
    throw new HttpError(
      409,
      'JUSTIFICATION_ALREADY_REVIEWED',
      'Ce justificatif vient déjà d’être traité. Actualisez la page.',
    );
  }

  await recordAudit({
    actorId: actor.id,
    targetUserId: justification.studentId,
    action: status === 'ACCEPTED' ? 'JUSTIFICATION_ACCEPTED' : 'JUSTIFICATION_REJECTED',
    details: {
      justificationId: justification.id,
      attendanceId: justification.attendanceId,
      courseId: justification.courseId,
      departmentId: justification.departmentId,
      reason: normalizedReason,
    },
  });

  await createNotificationsForUsers([justification.studentId], {
    type: status === 'ACCEPTED' ? 'JUSTIFICATION_ACCEPTED' : 'JUSTIFICATION_REJECTED',
    title: status === 'ACCEPTED' ? 'Justificatif accepté' : 'Justificatif refusé',
    message:
      status === 'ACCEPTED'
        ? `Votre justificatif pour ${justification.courseName} a été accepté. L’absence est désormais justifiée.`
        : `Votre justificatif pour ${justification.courseName} a été refusé. Motif : ${normalizedReason}.`,
    relatedEntityId: justification.id,
  });

  await evaluateAbsenceThreshold(
    justification.studentId,
    justification.courseId,
    justification.sessionId,
  );

  const updated = await findJustificationById(id);
  if (!updated) {
    throw new HttpError(404, 'JUSTIFICATION_NOT_FOUND', 'Justificatif introuvable.');
  }

  return updated;
}

export async function downloadJustificationFile(actor: Actor, id: string) {
  const justification = await findJustificationById(id);
  if (!justification) {
    throw new HttpError(404, 'JUSTIFICATION_NOT_FOUND', 'Justificatif introuvable.');
  }

  const allowed =
    (actor.role === 'STUDENT' && justification.studentId === actor.id) ||
    (actor.role === 'DOYEN' &&
      (await listActorDepartmentIds(actor)).includes(justification.departmentId)) ||
    (actor.role === 'CHEF_DE_DEPARTEMENT' && actor.departmentId === justification.departmentId);

  if (!allowed) {
    throw new HttpError(403, 'FORBIDDEN', 'Vous ne pouvez pas accéder à ce justificatif.');
  }

  const object = await s3.send(
    new GetObjectCommand({ Bucket: UPLOADS_BUCKET, Key: justification.objectKey }),
  );

  if (!object.Body) {
    throw new HttpError(404, 'FILE_NOT_FOUND', 'Le fichier n’est plus disponible.');
  }

  return {
    body: Buffer.from(await object.Body.transformToByteArray()),
    contentType: justification.contentType,
    fileName: justification.fileName,
  };
}
