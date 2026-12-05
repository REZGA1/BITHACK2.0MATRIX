import { Router } from 'express';
import { requireRole, requireSession } from '../auth/auth.middleware.js';
import { getDashboardHandler } from './dashboard.controller.js';

export const dashboardRouter = Router();

dashboardRouter.get(
  '/dashboard',
  requireSession,
  requireRole('CHEF_DE_DEPARTEMENT', 'DOYEN', 'RECTORAT'),
  getDashboardHandler,
);
