import type { NextFunction, Request, Response } from 'express';
import { parse } from '../../shared/validate.js';
import { toActor } from '../auth/auth.actor.js';
import { getCurrentUser } from '../auth/auth.middleware.js';
import {
  getEditionTeachers,
  getSpecialtyEmdPdf,
  getSpecialtyTimetablePdf,
  getTeacherTimetablePdfForManager,
  getTeacherWorkloadPdfForManager,
} from './editions.service.js';
import { editionQuerySchema, editionTeacherQuerySchema } from './editions.validation.js';

function sendPdf(res: Response, file: { body: Buffer; fileName: string }): void {
  const asciiName = file.fileName.replace(/[^\x20-\x7e]/g, '_').replace(/"/g, "'");
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Length', file.body.length);
  res.setHeader(
    'Content-Disposition',
    `attachment; filename="${asciiName}"; filename*=UTF-8''${encodeURIComponent(file.fileName)}`,
  );
  res.setHeader('Cache-Control', 'private, no-store');
  res.status(200).send(file.body);
}

export async function getSpecialtyTimetablePdfHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const actor = toActor(getCurrentUser(req));
    const query = parse(editionQuerySchema, req.query);
    sendPdf(res, await getSpecialtyTimetablePdf(actor, query));
  } catch (error) {
    next(error);
  }
}

export async function getEditionTeachersHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const actor = toActor(getCurrentUser(req));
    res.status(200).json({ success: true, data: { teachers: await getEditionTeachers(actor) } });
  } catch (error) {
    next(error);
  }
}

export async function getTeacherTimetablePdfHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const actor = toActor(getCurrentUser(req));
    const query = parse(editionTeacherQuerySchema, req.query);
    sendPdf(res, await getTeacherTimetablePdfForManager(actor, query));
  } catch (error) {
    next(error);
  }
}

export async function getTeacherWorkloadPdfHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const actor = toActor(getCurrentUser(req));
    const query = parse(editionTeacherQuerySchema, req.query);
    sendPdf(res, await getTeacherWorkloadPdfForManager(actor, query));
  } catch (error) {
    next(error);
  }
}

export async function getSpecialtyEmdPdfHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const actor = toActor(getCurrentUser(req));
    const query = parse(editionQuerySchema, req.query);
    sendPdf(res, await getSpecialtyEmdPdf(actor, query));
  } catch (error) {
    next(error);
  }
}
