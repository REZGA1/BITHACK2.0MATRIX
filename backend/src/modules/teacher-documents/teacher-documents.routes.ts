import { Router } from 'express';
import { requireSession } from '../auth/auth.middleware.js';
import { getTimetablePdfHandler, getWorkloadPdfHandler } from './teacher-documents.controller.js';

export const teacherDocumentsRouter = Router();

// D-03 / D-05: the authenticated teacher's own documents only.
teacherDocumentsRouter.get(
  '/teacher-documents/timetable.pdf',
  requireSession,
  getTimetablePdfHandler,
);
teacherDocumentsRouter.get(
  '/teacher-documents/workload.pdf',
  requireSession,
  getWorkloadPdfHandler,
);
