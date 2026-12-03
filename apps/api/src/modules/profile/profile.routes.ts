import express, { Router } from 'express';
import { requireSession } from '../auth/auth.middleware.js';
import { getAvatar, postAvatar } from './profile.controller.js';

export const profileRouter = Router();

profileRouter.get('/profile/avatar', requireSession, getAvatar);

profileRouter.post(
  '/profile/avatar',
  requireSession,
  express.raw({
    type: ['image/jpeg', 'image/png', 'image/webp'],
    limit: '2mb',
  }),
  postAvatar,
);
