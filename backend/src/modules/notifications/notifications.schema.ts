import { index, pgTable, text, timestamp } from 'drizzle-orm/pg-core';
import type { NotificationType } from '../auth/auth.constants.js';
import { user } from '../auth/auth.schema.js';

// In-app notifications only. E-mail delivery is an optional extra in the brief.
export const appNotification = pgTable(
  'app_notification',
  {
    id: text('id')
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    type: text('type').$type<NotificationType>().notNull(),
    title: text('title').notNull(),
    message: text('message').notNull(),
    relatedEntityId: text('related_entity_id'),
    readAt: timestamp('read_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index('app_notification_userId_idx').on(table.userId),
    index('app_notification_createdAt_idx').on(table.createdAt),
  ],
);

export type AppNotification = typeof appNotification.$inferSelect;
