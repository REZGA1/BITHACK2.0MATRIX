import express, { Router } from 'express';
import { requireSession } from '../auth/auth.middleware.js';
import {
  downloadVersionHandler,
  getMaterialsHandler,
  getTeachableHandler,
  getVersionsHandler,
  postMaterial,
  postVersion,
} from './materials.controller.js';

export const materialsRouter = Router();

materialsRouter.get('/materials', requireSession, getMaterialsHandler);
materialsRouter.get('/materials/teachable', requireSession, getTeachableHandler);
materialsRouter.post('/materials', requireSession, postMaterial);

materialsRouter.get('/materials/:id/versions', requireSession, getVersionsHandler);
materialsRouter.post(
  '/materials/:id/versions',
  requireSession,
  express.raw({ type: () => true, limit: '15mb' }),
  postVersion,
);
materialsRouter.get(
  '/materials/:id/versions/:version/download',
  requireSession,
  downloadVersionHandler,
);
