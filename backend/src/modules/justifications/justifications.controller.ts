import type { NextFunction, Request, Response } from 'express';
import { HttpError } from '../../shared/http-error.js';
import { parse } from '../../shared/validate.js';
import { toActor } from '../auth/auth.actor.js';
import { getCurrentUser } from '../auth/auth.middleware.js';
import {
  downloadJustificationFile,
  getJustificationsForReview,
  getMyJustifications,
  reviewJustification,
  submitJustification,
} from './justifications.service.js';
import {
  listJustificationsQuerySchema,
  reviewJustificationSchema,
  uploadJustificationQuerySchema,
} from './justifications.validation.js';

function attendanceId(req: Request): string {
  const id = req.params.attendanceId;
  if (!id) {
    throw new HttpError(400, 'VALIDATION_ERROR', 'An attendance id is required');
  }
  return id;
}

function justificationId(req: Request): string {
  const id = req.params.id;
  if (!id) {
    throw new HttpError(400, 'VALIDATION_ERROR', 'A justification id is required');
  }
  return id;
}

export async function postJustification(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const actor = toActor(getCurrentUser(req));
    const query = parse(uploadJustificationQuerySchema, req.query);
    const body = Buffer.isBuffer(req.body) ? req.body : Buffer.alloc(0);
    const contentType = req.headers['content-type'] ?? 'application/octet-stream';
    const thisJustification = await submitJustification(
      actor,
      attendanceId(req),
      query.fileName,
      contentType,
      body,
      query.reason,
    );
    res.status(201).json({
      success: true,
      data: {
        justification: thisJustification,
        message: `Justificatif reçu le ${thisJustification.submittedAt.toLocaleString('fr-FR')}. Statut : En attente.`,
      },
    });
  } catch (error) {
    next(error);
  }
}

export async function listMyJustificationsHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const actor = toActor(getCurrentUser(req));
    const justifications = await getMyJustifications(actor);
    res.status(200).json({ success: true, data: { justifications } });
  } catch (error) {
    next(error);
  }
}

export async function listJustificationsHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const actor = toActor(getCurrentUser(req));
    const query = parse(listJustificationsQuerySchema, req.query);
    const justifications = await getJustificationsForReview(actor, query.status);
    res.status(200).json({ success: true, data: { justifications } });
  } catch (error) {
    next(error);
  }
}

export async function patchJustification(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const actor = toActor(getCurrentUser(req));
    const input = parse(reviewJustificationSchema, req.body);
    const justification = await reviewJustification(
      actor,
      justificationId(req),
      input.status,
      input.reason,
    );
    res.status(200).json({ success: true, data: { justification } });
  } catch (error) {
    next(error);
  }
}

export async function downloadJustificationHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const actor = toActor(getCurrentUser(req));
    const file = await downloadJustificationFile(actor, justificationId(req));

    const asciiName = file.fileName.replace(/[^\x20-\x7e]/g, '_').replace(/"/g, "'");
    res.setHeader('Content-Type', file.contentType);
    res.setHeader('Content-Length', file.body.length);
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="${asciiName}"; filename*=UTF-8''${encodeURIComponent(file.fileName)}`,
    );
    res.setHeader('Cache-Control', 'private, no-store');
    res.status(200).send(file.body);
  } catch (error) {
    next(error);
  }
}
