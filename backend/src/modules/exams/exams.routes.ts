import { Router } from 'express';
import { requireSession } from '../auth/auth.middleware.js';
import {
  deleteExamHandler,
  listManagedExamsHandler,
  listMyExamsHandler,
  listMyTeacherExamsHandler,
  postExamHandler,
  proposeExamResourcesHandler,
  publishExamHandler,
  putExamHandler,
} from './exams.controller.js';

export const examsRouter = Router();

examsRouter.get('/exams/me', requireSession, listMyExamsHandler);
examsRouter.get('/exams/teacher/me', requireSession, listMyTeacherExamsHandler);

// E-09 — Chef de département / Doyen scheduling.
examsRouter.get('/exams/manage', requireSession, listManagedExamsHandler);
examsRouter.get('/exams/proposals', requireSession, proposeExamResourcesHandler);
examsRouter.post('/exams', requireSession, postExamHandler);
examsRouter.put('/exams/:id', requireSession, putExamHandler);
examsRouter.delete('/exams/:id', requireSession, deleteExamHandler);
examsRouter.post('/exams/:id/publish', requireSession, publishExamHandler);
