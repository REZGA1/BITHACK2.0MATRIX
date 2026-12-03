import { Router } from 'express';
import { requireSession } from '../auth/auth.middleware.js';
import {
  getAttendanceSheet,
  getMyAttendanceHandler,
  getStatsHandler,
  putAttendanceSheet,
} from './attendance.controller.js';

export const attendanceRouter = Router();

attendanceRouter.get('/attendance/me', requireSession, getMyAttendanceHandler);
attendanceRouter.get('/attendance/stats', requireSession, getStatsHandler);

attendanceRouter.get('/sessions/:id/attendance', requireSession, getAttendanceSheet);
attendanceRouter.put('/sessions/:id/attendance', requireSession, putAttendanceSheet);
