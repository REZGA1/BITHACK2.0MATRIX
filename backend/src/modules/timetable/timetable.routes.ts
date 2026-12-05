import { Router } from 'express';
import { requireSession } from '../auth/auth.middleware.js';
import {
  getCalendarHandler,
  getCoursesHandler,
  getIcalHandler,
  getRoomsHandler,
  getTimetableHandler,
  getTimeGridHandler,
  patchCourse,
  patchSession,
  postCancelSession,
  postCourse,
  postMakeup,
  postReplacement,
  postRescheduleSession,
  postRoom,
  postSession,
  publishSessionHandler,
  removeSession,
} from './timetable.controller.js';

export const timetableRouter = Router();

timetableRouter.get('/timetable', requireSession, getTimetableHandler);
timetableRouter.get('/timetable/grid', requireSession, getTimeGridHandler);
timetableRouter.get('/timetable/ical', requireSession, getIcalHandler);
timetableRouter.get('/calendar/me', requireSession, getCalendarHandler);

timetableRouter.post('/sessions', requireSession, postSession);
timetableRouter.post('/sessions/:id/publish', requireSession, publishSessionHandler);
timetableRouter.post('/sessions/:id/reschedule', requireSession, postRescheduleSession);
timetableRouter.post('/sessions/:id/absence', requireSession, postCancelSession);
timetableRouter.post('/sessions/:id/replacement', requireSession, postReplacement);
timetableRouter.post('/sessions/:id/makeup', requireSession, postMakeup);
timetableRouter.patch('/sessions/:id', requireSession, patchSession);
timetableRouter.delete('/sessions/:id', requireSession, removeSession);

timetableRouter.get('/rooms', requireSession, getRoomsHandler);
timetableRouter.post('/rooms', requireSession, postRoom);

timetableRouter.get('/courses', requireSession, getCoursesHandler);
timetableRouter.post('/courses', requireSession, postCourse);
timetableRouter.patch('/courses/:id', requireSession, patchCourse);
