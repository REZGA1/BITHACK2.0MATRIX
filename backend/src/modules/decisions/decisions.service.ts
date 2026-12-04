import { GetObjectCommand } from '@aws-sdk/client-s3';
import { HttpError } from '../../shared/http-error.js';
import { s3, UPLOADS_BUCKET } from '../../shared/storage.js';
import type { Actor } from '../auth/auth.actor.js';
import {
  findDecisionById,
  findDecisionByVerificationCode,
  listDecisionsForStudent,
} from './decisions.repository.js';

export async function getMyDecisions(actor: Actor) {
  if (actor.role !== 'STUDENT') {
    throw new HttpError(403, 'FORBIDDEN', 'Only students can read their own decisions');
  }
  const decisions = await listDecisionsForStudent(actor.id);
  return decisions.map((decision) => ({
    id: decision.id,
    status: decision.status,
    reason: decision.reason,
    decisionNumber: decision.decisionNumber,
    verificationCode: decision.verificationCode,
    issuedAt: decision.issuedAt,
    createdAt: decision.createdAt,
    canDownload: decision.status === 'CONFIRMED',
    fileName: decision.fileName,
  }));
}

export async function downloadDecisionDocument(actor: Actor, id: string) {
  const decision = await findDecisionById(id);
  if (!decision) {
    throw new HttpError(404, 'DECISION_NOT_FOUND', 'Decision not found');
  }

  const allowed =
    (actor.role === 'STUDENT' && decision.studentId === actor.id) ||
    actor.role === 'DOYEN' ||
    (actor.role === 'CHEF_DE_DEPARTEMENT' && actor.departmentId === decision.departmentId);
  if (!allowed) {
    throw new HttpError(403, 'FORBIDDEN', 'You cannot access this decision');
  }
  if (decision.status !== 'CONFIRMED') {
    throw new HttpError(409, 'DECISION_NOT_FINAL', 'This decision is not final yet');
  }

  const object = await s3.send(
    new GetObjectCommand({ Bucket: UPLOADS_BUCKET, Key: decision.documentObjectKey }),
  );
  if (!object.Body) {
    throw new HttpError(404, 'FILE_NOT_FOUND', 'The decision document is not available');
  }

  return {
    body: Buffer.from(await object.Body.transformToByteArray()),
    contentType: decision.contentType,
    fileName: decision.fileName,
  };
}

// Public verification endpoint. It only reveals the decision status and
// number, never the student's identity or the reason.
export async function verifyDecision(code: string) {
  const decision = await findDecisionByVerificationCode(code);
  if (!decision) {
    return { valid: false as const };
  }
  return {
    valid: true as const,
    decisionNumber: decision.decisionNumber,
    status: decision.status,
    issuedAt: decision.issuedAt,
  };
}
