import { Router } from 'express';
import { requireSession } from '../auth/auth.middleware.js';
import {
  deleteExamHandler,
  listDepartmentExamsHandler,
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
// D-02: A3 read-only published EMD planning of its department.
examsRouter.get('/exams/department', requireSession, listDepartmentExamsHandler);

// E-09 — Chef de département / Doyen scheduling.
examsRouter.get('/exams/manage', requireSession, listManagedExamsHandler);
examsRouter.get('/exams/proposals', requireSession, proposeExamResourcesHandler);
examsRouter.post('/exams', requireSession, postExamHandler);
examsRouter.put('/exams/:id', requireSession, putExamHandler);
examsRouter.delete('/exams/:id', requireSession, deleteExamHandler);
examsRouter.post('/exams/:id/publish', requireSession, publishExamHandler);
