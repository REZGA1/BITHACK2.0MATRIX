import { Router } from 'express';
import { requireSession } from '../auth/auth.middleware.js';
import { listMyExamsHandler, listMyTeacherExamsHandler } from './exams.controller.js';

export const examsRouter = Router();

examsRouter.get('/exams/me', requireSession, listMyExamsHandler);
examsRouter.get('/exams/teacher/me', requireSession, listMyTeacherExamsHandler);
