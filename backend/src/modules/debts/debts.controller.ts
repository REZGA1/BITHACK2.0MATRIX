import type { NextFunction, Request, Response } from 'express';
import { HttpError } from '../../shared/http-error.js';
import { parse } from '../../shared/validate.js';
import { toActor } from '../auth/auth.actor.js';
import { getCurrentUser } from '../auth/auth.middleware.js';
import { chooseDebtSession, getMyDebts } from './debts.service.js';
import { chooseDebtSessionSchema, debtListQuerySchema } from './debts.validation.js';

export async function listMyDebtsHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const actor = toActor(getCurrentUser(req));
    const query = parse(debtListQuerySchema, req.query);
    const debts = await getMyDebts(actor, query.semester);
    res.status(200).json({ success: true, data: { debts } });
  } catch (error) {
    next(error);
  }
}

export async function chooseDebtSessionHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const actor = toActor(getCurrentUser(req));
    const id = req.params.id;
    if (!id) {
      throw new HttpError(400, 'VALIDATION_ERROR', 'A debt id is required');
    }
    const input = parse(chooseDebtSessionSchema, req.body);
    const debt = await chooseDebtSession(actor, id, input.sessionId);
    res.status(200).json({ success: true, data: { debt } });
  } catch (error) {
    next(error);
  }
}
