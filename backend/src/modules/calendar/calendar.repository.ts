import { and, asc, eq, gt, isNull, lt, or, type SQL } from 'drizzle-orm';
import { db } from '../../shared/db.js';
import { academicCalendarEntry } from './calendar.schema.js';

export async function listCalendarEntries(input: {
  departmentId?: string | null;
  from: Date;
  to: Date;
}) {
  const scope: SQL | undefined = input.departmentId
    ? (or(
        isNull(academicCalendarEntry.departmentId),
        eq(academicCalendarEntry.departmentId, input.departmentId),
      ) as SQL)
    : isNull(academicCalendarEntry.departmentId);

  const conditions: SQL[] = [
    lt(academicCalendarEntry.startsAt, input.to),
    gt(academicCalendarEntry.endsAt, input.from),
  ];
  if (scope) {
    conditions.push(scope);
  }

  return db
    .select()
    .from(academicCalendarEntry)
    .where(and(...conditions))
    .orderBy(asc(academicCalendarEntry.startsAt));
}

// N3 (Rectorat) management: the university calendar is not department-scoped.
export async function listAllCalendarEntries() {
  return db.select().from(academicCalendarEntry).orderBy(asc(academicCalendarEntry.startsAt));
}

export async function findCalendarEntryById(id: string) {
  const rows = await db
    .select()
    .from(academicCalendarEntry)
    .where(eq(academicCalendarEntry.id, id))
    .limit(1);
  return rows[0];
}

export type CalendarEntryInput = {
  name: string;
  type: 'SEMESTER' | 'HOLIDAY' | 'VACATION' | 'RAMADAN' | 'EXAM';
  startsAt: Date;
  endsAt: Date;
};

export async function createCalendarEntryRecord(input: CalendarEntryInput) {
  const [created] = await db
    .insert(academicCalendarEntry)
    .values({
      name: input.name,
      type: input.type,
      startsAt: input.startsAt,
      endsAt: input.endsAt,
      departmentId: null,
    })
    .returning();
  return created;
}

export async function updateCalendarEntryRecord(id: string, input: CalendarEntryInput) {
  const [updated] = await db
    .update(academicCalendarEntry)
    .set({
      name: input.name,
      type: input.type,
      startsAt: input.startsAt,
      endsAt: input.endsAt,
    })
    .where(eq(academicCalendarEntry.id, id))
    .returning();
  return updated;
}

export async function deleteCalendarEntryRecord(id: string) {
  const [deleted] = await db
    .delete(academicCalendarEntry)
    .where(eq(academicCalendarEntry.id, id))
    .returning({ id: academicCalendarEntry.id });
  return deleted;
}
