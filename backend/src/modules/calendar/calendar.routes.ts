import { Router } from 'express';
import { requireRole, requireSession } from '../auth/auth.middleware.js';
import {
  deleteUniversityCalendarEntryHandler,
  getUniversityCalendarHandler,
  postUniversityCalendarEntryHandler,
  putUniversityCalendarEntryHandler,
} from './calendar.controller.js';

export const calendarRouter = Router();

calendarRouter.get(
  '/calendar/entries',
  requireSession,
  requireRole('RECTORAT'),
  getUniversityCalendarHandler,
);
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
