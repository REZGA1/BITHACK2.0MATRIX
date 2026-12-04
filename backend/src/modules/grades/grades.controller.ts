import type { NextFunction, Request, Response } from 'express';
import { parse } from '../../shared/validate.js';
import { toActor } from '../auth/auth.actor.js';
import { getCurrentUser } from '../auth/auth.middleware.js';
import { getGrades, getMyGrades } from './grades.service.js';
import { listGradesQuerySchema } from './grades.validation.js';

export async function getMyGradesHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const actor = toActor(getCurrentUser(req));
    const grades = await getMyGrades(actor);
    res.status(200).json({ success: true, data: { grades } });
  } catch (error) {
    next(error);
  }
}

export async function getGradesHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const actor = toActor(getCurrentUser(req));
    const query = parse(listGradesQuerySchema, req.query);
    const grades = await getGrades(actor, query);
    res.status(200).json({ success: true, data: { grades } });
  } catch (error) {
    next(error);
  }
}
