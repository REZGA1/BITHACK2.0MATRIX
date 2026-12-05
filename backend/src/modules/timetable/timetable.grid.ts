export type TimeSlot = { start: string; end: string };

// Mandatory normal teaching grid (M1): Saturday–Thursday, 08:00–17:50.
export const NORMAL_SLOTS: TimeSlot[] = [
  { start: '08:00', end: '09:30' },
  { start: '09:40', end: '11:10' },
  { start: '11:20', end: '12:50' },
  { start: '13:00', end: '14:30' },
  { start: '14:40', end: '16:10' },
  { start: '16:20', end: '17:50' },
];

// Friday is the only non-teaching day; the week runs Saturday → Thursday.
export const TEACHING_WEEKDAYS = new Set(['Sat', 'Sun', 'Mon', 'Tue', 'Wed', 'Thu']);

const algeriaTime = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Africa/Algiers',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});

const algeriaWeekday = new Intl.DateTimeFormat('en-US', {
  timeZone: 'Africa/Algiers',
  weekday: 'short',
});

export function algeriaTimeOf(date: Date): string {
  return algeriaTime.format(date);
}

export function isTeachingDay(date: Date): boolean {
  return TEACHING_WEEKDAYS.has(algeriaWeekday.format(date));
}

export function isGridSlot(startsAt: Date, endsAt: Date, slots: TimeSlot[]): boolean {
  return slots.some(
    (slot) => slot.start === algeriaTimeOf(startsAt) && slot.end === algeriaTimeOf(endsAt),
  );
}

export function formatSlots(slots: TimeSlot[]): string {
  return slots.map((slot) => `${slot.start}–${slot.end}`).join(', ');
}

const algeriaDate = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Africa/Algiers',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

export function dayBounds(date: Date): { from: Date; to: Date } {
  const parts = algeriaDate.formatToParts(date);
  const value = (type: string) => Number(parts.find((part) => part.type === type)?.value);
  // Africa/Algiers is UTC+01:00: local midnight is 23:00 UTC the day before.
  const from = new Date(Date.UTC(value('year'), value('month') - 1, value('day')) - 3_600_000);
  return { from, to: new Date(from.getTime() + 86_400_000) };
}
