import { z } from 'zod';

const reasonField = z
  .string()
  .trim()
  .min(3, 'A reason is required')
  .max(1000, 'This reason is too long');

export const declareAbsenceSchema = z.object({
  // AE-01: one declaration can cover several upcoming sessions.
  sessionIds: z.array(z.string().trim().min(1)).min(1).max(50),
  reason: reasonField,
});

export const regularizeAbsenceSchema = z.object({
  reason: reasonField,
});

export const decideAbsenceSchema = z.object({
  decision: z.enum(['CONFIRM', 'LIFT']),
  reason: z.string().trim().max(1000, 'This reason is too long').optional(),
});

export const uploadAbsenceAttachmentQuerySchema = z.object({
  fileName: z.string().trim().min(1, 'A file name is required').max(200, 'This name is too long'),
});

export type DeclareAbsenceInput = z.infer<typeof declareAbsenceSchema>;
export type RegularizeInput = z.infer<typeof regularizeAbsenceSchema>;
export type DecisionInput = z.infer<typeof decideAbsenceSchema>;
export type UploadAbsenceAttachmentQuery = z.infer<typeof uploadAbsenceAttachmentQuerySchema>;
