import { z } from 'zod';
import { JUSTIFICATION_STATUSES } from '../auth/auth.constants.js';

export const uploadJustificationQuerySchema = z.object({
  fileName: z.string().trim().min(1, 'A file name is required').max(200, 'This name is too long'),
  reason: z.string().trim().max(1000).optional(),
});

export const reviewJustificationSchema = z.object({
  status: z.enum(['ACCEPTED', 'REJECTED']),
  reason: z.string().trim().max(1000, 'This reason is too long').optional(),
});

export const listJustificationsQuerySchema = z.object({
  status: z.enum(JUSTIFICATION_STATUSES).optional(),
});

export type UploadJustificationQuery = z.infer<typeof uploadJustificationQuerySchema>;
export type ReviewJustificationInput = z.infer<typeof reviewJustificationSchema>;
export type ListJustificationsQuery = z.infer<typeof listJustificationsQuerySchema>;
