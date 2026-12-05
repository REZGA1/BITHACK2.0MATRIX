import { sql } from 'drizzle-orm';
import { index, pgTable, text, timestamp, uniqueIndex } from 'drizzle-orm/pg-core';
import { user } from '../auth/auth.schema.js';
import { department } from '../departments/departments.schema.js';
import { room } from '../timetable/timetable.schema.js';

export const ROOM_ASSIGNMENT_STATUSES = ['PENDING', 'APPROVED', 'REJECTED'] as const;
export type RoomAssignmentStatus = (typeof ROOM_ASSIGNMENT_STATUSES)[number];

// C-02 / RG-16: the Chef asks the faculty (Doyen) to attribute a room to the
// department. The Doyen checks the room and approves or rejects with a motive;
// only an approval changes room.department_id.
export const roomAssignmentRequest = pgTable(
  'room_assignment_request',
  {
    id: text('id')
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    roomId: text('room_id')
      .notNull()
      .references(() => room.id, { onDelete: 'cascade' }),
    departmentId: text('department_id')
      .notNull()
      .references(() => department.id, { onDelete: 'cascade' }),
    requestedById: text('requested_by_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    reason: text('reason').notNull(),
    status: text('status').$type<RoomAssignmentStatus>().notNull().default('PENDING'),
    decidedById: text('decided_by_id').references(() => user.id, { onDelete: 'set null' }),
    decidedAt: timestamp('decided_at', { withTimezone: true }),
    decisionReason: text('decision_reason'),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index('room_assignment_request_room_idx').on(table.roomId),
    index('room_assignment_request_department_idx').on(table.departmentId),
    index('room_assignment_request_status_idx').on(table.status),
    // At most one open request per room; decided rows are kept for history.
    uniqueIndex('room_assignment_request_pending_idx')
      .on(table.roomId)
      .where(sql`${table.status} = 'PENDING'`),
  ],
);

export type RoomAssignmentRequest = typeof roomAssignmentRequest.$inferSelect;
