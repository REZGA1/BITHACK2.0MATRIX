import { eq } from 'drizzle-orm';
import { db } from '../../shared/db.js';
import { user } from '../auth/auth.schema.js';
import { notificationPreference } from './notifications.schema.js';

export type NotificationPreference = {
  userId: string;
  emailEnabled: boolean;
  contactEmail: string | null;
  updatedAt: Date;
};

// Student accounts use `matricule@students.local` as the Better Auth login
// identity. That alias must never be used as a real delivery address.
const INTERNAL_STUDENT_DOMAIN = '@students.local';

export function deliverableAccountEmail(accountEmail: string | null): string | null {
  if (!accountEmail || accountEmail.toLowerCase().endsWith(INTERNAL_STUDENT_DOMAIN)) {
    return null;
  }
  return accountEmail;
}

export async function getNotificationPreference(userId: string): Promise<NotificationPreference> {
  const rows = await db
    .select()
    .from(notificationPreference)
    .where(eq(notificationPreference.userId, userId))
    .limit(1);
  return (
    rows[0] ?? {
      userId,
      emailEnabled: false,
      contactEmail: null,
      updatedAt: new Date(),
    }
  );
}

export async function setNotificationPreference(
  userId: string,
  input: { emailEnabled: boolean; contactEmail: string | null },
): Promise<void> {
  await db
    .insert(notificationPreference)
    .values({
      userId,
      emailEnabled: input.emailEnabled,
      contactEmail: input.contactEmail,
    })
    .onConflictDoUpdate({
      target: notificationPreference.userId,
      set: {
        emailEnabled: input.emailEnabled,
        contactEmail: input.contactEmail,
        updatedAt: new Date(),
      },
    });
}

export async function findAccountEmail(userId: string): Promise<string | null> {
  const rows = await db
    .select({ email: user.email })
    .from(user)
    .where(eq(user.id, userId))
    .limit(1);
  return rows[0]?.email ?? null;
}

// Effective delivery address: the student-declared contact address first, then
// the account e-mail for staff/teachers. Returns null when nothing deliverable
// exists (a student who has not declared an address yet).
export async function findNotificationEmail(userId: string): Promise<string | null> {
  const [preference, accountEmail] = await Promise.all([
    getNotificationPreference(userId),
    findAccountEmail(userId),
  ]);
  return preference.contactEmail ?? deliverableAccountEmail(accountEmail);
}
