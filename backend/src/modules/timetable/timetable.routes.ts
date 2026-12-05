import { Router } from 'express';
import { requireSession } from '../auth/auth.middleware.js';
import {
  getTeacherAbsencesHandler,
  postTeacherAbsenceHandler,
} from './teacher-absence.controller.js';
import {
  getCoursesHandler,
  getRoomsHandler,
  getTimetableHandler,
  patchSession,
  postCourse,
  postRoom,
  postSession,
  publishSessionHandler,
  removeSession,
} from './timetable.controller.js';

export const timetableRouter = Router();

timetableRouter.get('/teacher-absences', requireSession, getTeacherAbsencesHandler);
timetableRouter.post('/teacher-absences', requireSession, postTeacherAbsenceHandler);

timetableRouter.get('/timetable', requireSession, getTimetableHandler);

timetableRouter.post('/sessions', requireSession, postSession);
timetableRouter.post('/sessions/:id/publish', requireSession, publishSessionHandler);
timetableRouter.patch('/sessions/:id', requireSession, patchSession);
timetableRouter.delete('/sessions/:id', requireSession, removeSession);

timetableRouter.get('/rooms', requireSession, getRoomsHandler);
timetableRouter.post('/rooms', requireSession, postRoom);

timetableRouter.get('/courses', requireSession, getCoursesHandler);
timetableRouter.post('/courses', requireSession, postCourse);
