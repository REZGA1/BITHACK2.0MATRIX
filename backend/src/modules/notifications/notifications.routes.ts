import { Router } from 'express';
import { requireSession } from '../auth/auth.middleware.js';
import {
  getPreferencesHandler,
  listNotificationsHandler,
  patchAllNotificationsHandler,
  patchNotificationHandler,
  putPreferencesHandler,
} from './notifications.controller.js';

export const notificationsRouter = Router();

notificationsRouter.get('/notifications/me', requireSession, listNotificationsHandler);
notificationsRouter.get('/notifications/preferences', requireSession, getPreferencesHandler);
notificationsRouter.put('/notifications/preferences', requireSession, putPreferencesHandler);
notificationsRouter.post('/notifications/read-all', requireSession, patchAllNotificationsHandler);
notificationsRouter.post('/notifications/:id/read', requireSession, patchNotificationHandler);
