import { z } from 'zod';

export const listGradesQuerySchema = z.object({
  groupId: z.string().trim().min(1).optional(),
  studentId: z.string().trim().min(1).optional(),
  courseCode: z.string().trim().min(1).optional(),
  semester: z.string().trim().min(1).optional(),
});

export type ListGradesQuery = z.infer<typeof listGradesQuerySchema>;
