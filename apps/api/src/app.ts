import express, { type Express } from 'express';
import { authHandler, authRouter } from './modules/auth/auth.routes.js';
import { healthRouter } from './modules/health/health.routes.js';
import { profileRouter } from './modules/profile/profile.routes.js';
import { errorHandler } from './shared/error-handler.js';

export function createApp(): Express {
  const app = express();

  // Mount Better Auth BEFORE body-parsing middleware: it reads the raw
  // request stream itself.
  app.all('/api/auth/*', authHandler);

  app.use(express.json());

  app.use('/api', authRouter);
  app.use('/api', profileRouter);

  app.use('/health', healthRouter);

  app.use(errorHandler);

  return app;
}
