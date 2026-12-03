import { Router } from 'express';
import { requireSession } from '../auth/auth.middleware.js';
import {
  getCoursesHandler,
  getRoomsHandler,
  getTimetableHandler,
  patchSession,
  postCourse,
  postRoom,
  postSession,
  removeSession,
} from './timetable.controller.js';

export const timetableRouter = Router();

timetableRouter.get('/timetable', requireSession, getTimetableHandler);

timetableRouter.post('/sessions', requireSession, postSession);
timetableRouter.patch('/sessions/:id', requireSession, patchSession);
timetableRouter.delete('/sessions/:id', requireSession, removeSession);

timetableRouter.get('/rooms', requireSession, getRoomsHandler);
timetableRouter.post('/rooms', requireSession, postRoom);

timetableRouter.get('/courses', requireSession, getCoursesHandler);
timetableRouter.post('/courses', requireSession, postCourse);
