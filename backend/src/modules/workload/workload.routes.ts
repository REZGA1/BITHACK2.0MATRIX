import { Router } from 'express';
import { requireSession } from '../auth/auth.middleware.js';
import {
  closeCampaignHandler,
  createAllocationHandler,
  createCampaignHandler,
  createNeedHandler,
  getAllocationsHandler,
  getCampaignDashboardHandler,
  getCampaignsHandler,
  getDepartmentTeachersHandler,
  getMyPreferencesHandler,
  getNeedsHandler,
  getPreferencesHandler,
  getWorkloadSettingsHandler,
  saveMyPreferencesHandler,
  saveTeacherProfileHandler,
  saveWorkloadSettingsHandler,
  validateAllocationsHandler,
} from './workload.controller.js';

export const workloadRouter = Router();

workloadRouter.use(requireSession);

workloadRouter.get('/workload/campaigns', getCampaignsHandler);
workloadRouter.post('/workload/campaigns', createCampaignHandler);

workloadRouter.post(
  '/workload/campaigns/:id/close',
  closeCampaignHandler,
);

workloadRouter.get(
  '/workload/campaigns/:id/dashboard',
  getCampaignDashboardHandler,
);

workloadRouter.get('/workload/campaigns/:id/needs', getNeedsHandler);
workloadRouter.post('/workload/campaigns/:id/needs', createNeedHandler);

workloadRouter.get(
  '/workload/campaigns/:id/preferences',
  getPreferencesHandler,
);

workloadRouter.get(
  '/workload/campaigns/:id/my-preferences',
  getMyPreferencesHandler,
);

workloadRouter.post(
  '/workload/campaigns/:id/preferences',
  saveMyPreferencesHandler,
);

workloadRouter.get(
  '/workload/campaigns/:id/allocations',
  getAllocationsHandler,
);

workloadRouter.post(
  '/workload/campaigns/:id/allocations',
  createAllocationHandler,
);

workloadRouter.post(
  '/workload/campaigns/:id/validate',
  validateAllocationsHandler,
);

workloadRouter.get('/workload/settings', getWorkloadSettingsHandler);
workloadRouter.put('/workload/settings', saveWorkloadSettingsHandler);

workloadRouter.get('/workload/teachers', getDepartmentTeachersHandler);
workloadRouter.put('/workload/teachers/profile', saveTeacherProfileHandler);