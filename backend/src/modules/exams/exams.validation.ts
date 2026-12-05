import { z } from 'zod';

const idField = z.string().trim().min(1, 'This field is required');
const dateTimeField = z
  .string()
  .trim()
  .min(1, 'A date is required')
  .refine((value) => !Number.isNaN(Date.parse(value)), 'Enter a valid date');

export const listExamsQuerySchema = z.object({
  from: z.string().datetime().optional(),
  to: z.string().datetime().optional(),
  semester: z.enum(['S1', 'S2']).optional(),
});

// E-09: one EMD session for a module and a group, with its rooms and
// invigilators. The service enforces section, room, teacher and capacity
// conflicts before writing anything.
export const examInputSchema = z.object({
  courseId: idField,
  groupId: idField,
  startsAt: dateTimeField,
  endsAt: dateTimeField,
  semester: z.enum(['S1', 'S2']).optional(),
  notes: z.string().trim().max(2000).nullish(),
  roomIds: z.array(idField).min(1).max(10),
  invigilatorIds: z.array(idField).max(20).default([]),
});

export const examProposalQuerySchema = z.object({
  courseId: idField,
  groupId: idField,
  startsAt: dateTimeField,
  endsAt: dateTimeField,
});

export type ListExamsQuery = z.infer<typeof listExamsQuerySchema>;
export type ExamInput = z.infer<typeof examInputSchema>;
export type ExamProposalQuery = z.infer<typeof examProposalQuerySchema>;
