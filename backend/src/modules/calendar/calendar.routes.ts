import { Router } from 'express';
import { requireRole, requireSession } from '../auth/auth.middleware.js';
import {
  deleteUniversityCalendarEntryHandler,
  getUniversityCalendarHandler,
  postUniversityCalendarEntryHandler,
  putUniversityCalendarEntryHandler,
} from './calendar.controller.js';

export const calendarRouter = Router();

// RG-19 / C-01: every authenticated profile may read the university calendar
// (RBAC ◎). Only the rectorate may write it.
calendarRouter.get('/calendar/entries', requireSession, getUniversityCalendarHandler);
calendarRouter.post(
  '/calendar/entries',
  requireSession,
  requireRole('RECTORAT'),
  postUniversityCalendarEntryHandler,
);
calendarRouter.put(
  '/calendar/entries/:id',
  requireSession,
  requireRole('RECTORAT'),
  putUniversityCalendarEntryHandler,
);
calendarRouter.delete(
  '/calendar/entries/:id',
  requireSession,
  requireRole('RECTORAT'),
  deleteUniversityCalendarEntryHandler,
);
