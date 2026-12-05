import { Router } from 'express';
import { requireRole, requireSession } from '../auth/auth.middleware.js';
import { listDepartments, postDepartment, postGroup } from './departments.controller.js';

export const departmentsRouter = Router();

departmentsRouter.get(
  '/departments',
  requireSession,
  requireRole('DOYEN', 'CHEF_DE_DEPARTEMENT', 'RECTORAT'),
  listDepartments,
);

departmentsRouter.post('/departments', requireSession, requireRole('DOYEN'), postDepartment);

departmentsRouter.post(
  '/departments/:id/groups',
  requireSession,
  requireRole('DOYEN', 'CHEF_DE_DEPARTEMENT'),
  postGroup,
);
