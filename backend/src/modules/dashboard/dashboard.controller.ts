import type { NextFunction, Request, Response } from 'express';
import { parse } from '../../shared/validate.js';
import { toActor } from '../auth/auth.actor.js';
import { getCurrentUser } from '../auth/auth.middleware.js';
import { getDashboard } from './dashboard.service.js';
import { dashboardQuerySchema } from './dashboard.validation.js';

export async function getDashboardHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const actor = toActor(getCurrentUser(req));
    const query = parse(dashboardQuerySchema, req.query);
    const data = await getDashboard(actor, query);
    res.status(200).json({ success: true, data });
  } catch (error) {
    next(error);
  }
}
