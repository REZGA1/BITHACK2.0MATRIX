import type { NextFunction, Request, Response } from 'express';
import { HttpError } from '../../shared/http-error.js';
import { parse } from '../../shared/validate.js';
import { toActor } from '../auth/auth.actor.js';
import { getCurrentUser } from '../auth/auth.middleware.js';
import {
  createUniversityCalendarEntry,
  deleteUniversityCalendarEntry,
  listUniversityCalendar,
  updateUniversityCalendarEntry,
} from './calendar.service.js';
import { calendarEntrySchema } from './calendar.validation.js';

function entryId(req: Request): string {
  const id = req.params.id;
  if (!id) {
    throw new HttpError(400, 'VALIDATION_ERROR', 'Un identifiant est requis.');
  }
  return id;
}

export async function getUniversityCalendarHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const actor = toActor(getCurrentUser(req));
    const entries = await listUniversityCalendar(actor);
    res.status(200).json({ success: true, data: { entries } });
  } catch (error) {
    next(error);
  }
}

export async function postUniversityCalendarEntryHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const actor = toActor(getCurrentUser(req));
    const payload = parse(calendarEntrySchema, req.body);
    const entry = await createUniversityCalendarEntry(actor, payload);
    res.status(201).json({ success: true, data: { entry } });
  } catch (error) {
    next(error);
  }
}

export async function putUniversityCalendarEntryHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const actor = toActor(getCurrentUser(req));
    const payload = parse(calendarEntrySchema, req.body);
    const entry = await updateUniversityCalendarEntry(actor, entryId(req), payload);
    res.status(200).json({ success: true, data: { entry } });
  } catch (error) {
    next(error);
  }
}

export async function deleteUniversityCalendarEntryHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const actor = toActor(getCurrentUser(req));
    await deleteUniversityCalendarEntry(actor, entryId(req));
    res.status(204).send();
  } catch (error) {
    next(error);
  }
}
