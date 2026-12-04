import path from 'node:path';
import { DeleteObjectCommand, GetObjectCommand, PutObjectCommand } from '@aws-sdk/client-s3';
import { HttpError } from '../../shared/http-error.js';
import { s3, UPLOADS_BUCKET } from '../../shared/storage.js';
import type { Actor } from '../auth/auth.actor.js';
import type { JustificationStatus } from '../auth/auth.constants.js';
import { findAttendanceForStudent } from '../attendance/attendance.repository.js';
import { evaluateAbsenceThreshold } from '../attendance/absence-alerts.service.js';
import { createNotificationsForUsers } from '../notifications/notifications.repository.js';
import {
  createJustificationRecord,
  findJustificationById,
  findJustificationByAttendanceId,
  listJustificationsForReview,
  listJustificationsForStudent,
  replaceRejectedJustification,
  reviewJustificationRecord,
  type JustificationRow,
} from './justifications.repository.js';

export const MAX_JUSTIFICATION_BYTES = 10 * 1024 * 1024;

// The justification must be submitted within three working days after the
// session. Weekends are skipped; public holidays are not modelled in the
// deadline and remain an administrative decision.
export function justificationDeadline(sessionStartsAt: Date): Date {
  // UTC day arithmetic keeps the deadline stable on a UTC server (Vercel) and
  // on a locally hosted server. Campus sessions are daytime, so the UTC date
  // matches the academic calendar date.
  const cursor = new Date(sessionStartsAt);
  cursor.setUTCHours(0, 0, 0, 0);
  let remaining = 3;
  while (remaining > 0) {
    cursor.setUTCDate(cursor.getUTCDate() + 1);
    const day = cursor.getUTCDay();
    if (day !== 0 && day !== 6) {
      remaining -= 1;
    }
  }
  cursor.setUTCHours(23, 59, 59, 999);
  return cursor;
}

export type StudentJustification = JustificationRow & { deadline: Date };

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
  studentReason?: string,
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

  const deadline = justificationDeadline(attendance.startsAt);
  if (Date.now() > deadline.getTime()) {
    throw new HttpError(
      409,
      'JUSTIFICATION_DEADLINE_PASSED',
      `Le délai de dépôt est dépassé (3 jours ouvrables, échéance le ${deadline.toLocaleDateString('fr-FR')}).`,
    );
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
      await replaceRejectedJustification(existing.id, {
        objectKey,
        fileName: fileName.slice(0, 200),
        contentType,
        size: body.length,
        studentReason: studentReason?.trim() || null,
      });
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
        studentReason: studentReason?.trim() || null,
      });
    }
  } catch (error) {
    await deleteObject(objectKey);
    throw error;
  }

  await createNotificationsForUsers([actor.id], {
    type: 'JUSTIFICATION_SUBMITTED',
    title: 'Justificatif déposé',
    message: `Votre justificatif pour ${attendance.courseName} a bien été reçu le ${justification.submittedAt.toLocaleString('fr-FR')}. Statut : En attente.`,
    relatedEntityId: justification.id,
  });

  return justification;
}

export async function getMyJustifications(actor: Actor): Promise<StudentJustification[]> {
  if (actor.role !== 'STUDENT') {
    throw new HttpError(
      403,
      'FORBIDDEN',
      'Seul l’étudiant concerné peut consulter ses justificatifs.',
    );
  }
  const rows = await listJustificationsForStudent(actor.id);
  return rows.map((row) => ({ ...row, deadline: justificationDeadline(row.sessionStartsAt) }));
}

export async function getJustificationsForReview(
  actor: Actor,
  status?: JustificationStatus,
): Promise<JustificationRow[]> {
  if (actor.role === 'DOYEN') {
    return listJustificationsForReview(undefined, status);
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
  if (actor.role !== 'DOYEN' && actor.role !== 'CHEF_DE_DEPARTEMENT') {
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

  await reviewJustificationRecord(id, {
    status,
    reason: reason?.trim() || null,
    reviewedById: actor.id,
  });

  await createNotificationsForUsers([justification.studentId], {
    type: status === 'ACCEPTED' ? 'JUSTIFICATION_ACCEPTED' : 'JUSTIFICATION_REJECTED',
    title: status === 'ACCEPTED' ? 'Justificatif accepté' : 'Justificatif refusé',
    message:
      status === 'ACCEPTED'
        ? `Votre justificatif pour ${justification.courseName} a été accepté. L’absence est désormais justifiée.`
        : `Votre justificatif pour ${justification.courseName} a été refusé. Motif : ${reason?.trim()}.`,
    relatedEntityId: justification.id,
  });

  // An accepted justification lowers the rate; a rejection may cross the
  // module threshold. Re-evaluate in both cases.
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
    actor.role === 'DOYEN' ||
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
