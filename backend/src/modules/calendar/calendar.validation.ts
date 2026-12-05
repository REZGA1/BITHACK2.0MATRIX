import { z } from 'zod';
import { CALENDAR_ENTRY_TYPES } from './calendar.schema.js';

const dateValue = z
  .string()
  .trim()
  .min(1)
  .refine((value) => !Number.isNaN(new Date(value).getTime()), 'Date invalide.');

export const calendarEntrySchema = z
  .object({
    name: z.string().trim().min(1, 'Le libellé est requis.').max(120),
    type: z.enum(CALENDAR_ENTRY_TYPES),
    startsAt: dateValue,
    endsAt: dateValue,
  })
  .refine((value) => new Date(value.endsAt).getTime() > new Date(value.startsAt).getTime(), {
    message: 'La date de fin doit être après la date de début.',
    path: ['endsAt'],
  });

export type CalendarEntryPayload = z.infer<typeof calendarEntrySchema>;
