import { Router } from 'express';
import { requireSession } from '../auth/auth.middleware.js';
import {
  listNotificationsHandler,
  patchAllNotificationsHandler,
  patchNotificationHandler,
} from './notifications.controller.js';

export const notificationsRouter = Router();

notificationsRouter.get('/notifications/me', requireSession, listNotificationsHandler);
notificationsRouter.post('/notifications/read-all', requireSession, patchAllNotificationsHandler);
notificationsRouter.post('/notifications/:id/read', requireSession, patchNotificationHandler);
