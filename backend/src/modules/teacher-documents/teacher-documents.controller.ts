import type { NextFunction, Request, Response } from 'express';
import { toActor } from '../auth/auth.actor.js';
import { getCurrentUser } from '../auth/auth.middleware.js';
import { getTeacherTimetablePdf, getTeacherWorkloadPdf } from './teacher-documents.service.js';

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

export async function getTimetablePdfHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const actor = toActor(getCurrentUser(req));
    sendPdf(res, await getTeacherTimetablePdf(actor));
  } catch (error) {
    next(error);
  }
}

export async function getWorkloadPdfHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const actor = toActor(getCurrentUser(req));
    sendPdf(res, await getTeacherWorkloadPdf(actor));
  } catch (error) {
    next(error);
  }
}
