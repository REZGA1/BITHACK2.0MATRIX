import { Router } from 'express';
import { requireSession } from '../auth/auth.middleware.js';
import {
  getAttendancePdf,
  getAttendanceSheet,
  getMyAbsenceRateHandler,
  getMyAttendanceHandler,
  getStatsHandler,
  postCloseAttendance,
  postQrScan,
  postQrToken,
  postSyncAttendance,
  putAttendanceSheet,
} from './attendance.controller.js';

export const attendanceRouter = Router();

attendanceRouter.get('/attendance/me', requireSession, getMyAttendanceHandler);
attendanceRouter.get('/attendance/stats', requireSession, getStatsHandler);
attendanceRouter.get('/attendance/absence-rate', requireSession, getMyAbsenceRateHandler);
attendanceRouter.post('/attendance/qr/scan', requireSession, postQrScan);

attendanceRouter.post('/sessions/:id/attendance/qr', requireSession, postQrToken);
attendanceRouter.post('/sessions/:id/attendance/close', requireSession, postCloseAttendance);
attendanceRouter.post('/sessions/:id/attendance/sync', requireSession, postSyncAttendance);
attendanceRouter.get('/sessions/:id/attendance/pdf', requireSession, getAttendancePdf);
attendanceRouter.get('/sessions/:id/attendance', requireSession, getAttendanceSheet);
attendanceRouter.put('/sessions/:id/attendance', requireSession, putAttendanceSheet);
