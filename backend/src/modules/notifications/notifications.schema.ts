import { boolean, index, pgTable, text, timestamp } from 'drizzle-orm/pg-core';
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
    index('app_notification_user_unread_idx').on(table.userId, table.readAt),
    index('app_notification_createdAt_idx').on(table.createdAt),
  ],
);

export type AppNotification = typeof appNotification.$inferSelect;

// In-app notifications are always persisted (they are the source of truth).
// E-mail delivery is an optional, opt-in channel controlled by this preference.
// `contactEmail` lets a student declare a real inbox because the account e-mail
// is only the internal `matricule@students.local` login alias.
export const notificationPreference = pgTable('notification_preference', {
  userId: text('user_id')
    .primaryKey()
    .references(() => user.id, { onDelete: 'cascade' }),
  emailEnabled: boolean('email_enabled').notNull().default(false),
  contactEmail: text('contact_email'),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
});
