import { Router } from 'express';
import { toNodeHandler } from 'better-auth/node';
import { getMe } from './auth.controller.js';
import { requireSession } from './auth.middleware.js';
import { auth } from './auth.service.js';

// Better Auth owns every /api/auth/* endpoint (sign-in, sign-out, session...).
export const authHandler = toNodeHandler(auth);

// App-level auth routes. Kept outside /api/auth/* so Better Auth's catch-all
// never shadows them.
export const authRouter = Router();

authRouter.get('/me', requireSession, getMe);
