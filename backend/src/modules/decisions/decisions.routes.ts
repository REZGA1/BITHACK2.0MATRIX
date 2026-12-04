import { Router } from 'express';
import { requireSession } from '../auth/auth.middleware.js';
import {
  downloadDecisionHandler,
  listMyDecisionsHandler,
  verifyDecisionHandler,
} from './decisions.controller.js';

export const decisionsRouter = Router();

// The verification endpoint is public by design: the code is unguessable and
// the response contains no personal data.
decisionsRouter.get('/decisions/verify/:code', verifyDecisionHandler);
decisionsRouter.get('/decisions/me', requireSession, listMyDecisionsHandler);
decisionsRouter.get('/decisions/:id/document', requireSession, downloadDecisionHandler);
