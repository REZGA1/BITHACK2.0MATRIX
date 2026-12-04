import { z } from 'zod';

export const debtListQuerySchema = z.object({
  semester: z.enum(['S1', 'S2']).optional(),
});

export const chooseDebtSessionSchema = z.object({
  sessionId: z.string().trim().min(1).max(100),
});

export type DebtListQuery = z.infer<typeof debtListQuerySchema>;
