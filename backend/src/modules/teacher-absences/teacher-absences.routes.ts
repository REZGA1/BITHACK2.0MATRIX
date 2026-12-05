import express, { Router } from 'express';
import { requireSession } from '../auth/auth.middleware.js';
import {
  downloadAttachmentHandler,
  getAbsenceHandler,
  listDepartmentAbsencesHandler,
  listMyAbsencesHandler,
  postAttachmentHandler,
  postDecisionHandler,
  postDeclarationHandler,
  postRegularizationHandler,
} from './teacher-absences.controller.js';

export const teacherAbsencesRouter = Router();

// A2 — teacher declares absences and follows their own history.
teacherAbsencesRouter.post('/teacher-absences', requireSession, postDeclarationHandler);
teacherAbsencesRouter.get('/teacher-absences/me', requireSession, listMyAbsencesHandler);
teacherAbsencesRouter.get('/teacher-absences/:id', requireSession, getAbsenceHandler);
teacherAbsencesRouter.post(
  '/teacher-absences/:id/regularize',
  requireSession,
  postRegularizationHandler,
);

// Optional private attachment (raw body, no multipart dependency).
teacherAbsencesRouter.post(
  '/teacher-absences/:id/attachment',
  requireSession,
  express.raw({ type: () => true, limit: '10mb' }),
  postAttachmentHandler,
);
teacherAbsencesRouter.get(
  '/teacher-absences/:id/attachment',
  requireSession,
  downloadAttachmentHandler,
);

// Shared N1 support used by the department workflow (no N1 UI in this phase).
teacherAbsencesRouter.get('/teacher-absences', requireSession, listDepartmentAbsencesHandler);
teacherAbsencesRouter.post('/teacher-absences/:id/decision', requireSession, postDecisionHandler);
