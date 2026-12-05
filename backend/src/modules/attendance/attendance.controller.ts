import type { NextFunction, Request, Response } from 'express';
import { HttpError } from '../../shared/http-error.js';
import { parse } from '../../shared/validate.js';
import { toActor } from '../auth/auth.actor.js';
import { getCurrentUser } from '../auth/auth.middleware.js';
import {
  closeAttendance,
  generateAttendanceQr,
  getAttendanceSheetPdf,
  getMyAbsenceRate,
  getMyAttendance,
  getSessionSheet,
  getStats,
  saveSessionAttendance,
  scanAttendanceQr,
  syncSessionAttendance,
} from './attendance.service.js';
import {
  attendanceStatsQuerySchema,
  saveAttendanceSchema,
  scanQrSchema,
  syncAttendanceSchema,
} from './attendance.validation.js';

function sessionId(req: Request): string {
  const id = req.params.id;
  if (!id) {
    throw new HttpError(400, 'VALIDATION_ERROR', 'A session id is required');
  }
  return id;
}

export async function getAttendanceSheet(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const actor = toActor(getCurrentUser(req));
    const data = await getSessionSheet(actor, sessionId(req));
    res.status(200).json({ success: true, data });
  } catch (error) {
    next(error);
  }
}

export async function putAttendanceSheet(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const actor = toActor(getCurrentUser(req));
    const input = parse(saveAttendanceSchema, req.body);
    const data = await saveSessionAttendance(actor, sessionId(req), input);
    res.status(200).json({ success: true, data });
  } catch (error) {
    next(error);
  }
}

export async function getMyAttendanceHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const actor = toActor(getCurrentUser(req));
    const data = await getMyAttendance(actor);
    res.status(200).json({ success: true, data });
  } catch (error) {
    next(error);
  }
}

export async function getStatsHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const actor = toActor(getCurrentUser(req));
    const query = parse(attendanceStatsQuerySchema, req.query);
    const stats = await getStats(actor, query);
    res.status(200).json({ success: true, data: { stats } });
  } catch (error) {
    next(error);
  }
}

export async function getMyAbsenceRateHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const actor = toActor(getCurrentUser(req));
    const data = await getMyAbsenceRate(actor);
    res.status(200).json({ success: true, data });
  } catch (error) {
    next(error);
  }
}

export async function postQrToken(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const actor = toActor(getCurrentUser(req));
    const data = await generateAttendanceQr(actor, sessionId(req));
    res.status(201).json({ success: true, data });
  } catch (error) {
    next(error);
  }
}

export async function postCloseAttendance(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const actor = toActor(getCurrentUser(req));
    const data = await closeAttendance(actor, sessionId(req));
    res.status(200).json({ success: true, data });
  } catch (error) {
    next(error);
  }
}

export async function postSyncAttendance(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const actor = toActor(getCurrentUser(req));
    const input = parse(syncAttendanceSchema, req.body);
    const data = await syncSessionAttendance(actor, sessionId(req), input);
    res.status(200).json({ success: true, data });
  } catch (error) {
    next(error);
  }
}

export async function getAttendancePdf(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const actor = toActor(getCurrentUser(req));
    const file = await getAttendanceSheetPdf(actor, sessionId(req));
    const asciiName = file.fileName.replace(/[^\x20-\x7e]/g, '_').replace(/"/g, "'");
    res.setHeader('Content-Type', 'application/pdf');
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

export async function postQrScan(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const actor = toActor(getCurrentUser(req));
    const input = parse(scanQrSchema, req.body);
    const data = await scanAttendanceQr(actor, input.token);
    res.status(201).json({ success: true, data });
  } catch (error) {
    next(error);
  }
}
