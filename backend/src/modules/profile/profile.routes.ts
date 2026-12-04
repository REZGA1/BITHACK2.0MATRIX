import express, { Router } from 'express';
import { requireSession } from '../auth/auth.middleware.js';
import { getAvatar, postAvatar } from './profile.controller.js';
import { MAX_AVATAR_BYTES } from './profile.service.js';

export const profileRouter = Router();

profileRouter.get('/profile/avatar', requireSession, getAvatar);

profileRouter.post(
  '/profile/avatar',
  requireSession,
  express.raw({
    type: ['image/jpeg', 'image/png', 'image/webp'],
    limit: MAX_AVATAR_BYTES,
  }),
  postAvatar,
);
