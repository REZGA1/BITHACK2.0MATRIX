import { Router } from 'express';
import { requireRole, requireSession } from '../auth/auth.middleware.js';
import {
  approveTeacherAccount,
  deleteUser,
  getMe,
  getUsers,
  patchUser,
  postUser,
} from './users.controller.js';

export const usersRouter = Router();

usersRouter.get('/me', requireSession, getMe);

usersRouter.get('/users', requireSession, requireRole('DOYEN', 'CHEF_DE_DEPARTEMENT'), getUsers);

usersRouter.post('/users', requireSession, requireRole('DOYEN', 'CHEF_DE_DEPARTEMENT'), postUser);

usersRouter.patch(
  '/users/:id',
  requireSession,
  requireRole('DOYEN', 'CHEF_DE_DEPARTEMENT'),
  patchUser,
);

usersRouter.delete(
  '/users/:id',
  requireSession,
  requireRole('DOYEN', 'CHEF_DE_DEPARTEMENT'),
  deleteUser,
);

usersRouter.post('/users/:id/approve', requireSession, requireRole('DOYEN'), approveTeacherAccount);
