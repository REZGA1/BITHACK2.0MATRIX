import type { NextFunction, Request, Response } from 'express';
import { HttpError } from '../../shared/http-error.js';
import { parse } from '../../shared/validate.js';
import { toActor } from '../auth/auth.actor.js';
import { getCurrentUser } from '../auth/auth.middleware.js';
import {
  attachDeclarationFile,
  decideAbsence,
  declareAbsence,
  downloadAbsenceAttachment,
  getAbsenceDetail,
  getMyAbsences,
  listDepartmentAbsences,
  regularizeAbsence,
} from './teacher-absences.service.js';
import {
  decideAbsenceSchema,
  declareAbsenceSchema,
  regularizeAbsenceSchema,
  uploadAbsenceAttachmentQuerySchema,
} from './teacher-absences.validation.js';

function param(req: Request, name: string): string {
  const value = req.params[name];
  if (!value) {
    throw new HttpError(400, 'VALIDATION_ERROR', `A ${name} is required`);
  }
  return value;
}

export async function postDeclarationHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const actor = toActor(getCurrentUser(req));
    const input = parse(declareAbsenceSchema, req.body);
    res.status(201).json({ success: true, data: await declareAbsence(actor, input) });
  } catch (error) {
    next(error);
  }
}

export async function listMyAbsencesHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const actor = toActor(getCurrentUser(req));
    res.status(200).json({ success: true, data: { absences: await getMyAbsences(actor) } });
  } catch (error) {
    next(error);
  }
}

export async function getAbsenceHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const actor = toActor(getCurrentUser(req));
    res.status(200).json({ success: true, data: await getAbsenceDetail(actor, param(req, 'id')) });
  } catch (error) {
    next(error);
  }
}

export async function postRegularizationHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const actor = toActor(getCurrentUser(req));
    const input = parse(regularizeAbsenceSchema, req.body);
    res
      .status(200)
      .json({ success: true, data: await regularizeAbsence(actor, param(req, 'id'), input) });
  } catch (error) {
    next(error);
  }
}

export async function postDecisionHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const actor = toActor(getCurrentUser(req));
    const input = parse(decideAbsenceSchema, req.body);
    res
      .status(200)
      .json({ success: true, data: await decideAbsence(actor, param(req, 'id'), input) });
  } catch (error) {
    next(error);
  }
}

export async function listDepartmentAbsencesHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const actor = toActor(getCurrentUser(req));
    res
      .status(200)
      .json({ success: true, data: { absences: await listDepartmentAbsences(actor) } });
  } catch (error) {
    next(error);
  }
}

export async function postAttachmentHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const actor = toActor(getCurrentUser(req));
    const query = parse(uploadAbsenceAttachmentQuerySchema, req.query);
    const body = Buffer.isBuffer(req.body) ? req.body : Buffer.alloc(0);
    const contentType = req.headers['content-type'] ?? 'application/octet-stream';
    const absence = await attachDeclarationFile(
      actor,
      param(req, 'id'),
      query.fileName,
      contentType,
      body,
    );
    res.status(201).json({ success: true, data: absence });
  } catch (error) {
    next(error);
  }
}

export async function downloadAttachmentHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const actor = toActor(getCurrentUser(req));
    const file = await downloadAbsenceAttachment(actor, param(req, 'id'));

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
