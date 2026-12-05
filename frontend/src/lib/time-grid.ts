export type TimeSlot = { start: string; end: string };

// Normal grid: Saturday–Thursday, 08:00–17:50 with a 10-minute break
// between 12:50 and 13:00. The department head may override the times freely.
export const NORMAL_SLOTS: TimeSlot[] = [
  { start: '08:00', end: '09:30' },
  { start: '09:40', end: '11:10' },
  { start: '11:20', end: '12:50' },
  { start: '13:00', end: '14:30' },
  { start: '14:40', end: '16:10' },
  { start: '16:20', end: '17:50' },
];

export function slotKey(slot: TimeSlot): string {
  return `${slot.start}-${slot.end}`;
}

export function slotFromKey(key: string): TimeSlot | undefined {
  const [start, end] = key.split('-');
  return start && end ? { start, end } : undefined;
}
