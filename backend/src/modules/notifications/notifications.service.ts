import { HttpError } from '../../shared/http-error.js';
import { isEmailConfigured } from '../../shared/email.js';
import type { Actor } from '../auth/auth.actor.js';
import {
  listNotifications,
  markAllNotificationsRead,
  markNotificationRead,
  unreadNotificationCount,
} from './notifications.repository.js';
import {
  getNotificationPreference,
  setNotificationPreference,
} from './notifications.preferences.js';

export async function getMyNotifications(actor: Actor) {
  const [notifications, unread] = await Promise.all([
    listNotifications(actor.id),
    unreadNotificationCount(actor.id),
  ]);
  return { notifications, unread };
}

export async function readNotification(actor: Actor, id: string): Promise<void> {
  const updated = await markNotificationRead(actor.id, id);
  if (!updated) {
    throw new HttpError(404, 'NOTIFICATION_NOT_FOUND', 'Notification not found');
  }
}

export async function readAllNotifications(actor: Actor): Promise<void> {
  await markAllNotificationsRead(actor.id);
}

export async function getPreferences(actor: Actor) {
  const preference = await getNotificationPreference(actor.id);
  return {
    emailEnabled: preference.emailEnabled,
    emailConfigured: isEmailConfigured(),
    inAppEnabled: true,
  };
}

export async function updatePreferences(actor: Actor, emailEnabled: boolean) {
  await setNotificationPreference(actor.id, emailEnabled);
  return getPreferences(actor);
}
