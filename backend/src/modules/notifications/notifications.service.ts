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
  deliverableAccountEmail,
  findAccountEmail,
  getNotificationPreference,
  setNotificationPreference,
} from './notifications.preferences.js';
import type { UpdateNotificationPreferencesInput } from './notifications.validation.js';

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
  const [preference, accountEmail] = await Promise.all([
    getNotificationPreference(actor.id),
    findAccountEmail(actor.id),
  ]);
  return {
    emailEnabled: preference.emailEnabled,
    // The address the user actually controls, falling back to the account
    // e-mail for staff/teachers. A student's internal login alias is hidden.
    email: preference.contactEmail ?? deliverableAccountEmail(accountEmail),
    emailConfigured: isEmailConfigured(),
    inAppEnabled: true,
  };
}

export async function updatePreferences(actor: Actor, input: UpdateNotificationPreferencesInput) {
  const [current, accountEmail] = await Promise.all([
    getNotificationPreference(actor.id),
    findAccountEmail(actor.id),
  ]);
  const contactEmail = input.email === undefined ? current.contactEmail : input.email;
  const deliverable = contactEmail ?? deliverableAccountEmail(accountEmail);

  if (input.emailEnabled && !deliverable) {
    throw new HttpError(
      400,
      'EMAIL_REQUIRED',
      'Ajoutez une adresse e-mail avant d’activer les notifications par e-mail.',
    );
  }

  await setNotificationPreference(actor.id, { emailEnabled: input.emailEnabled, contactEmail });
  return getPreferences(actor);
}
