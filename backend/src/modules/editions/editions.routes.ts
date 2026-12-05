import { Router } from 'express';
import { requireSession } from '../auth/auth.middleware.js';
import {
  getEditionTeachersHandler,
  getSpecialtyEmdPdfHandler,
  getSpecialtyTimetablePdfHandler,
  getTeacherTimetablePdfHandler,
  getTeacherWorkloadPdfHandler,
} from './editions.controller.js';

export const editionsRouter = Router();

// M5 / D-01 / D-02. Role and department scope are enforced in the service.
editionsRouter.get('/editions/timetable.pdf', requireSession, getSpecialtyTimetablePdfHandler);
editionsRouter.get('/editions/emd.pdf', requireSession, getSpecialtyEmdPdfHandler);
// M5 / D-03 / D-05 teacher selector, scoped like the documents themselves.
editionsRouter.get('/editions/teachers', requireSession, getEditionTeachersHandler);
// M5 / D-03 / D-05, printable by N1/N2/N3 for one teacher.
editionsRouter.get(
  '/editions/teacher-timetable.pdf',
  requireSession,
  getTeacherTimetablePdfHandler,
);
editionsRouter.get('/editions/teacher-workload.pdf', requireSession, getTeacherWorkloadPdfHandler);
