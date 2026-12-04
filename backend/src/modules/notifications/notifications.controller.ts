import type { NextFunction, Request, Response } from 'express';
import { HttpError } from '../../shared/http-error.js';
import { parse } from '../../shared/validate.js';
import { toActor } from '../auth/auth.actor.js';
import { getCurrentUser } from '../auth/auth.middleware.js';
import {
  getMyNotifications,
  getPreferences,
  readAllNotifications,
  readNotification,
  updatePreferences,
} from './notifications.service.js';
import { updateNotificationPreferencesSchema } from './notifications.validation.js';

function notificationId(req: Request): string {
  const id = req.params.id;
  if (!id) {
    throw new HttpError(400, 'VALIDATION_ERROR', 'A notification id is required');
  }
  return id;
}

export async function listNotificationsHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const actor = toActor(getCurrentUser(req));
    const data = await getMyNotifications(actor);
    res.status(200).json({ success: true, data });
  } catch (error) {
    next(error);
  }
}

export async function patchNotificationHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const actor = toActor(getCurrentUser(req));
    await readNotification(actor, notificationId(req));
    res.status(204).send();
  } catch (error) {
    next(error);
  }
}

export async function getPreferencesHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const actor = toActor(getCurrentUser(req));
    const data = await getPreferences(actor);
    res.status(200).json({ success: true, data });
  } catch (error) {
    next(error);
  }
}

export async function putPreferencesHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const actor = toActor(getCurrentUser(req));
    const input = parse(updateNotificationPreferencesSchema, req.body);
    const data = await updatePreferences(actor, input.emailEnabled);
    res.status(200).json({ success: true, data });
  } catch (error) {
    next(error);
  }
}

export async function patchAllNotificationsHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const actor = toActor(getCurrentUser(req));
    await readAllNotifications(actor);
    res.status(204).send();
  } catch (error) {
    next(error);
  }
}
