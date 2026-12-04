import { Router } from 'express';
import { requireSession } from '../auth/auth.middleware.js';
import { listMyExamsHandler } from './exams.controller.js';

export const examsRouter = Router();

examsRouter.get('/exams/me', requireSession, listMyExamsHandler);
