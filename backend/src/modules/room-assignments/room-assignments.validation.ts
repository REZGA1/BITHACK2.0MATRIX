import { z } from 'zod';
import { ROOM_ASSIGNMENT_STATUSES } from './room-assignments.schema.js';

const idField = z.string().trim().min(1, 'This field is required');

export const createRoomAssignmentRequestSchema = z.object({
  roomId: idField,
  reason: z.string().trim().min(3, 'Un motif est requis.').max(500),
});

export const decideRoomAssignmentRequestSchema = z
  .object({
    decision: z.enum(['APPROVED', 'REJECTED']),
    reason: z.string().trim().max(500).optional(),
  })
  .refine((value) => value.decision !== 'REJECTED' || Boolean(value.reason?.trim()), {
    message: 'Un motif de refus est requis.',
    path: ['reason'],
  });

export const listRoomAssignmentRequestsQuerySchema = z.object({
  status: z.enum(ROOM_ASSIGNMENT_STATUSES).optional(),
});

export type CreateRoomAssignmentRequestInput = z.infer<typeof createRoomAssignmentRequestSchema>;
export type DecideRoomAssignmentRequestInput = z.infer<typeof decideRoomAssignmentRequestSchema>;
export type ListRoomAssignmentRequestsQuery = z.infer<typeof listRoomAssignmentRequestsQuerySchema>;
