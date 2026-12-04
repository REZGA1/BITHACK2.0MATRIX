import express, { Router } from 'express';
import { requireSession } from '../auth/auth.middleware.js';
import {
  downloadJustificationHandler,
  listJustificationsHandler,
  listMyJustificationsHandler,
  patchJustification,
  postJustification,
} from './justifications.controller.js';

export const justificationsRouter = Router();

// Students submit a file for one of their own absences. The raw body pattern
// avoids adding a multipart dependency, like course materials.
justificationsRouter.post(
  '/absences/:attendanceId/justification',
  requireSession,
  express.raw({ type: () => true, limit: '10mb' }),
  postJustification,
);

// The Student's own justification history (status and decision).
justificationsRouter.get('/justifications/me', requireSession, listMyJustificationsHandler);

// N1 (Chef de département) and Doyen review queue, scoped server-side.
justificationsRouter.get('/justifications', requireSession, listJustificationsHandler);
justificationsRouter.patch('/justifications/:id', requireSession, patchJustification);
justificationsRouter.get('/justifications/:id/file', requireSession, downloadJustificationHandler);
