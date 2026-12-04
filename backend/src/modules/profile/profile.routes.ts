import { Router } from 'express';
import { requireSession } from '../auth/auth.middleware.js';
import { getAvatar, postAvatar } from './profile.controller.js';

export const profileRouter = Router();

profileRouter.get('/profile/avatar', requireSession, getAvatar);

// Kept as an explicit read-only endpoint so clients receive a clear 403
// instead of silently succeeding or getting a generic 404.
profileRouter.post('/profile/avatar', requireSession, postAvatar);
