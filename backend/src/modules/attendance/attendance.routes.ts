import { Router } from 'express';
import { requireSession } from '../auth/auth.middleware.js';
import {
  getAttendanceSheet,
  getMyAbsenceRateHandler,
  getMyAttendanceHandler,
  getStatsHandler,
  postCloseAttendance,
  postQrScan,
  postQrToken,
  putAttendanceSheet,
} from './attendance.controller.js';

export const attendanceRouter = Router();

attendanceRouter.get('/attendance/me', requireSession, getMyAttendanceHandler);
attendanceRouter.get('/attendance/stats', requireSession, getStatsHandler);
attendanceRouter.get('/attendance/absence-rate', requireSession, getMyAbsenceRateHandler);
attendanceRouter.post('/attendance/qr/scan', requireSession, postQrScan);

attendanceRouter.post('/sessions/:id/attendance/qr', requireSession, postQrToken);
attendanceRouter.post('/sessions/:id/attendance/close', requireSession, postCloseAttendance);
attendanceRouter.get('/sessions/:id/attendance', requireSession, getAttendanceSheet);
attendanceRouter.put('/sessions/:id/attendance', requireSession, putAttendanceSheet);
