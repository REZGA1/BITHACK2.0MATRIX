import { z } from 'zod';

export const dashboardQuerySchema = z.object({
  courseId: z.string().trim().min(1).optional(),
  groupId: z.string().trim().min(1).optional(),
});

export type DashboardQuery = z.infer<typeof dashboardQuerySchema>;
