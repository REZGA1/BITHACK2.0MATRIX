import type { NextFunction, Request, Response } from 'express';
import { HttpError } from '../../shared/http-error.js';
import { parse } from '../../shared/validate.js';
import { toActor } from '../auth/auth.actor.js';
import { getCurrentUser } from '../auth/auth.middleware.js';
import {
  getMyAttendance,
  getSessionSheet,
  getStats,
  saveSessionAttendance,
} from './attendance.service.js';
import { attendanceStatsQuerySchema, saveAttendanceSchema } from './attendance.validation.js';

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
