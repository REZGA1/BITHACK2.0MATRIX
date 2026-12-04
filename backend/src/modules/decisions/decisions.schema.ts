import { index, integer, pgTable, text, timestamp, uniqueIndex } from 'drizzle-orm/pg-core';
import { user } from '../auth/auth.schema.js';
import { department } from '../departments/departments.schema.js';

// Bonus W4: official absenteeism exclusion decision. The student only reads
// the decision; it is proposed by N1 and confirmed/rejected by N2.
export const exclusionDecision = pgTable(
  'exclusion_decision',
  {
    id: text('id')
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    studentId: text('student_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    departmentId: text('department_id')
      .notNull()
      .references(() => department.id, { onDelete: 'cascade' }),
    status: text('status')
      .$type<'PROPOSED' | 'CONFIRMED' | 'REJECTED'>()
      .notNull()
      .default('PROPOSED'),
    reason: text('reason'),
    decisionNumber: text('decision_number').notNull(),
    verificationCode: text('verification_code').notNull(),
    issuedAt: timestamp('issued_at', { withTimezone: true }),
    decidedById: text('decided_by_id').references(() => user.id, { onDelete: 'set null' }),
    documentObjectKey: text('document_object_key').notNull(),
    fileName: text('file_name').notNull(),
    contentType: text('content_type').notNull().default('application/pdf'),
    size: integer('size').notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at')
      .defaultNow()
      .$onUpdate(() => /* @__PURE__ */ new Date())
      .notNull(),
  },
  (table) => [
    uniqueIndex('exclusion_decision_number_idx').on(table.decisionNumber),
    uniqueIndex('exclusion_decision_verification_idx').on(table.verificationCode),
    index('exclusion_decision_studentId_idx').on(table.studentId),
  ],
);

export type ExclusionDecision = typeof exclusionDecision.$inferSelect;
