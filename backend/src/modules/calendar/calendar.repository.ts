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
