import type { NextFunction, Request, Response } from 'express';
import { HttpError } from '../../shared/http-error.js';
import { parse } from '../../shared/validate.js';
import { toActor } from '../auth/auth.actor.js';
import { getCurrentUser } from '../auth/auth.middleware.js';
import {
  assignReplacementTeacher,
  assignRoomToDepartment,
  buildSessionProposals,
  cancelSessionForTeacherAbsence,
  createCourse,
  createMakeupSession,
  createRoom,
  createSession,
  deleteSession,
  getAvailableRooms,
  getConflictReport,
  getCourses,
  getRoomOccupancy,
  getRooms,
  getMyCalendar,
  getMyIcal,
  getSessionTimeGrid,
  getTimetable,
  getTimetableFilters,
  publishSession,
  rescheduleSession,
  updateCourse,
  updateSession,
} from './timetable.service.js';
import {
  assignReplacementSchema,
  availableRoomsQuerySchema,
  cancelSessionSchema,
  conflictReportQuerySchema,
  createCourseSchema,
  createMakeupSchema,
  createRoomSchema,
  createSessionSchema,
  listTimetableQuerySchema,
  rescheduleSessionSchema,
  roomAssignmentSchema,
  roomOccupancyQuerySchema,
  timeGridQuerySchema,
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

function roomId(req: Request): string {
  const id = req.params.id;
  if (!id) {
    throw new HttpError(400, 'VALIDATION_ERROR', 'A room id is required');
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
    const result = await getTimetable(actor, filters);
    res.status(200).json({ success: true, data: result });
  } catch (error) {
    next(error);
  }
}

export async function getTimeGridHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const actor = toActor(getCurrentUser(req));
    const query = parse(timeGridQuerySchema, req.query);
    const grid = await getSessionTimeGrid(actor, query);
    res.status(200).json({ success: true, data: grid });
  } catch (error) {
    next(error);
  }
}

export async function getTimetableFiltersHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const actor = toActor(getCurrentUser(req));
    const filters = await getTimetableFilters(actor);
    res.status(200).json({ success: true, data: filters });
  } catch (error) {
    next(error);
  }
}

export async function postSessionProposalsHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const actor = toActor(getCurrentUser(req));
    const input = parse(createSessionSchema, req.body);
    res.status(200).json({ success: true, data: await buildSessionProposals(actor, input) });
  } catch (error) {
    next(error);
  }
}

export async function postSession(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const actor = toActor(getCurrentUser(req));
    const input = parse(createSessionSchema, req.body);
    const result = await createSession(actor, input);
    res.status(201).json({ success: true, data: result });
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

export async function postRescheduleSession(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const actor = toActor(getCurrentUser(req));
    const input = parse(rescheduleSessionSchema, req.body);
    const session = await rescheduleSession(actor, sessionId(req), input);
    res.status(200).json({ success: true, data: { session } });
  } catch (error) {
    next(error);
  }
}

export async function postCancelSession(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const actor = toActor(getCurrentUser(req));
    const input = parse(cancelSessionSchema, req.body);
    const session = await cancelSessionForTeacherAbsence(actor, sessionId(req), input.reason);
    res.status(200).json({ success: true, data: { session } });
  } catch (error) {
    next(error);
  }
}

export async function postReplacement(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const actor = toActor(getCurrentUser(req));
    const input = parse(assignReplacementSchema, req.body);
    const session = await assignReplacementTeacher(actor, sessionId(req), input.teacherId);
    res.status(200).json({ success: true, data: { session } });
  } catch (error) {
    next(error);
  }
}

export async function postMakeup(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const actor = toActor(getCurrentUser(req));
    const input = parse(createMakeupSchema, req.body);
    const session = await createMakeupSession(actor, sessionId(req), input);
    res.status(201).json({ success: true, data: { session } });
  } catch (error) {
    next(error);
  }
}

export async function getCalendarHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const actor = toActor(getCurrentUser(req));
    const query = parse(listTimetableQuerySchema, req.query);
    const from = query.from ? new Date(query.from) : undefined;
    const to = query.to ? new Date(query.to) : undefined;
    const calendar = await getMyCalendar(actor, { from, to });
    res.status(200).json({ success: true, data: { calendar } });
  } catch (error) {
    next(error);
  }
}

export async function getIcalHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const actor = toActor(getCurrentUser(req));
    const ics = await getMyIcal(actor);
    res.setHeader('Content-Type', 'text/calendar; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="emploi-du-temps.ics"');
    res.setHeader('Cache-Control', 'private, no-store');
    res.status(200).send(ics);
  } catch (error) {
    next(error);
  }
}

export async function getAvailableRoomsHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const actor = toActor(getCurrentUser(req));
    const query = parse(availableRoomsQuerySchema, req.query);
    res.status(200).json({ success: true, data: await getAvailableRooms(actor, query) });
  } catch (error) {
    next(error);
  }
}

export async function getConflictReportHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const actor = toActor(getCurrentUser(req));
    const query = parse(conflictReportQuerySchema, req.query);
    res.status(200).json({ success: true, data: await getConflictReport(actor, query) });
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

export async function patchRoomAssignment(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const actor = toActor(getCurrentUser(req));
    const input = parse(roomAssignmentSchema, req.body);
    const room = await assignRoomToDepartment(actor, roomId(req), input);
    res.status(200).json({ success: true, data: { room } });
  } catch (error) {
    next(error);
  }
}

export async function getRoomOccupancyHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const actor = toActor(getCurrentUser(req));
    const query = parse(roomOccupancyQuerySchema, req.query);
    const occupancy = await getRoomOccupancy(actor, roomId(req), query);
    res.status(200).json({ success: true, data: occupancy });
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
