import { z } from 'zod';

const nameField = z.string().trim().min(1, 'A name is required').max(120, 'This name is too long');

export const createDepartmentSchema = z.object({
  name: nameField,
});

export const createGroupSchema = z.object({
  name: nameField,
  specialization: z.string().trim().max(120).optional(),
  level: z.string().trim().max(40).optional(),
  section: z.string().trim().max(40).optional(),
});
