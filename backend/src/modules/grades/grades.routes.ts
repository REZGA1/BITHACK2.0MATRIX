import { Router } from 'express';
import { requireSession } from '../auth/auth.middleware.js';
import { getGradesHandler, getMyGradesHandler } from './grades.controller.js';

export const gradesRouter = Router();

// Read-only mirror of PROGRES. There are intentionally no POST/PATCH/DELETE
// routes for grades in this module.
gradesRouter.get('/grades/me', requireSession, getMyGradesHandler);
gradesRouter.get('/grades', requireSession, getGradesHandler);
