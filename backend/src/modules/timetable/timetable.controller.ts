import type { NextFunction, Request, Response } from 'express';
import { HttpError } from '../../shared/http-error.js';
import { parse } from '../../shared/validate.js';
import { toActor } from '../auth/auth.actor.js';
import { getCurrentUser } from '../auth/auth.middleware.js';
import {
  createCourse,
  createRoom,
  createSession,
  deleteSession,
  getCourses,
  getRooms,
  getTimetable,
  publishSession,
  updateCourse,
  updateSession,
} from './timetable.service.js';
import {
  createCourseSchema,
  createRoomSchema,
  createSessionSchema,
  listTimetableQuerySchema,
  updateCourseSchema,
  updateSessionSchema,
} from './timetable.validation.js';

function sessionId(req: Request): string {
  const id = req.params.id;
  if (!id) {
    throw new HttpError(400, 'VALIDATION_ERROR', 'A session id is required');
  }
  return id;
}

export async function getTimetableHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const actor = toActor(getCurrentUser(req));
    const filters = parse(listTimetableQuerySchema, req.query);
    const sessions = await getTimetable(actor, filters);
    res.status(200).json({ success: true, data: { sessions } });
  } catch (error) {
    next(error);
  }
}

export async function postSession(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const actor = toActor(getCurrentUser(req));
    const input = parse(createSessionSchema, req.body);
    const session = await createSession(actor, input);
    res.status(201).json({ success: true, data: { session } });
  } catch (error) {
    next(error);
  }
}

export async function patchSession(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const actor = toActor(getCurrentUser(req));
    const input = parse(updateSessionSchema, req.body);
    const session = await updateSession(actor, sessionId(req), input);
    res.status(200).json({ success: true, data: { session } });
  } catch (error) {
    next(error);
  }
}

export async function publishSessionHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const actor = toActor(getCurrentUser(req));
    const session = await publishSession(actor, sessionId(req));
    res.status(200).json({ success: true, data: { session } });
  } catch (error) {
    next(error);
  }
}

export async function removeSession(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const actor = toActor(getCurrentUser(req));
    await deleteSession(actor, sessionId(req));
    res.status(204).send();
  } catch (error) {
    next(error);
  }
}

export async function getRoomsHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const actor = toActor(getCurrentUser(req));
    const rooms = await getRooms(actor);
    res.status(200).json({ success: true, data: { rooms } });
  } catch (error) {
    next(error);
  }
}

export async function postRoom(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const actor = toActor(getCurrentUser(req));
    const input = parse(createRoomSchema, req.body);
    const room = await createRoom(actor, input);
    res.status(201).json({ success: true, data: { room } });
  } catch (error) {
    next(error);
  }
}

export async function getCoursesHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const actor = toActor(getCurrentUser(req));
    const courses = await getCourses(actor);
    res.status(200).json({ success: true, data: { courses } });
  } catch (error) {
    next(error);
  }
}

export async function postCourse(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const actor = toActor(getCurrentUser(req));
    const input = parse(createCourseSchema, req.body);
    const course = await createCourse(actor, input);
    res.status(201).json({ success: true, data: { course } });
  } catch (error) {
    next(error);
  }
}

export async function patchCourse(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const actor = toActor(getCurrentUser(req));
    const input = parse(updateCourseSchema, req.body);
    const id = req.params.id;
    if (!id) {
      throw new HttpError(400, 'VALIDATION_ERROR', 'A course id is required');
    }
    const course = await updateCourse(actor, id, input);
    res.status(200).json({ success: true, data: { course } });
  } catch (error) {
    next(error);
  }
}
