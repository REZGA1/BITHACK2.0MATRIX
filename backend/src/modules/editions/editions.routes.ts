import { Router } from 'express';
import { requireSession } from '../auth/auth.middleware.js';
import {
  getSpecialtyEmdPdfHandler,
  getSpecialtyTimetablePdfHandler,
} from './editions.controller.js';

export const editionsRouter = Router();

// M5 / D-01 / D-02. Role and department scope are enforced in the service.
editionsRouter.get('/editions/timetable.pdf', requireSession, getSpecialtyTimetablePdfHandler);
editionsRouter.get('/editions/emd.pdf', requireSession, getSpecialtyEmdPdfHandler);
