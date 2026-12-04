import { eq } from 'drizzle-orm';
import { db } from '../../shared/db.js';
import { user } from '../auth/auth.schema.js';
import { notificationPreference } from './notifications.schema.js';

export async function getNotificationPreference(userId: string) {
  const rows = await db
    .select()
    .from(notificationPreference)
    .where(eq(notificationPreference.userId, userId))
    .limit(1);
  return rows[0] ?? { userId, emailEnabled: true, updatedAt: new Date() };
}

export async function setNotificationPreference(
  userId: string,
  emailEnabled: boolean,
): Promise<void> {
  await db
    .insert(notificationPreference)
    .values({ userId, emailEnabled })
    .onConflictDoUpdate({
      target: notificationPreference.userId,
      set: { emailEnabled, updatedAt: new Date() },
    });
}

export async function findNotificationEmail(userId: string): Promise<string | null> {
  const rows = await db
    .select({ email: user.email })
    .from(user)
    .where(eq(user.id, userId))
    .limit(1);
  return rows[0]?.email ?? null;
}
