import type { NextFunction, Request, Response } from 'express';
import { parse } from '../../shared/validate.js';
import { toActor } from '../auth/auth.actor.js';
import { getCurrentUser } from '../auth/auth.middleware.js';
import { getMyExams, getMyTeacherExams } from './exams.service.js';
import { listExamsQuerySchema } from './exams.validation.js';

export async function listMyExamsHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const actor = toActor(getCurrentUser(req));
    const query = parse(listExamsQuerySchema, req.query);
    const exams = await getMyExams(actor, query);
    res.status(200).json({ success: true, data: { exams } });
  } catch (error) {
    next(error);
  }
}

export async function listMyTeacherExamsHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const actor = toActor(getCurrentUser(req));
    const query = parse(listExamsQuerySchema, req.query);
    const exams = await getMyTeacherExams(actor, query);
    res.status(200).json({ success: true, data: { exams } });
  } catch (error) {
    next(error);
  }
}
