import { Router } from 'express';
import { requireSession } from '../auth/auth.middleware.js';
import {
  getAvailableRoomsHandler,
  getCalendarHandler,
  getConflictReportHandler,
  getCoursesHandler,
  getIcalHandler,
  getRoomOccupancyHandler,
  getRoomsHandler,
  getTimetableFiltersHandler,
  getTimetableHandler,
  getTimeGridHandler,
  patchCourse,
  patchRoomAssignment,
  patchSession,
  postCancelSession,
  postCourse,
  postMakeup,
  postReplacement,
  postRescheduleSession,
  postRoom,
  postSession,
  postSessionProposalsHandler,
  publishSessionHandler,
  removeSession,
} from './timetable.controller.js';

export const timetableRouter = Router();

timetableRouter.get('/timetable', requireSession, getTimetableHandler);
timetableRouter.get('/timetable/grid', requireSession, getTimeGridHandler);
timetableRouter.get('/timetable/filters', requireSession, getTimetableFiltersHandler);
// E-05: blocking conflicts before publication (read-only).
timetableRouter.get('/timetable/conflicts', requireSession, getConflictReportHandler);
timetableRouter.get('/timetable/ical', requireSession, getIcalHandler);
timetableRouter.get('/calendar/me', requireSession, getCalendarHandler);

// E-04: conflict resolution proposals (read-only computation).
timetableRouter.post('/sessions/proposals', requireSession, postSessionProposalsHandler);
timetableRouter.post('/sessions', requireSession, postSession);
timetableRouter.post('/sessions/:id/publish', requireSession, publishSessionHandler);
timetableRouter.post('/sessions/:id/reschedule', requireSession, postRescheduleSession);
timetableRouter.post('/sessions/:id/absence', requireSession, postCancelSession);
timetableRouter.post('/sessions/:id/replacement', requireSession, postReplacement);
timetableRouter.post('/sessions/:id/makeup', requireSession, postMakeup);
timetableRouter.patch('/sessions/:id', requireSession, patchSession);
timetableRouter.delete('/sessions/:id', requireSession, removeSession);

timetableRouter.get('/rooms', requireSession, getRoomsHandler);
// RG-07 / RG-21: available rooms for a slot, debt students included.
timetableRouter.get('/rooms/available', requireSession, getAvailableRoomsHandler);
timetableRouter.post('/rooms', requireSession, postRoom);
timetableRouter.patch('/rooms/:id/assignment', requireSession, patchRoomAssignment);
timetableRouter.get('/rooms/:id/occupancy', requireSession, getRoomOccupancyHandler);

timetableRouter.get('/courses', requireSession, getCoursesHandler);
timetableRouter.post('/courses', requireSession, postCourse);
timetableRouter.patch('/courses/:id', requireSession, patchCourse);
