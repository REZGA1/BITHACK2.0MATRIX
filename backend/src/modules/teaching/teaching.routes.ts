import { Router } from 'express';
import { requireSession } from '../auth/auth.middleware.js';
import {
  closeCampaignHandler,
  getCampaignAdminHandler,
  getCampaignHandler,
  getEligibleTeachersHandler,
  getMyAssignmentsHandler,
  getMyTeachingOverviewHandler,
  getSettingsHandler,
  listCampaignsHandler,
  patchAssignmentHandler,
  patchSettingsHandler,
  postAssignmentHandler,
  postCampaignHandler,
  postProposalHandler,
  postRemindersHandler,
  postValidateCampaignHandler,
  putPreferenceHandler,
} from './teaching.controller.js';

export const teachingRouter = Router();

// A2 — own teaching data.
teachingRouter.get('/teaching/overview/me', requireSession, getMyTeachingOverviewHandler);
teachingRouter.get('/teaching/assignments/me', requireSession, getMyAssignmentsHandler);
teachingRouter.get('/teaching/eligible-teachers', requireSession, getEligibleTeachersHandler);
teachingRouter.get('/teaching/campaigns/:id', requireSession, getCampaignHandler);
teachingRouter.put('/teaching/campaigns/:id/preference', requireSession, putPreferenceHandler);

// N1 — vœux and charges workflow (V-01 → V-06).
teachingRouter.get('/teaching/campaigns', requireSession, listCampaignsHandler);
teachingRouter.post('/teaching/campaigns', requireSession, postCampaignHandler);
teachingRouter.get('/teaching/campaigns/:id/admin', requireSession, getCampaignAdminHandler);
teachingRouter.post('/teaching/campaigns/:id/close', requireSession, closeCampaignHandler);
teachingRouter.post('/teaching/campaigns/:id/proposal', requireSession, postProposalHandler);
teachingRouter.post(
  '/teaching/campaigns/:id/validate',
  requireSession,
  postValidateCampaignHandler,
);
teachingRouter.post('/teaching/reminders', requireSession, postRemindersHandler);
teachingRouter.post('/teaching/assignments', requireSession, postAssignmentHandler);
teachingRouter.patch('/teaching/assignments/:id', requireSession, patchAssignmentHandler);
teachingRouter.get('/teaching/settings', requireSession, getSettingsHandler);
teachingRouter.patch('/teaching/settings', requireSession, patchSettingsHandler);
