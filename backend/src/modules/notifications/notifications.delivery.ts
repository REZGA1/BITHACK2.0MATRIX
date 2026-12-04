import type { NotificationType } from '../auth/auth.constants.js';
import { isEmailConfigured, sendEmail } from '../../shared/email.js';
import { publishToUser } from '../realtime/notification-hub.js';
import { findNotificationEmail, getNotificationPreference } from './notifications.preferences.js';

export type DeliveredNotification = {
  id: string;
  userId: string;
  type: NotificationType;
  title: string;
  message: string;
  relatedEntityId: string | null;
  readAt: Date | null;
  createdAt: Date;
};

// The database row is the source of truth. Real-time delivery and e-mail are
// best-effort side channels; a delivery failure must never fail the write.
export function deliverNotifications(rows: DeliveredNotification[]): void {
  for (const row of rows) {
    publishToUser(row.userId, {
      type: 'notification',
      notification: {
        id: row.id,
        type: row.type,
        title: row.title,
        message: row.message,
        relatedEntityId: row.relatedEntityId,
        readAt: row.readAt,
        createdAt: row.createdAt,
      },
    });

    if (!isEmailConfigured()) {
      continue;
    }

    void (async () => {
      try {
        const preference = await getNotificationPreference(row.userId);
        if (!preference.emailEnabled) {
          return;
        }
        const email = await findNotificationEmail(row.userId);
        if (!email || email.endsWith('@students.local')) {
          return;
        }
        await sendEmail({
          to: email,
          subject: row.title,
          text: row.message,
        });
      } catch (error) {
        console.warn('E-mail notification failed:', error instanceof Error ? error.message : error);
      }
    })();
  }
}
