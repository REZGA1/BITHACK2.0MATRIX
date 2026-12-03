import { toNodeHandler } from 'better-auth/node';
import { auth } from './auth.service.js';

// Better Auth owns every /api/auth/* endpoint (sign-in, sign-out, session...).
export const authHandler = toNodeHandler(auth);
