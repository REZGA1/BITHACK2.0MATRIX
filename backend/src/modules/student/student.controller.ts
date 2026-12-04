import type { NextFunction, Request, Response } from 'express';
import { toActor } from '../auth/auth.actor.js';
import { getCurrentUser } from '../auth/auth.middleware.js';
import { getStudentOverview } from './student.service.js';

export async function getStudentOverviewHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const actor = toActor(getCurrentUser(req));
    const data = await getStudentOverview(actor);
    res.status(200).json({ success: true, data });
  } catch (error) {
    next(error);
  }
}
