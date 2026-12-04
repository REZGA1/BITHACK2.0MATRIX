import { Router } from 'express';
import { requireSession } from '../auth/auth.middleware.js';
import { getStudentOverviewHandler } from './student.controller.js';

export const studentRouter = Router();

studentRouter.get('/student/overview', requireSession, getStudentOverviewHandler);
