import { z } from 'zod';

export const listExamsQuerySchema = z.object({
  from: z.string().datetime().optional(),
  to: z.string().datetime().optional(),
  semester: z.enum(['S1', 'S2']).optional(),
});

export type ListExamsQuery = z.infer<typeof listExamsQuerySchema>;
