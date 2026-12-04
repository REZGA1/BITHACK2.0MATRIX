import { and, desc, eq, inArray, isNull, sql } from 'drizzle-orm';
import { db } from '../../shared/db.js';
import type { NotificationType } from '../auth/auth.constants.js';
import { user } from '../auth/auth.schema.js';
import { deliverNotifications } from './notifications.delivery.js';
import { appNotification } from './notifications.schema.js';

export type NotificationRow = {
  id: string;
  type: NotificationType;
  title: string;
  message: string;
  relatedEntityId: string | null;
  readAt: Date | null;
  createdAt: Date;
};

export async function listNotifications(userId: string): Promise<NotificationRow[]> {
  return db
    .select({
      id: appNotification.id,
      type: appNotification.type,
      title: appNotification.title,
      message: appNotification.message,
      relatedEntityId: appNotification.relatedEntityId,
      readAt: appNotification.readAt,
      createdAt: appNotification.createdAt,
    })
    .from(appNotification)
    .where(eq(appNotification.userId, userId))
    .orderBy(desc(appNotification.createdAt))
    .limit(100);
}

const notificationSelection = {
  id: appNotification.id,
  userId: appNotification.userId,
  type: appNotification.type,
  title: appNotification.title,
  message: appNotification.message,
  relatedEntityId: appNotification.relatedEntityId,
  readAt: appNotification.readAt,
  createdAt: appNotification.createdAt,
};

export async function createNotification(input: {
  userId: string;
  type: NotificationType;
  title: string;
  message: string;
  relatedEntityId?: string | null;
}): Promise<NotificationRow> {
  const rows = await db
    .insert(appNotification)
    .values({
      userId: input.userId,
      type: input.type,
      title: input.title,
      message: input.message,
      relatedEntityId: input.relatedEntityId ?? null,
    })
    .returning(notificationSelection);
  deliverNotifications(rows);
  return rows[0]!;
}

export async function createNotificationsForUsers(
  userIds: string[],
  input: {
    type: NotificationType;
    title: string;
    message: string;
    relatedEntityId?: string | null;
  },
): Promise<NotificationRow[]> {
  const unique = [...new Set(userIds)];
  if (unique.length === 0) {
    return [];
  }

  const rows = await db
    .insert(appNotification)
    .values(
      unique.map((userId) => ({
        userId,
        type: input.type,
        title: input.title,
        message: input.message,
        relatedEntityId: input.relatedEntityId ?? null,
      })),
    )
    .returning(notificationSelection);
  deliverNotifications(rows);
  return rows;
}

export async function markNotificationRead(userId: string, id: string): Promise<boolean> {
  const rows = await db
    .update(appNotification)
    .set({ readAt: new Date() })
    .where(and(eq(appNotification.id, id), eq(appNotification.userId, userId)))
    .returning({ id: appNotification.id });
  return rows.length > 0;
}

export async function markAllNotificationsRead(userId: string): Promise<void> {
  await db
    .update(appNotification)
    .set({ readAt: new Date() })
    .where(and(eq(appNotification.userId, userId), isNull(appNotification.readAt)));
}

export async function unreadNotificationCount(userId: string): Promise<number> {
  const rows = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(appNotification)
    .where(and(eq(appNotification.userId, userId), isNull(appNotification.readAt)));
  return rows[0]?.count ?? 0;
}

export async function listActiveStudentsInGroup(groupId: string): Promise<string[]> {
  const rows = await db
    .select({ id: user.id })
    .from(user)
    .where(and(eq(user.groupId, groupId), eq(user.role, 'STUDENT'), eq(user.status, 'ACTIVE')));
  return rows.map((row) => row.id);
}

export async function listChefsForDepartment(departmentId: string): Promise<string[]> {
  const rows = await db
    .select({ id: user.id })
    .from(user)
    .where(
      and(
        eq(user.departmentId, departmentId),
        eq(user.role, 'CHEF_DE_DEPARTEMENT'),
        eq(user.status, 'ACTIVE'),
      ),
    );
  return rows.map((row) => row.id);
}

export async function listStudentsByIds(ids: string[]): Promise<string[]> {
  if (ids.length === 0) {
    return [];
  }
  const rows = await db
    .select({ id: user.id })
    .from(user)
    .where(and(inArray(user.id, ids), eq(user.role, 'STUDENT')));
  return rows.map((row) => row.id);
}
