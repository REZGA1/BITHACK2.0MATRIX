import { z } from 'zod';

export const createTeacherAbsenceSchema = z
  .object({
    teacherId: z.string().min(1),
    startsAt: z.string().datetime(),
    endsAt: z.string().datetime(),
    reason: z.string().trim().min(1).max(1000),
    substituteTeacherId: z.string().min(1).nullable().optional(),
  })
  .refine((value) => new Date(value.startsAt) < new Date(value.endsAt), {
    path: ['endsAt'],
    message: 'End time must be after start time',
  });

export type CreateTeacherAbsenceInput = z.infer<typeof createTeacherAbsenceSchema>;
