import { Router } from 'express';
import { requireSession } from '../auth/auth.middleware.js';
import {
  closeCampaignHandler,
  getCampaignHandler,
  getEligibleTeachersHandler,
  getMyAssignmentsHandler,
  getMyTeachingOverviewHandler,
  listCampaignsHandler,
  patchAssignmentHandler,
  patchSettingsHandler,
  postAssignmentHandler,
  postCampaignHandler,
  postRemindersHandler,
  putPreferenceHandler,
} from './teaching.controller.js';

export const teachingRouter = Router();

// A2 — own teaching data.
teachingRouter.get('/teaching/overview/me', requireSession, getMyTeachingOverviewHandler);
teachingRouter.get('/teaching/assignments/me', requireSession, getMyAssignmentsHandler);
teachingRouter.get('/teaching/eligible-teachers', requireSession, getEligibleTeachersHandler);
teachingRouter.get('/teaching/campaigns/:id', requireSession, getCampaignHandler);
teachingRouter.put('/teaching/campaigns/:id/preference', requireSession, putPreferenceHandler);

// Shared N1 backend support (no N1 UI in this phase), protected by role.
teachingRouter.get('/teaching/campaigns', requireSession, listCampaignsHandler);
teachingRouter.post('/teaching/campaigns', requireSession, postCampaignHandler);
teachingRouter.post('/teaching/campaigns/:id/close', requireSession, closeCampaignHandler);
teachingRouter.post('/teaching/reminders', requireSession, postRemindersHandler);
teachingRouter.post('/teaching/assignments', requireSession, postAssignmentHandler);
teachingRouter.patch('/teaching/assignments/:id', requireSession, patchAssignmentHandler);
teachingRouter.patch('/teaching/settings', requireSession, patchSettingsHandler);
