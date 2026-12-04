import { z } from 'zod';
import { RESOURCE_CATEGORIES } from '../auth/auth.constants.js';

const idField = z.string().trim().min(1, 'This field is required');

export const createMaterialSchema = z.object({
  courseId: idField,
  groupId: idField,
  title: z.string().trim().min(1, 'A title is required').max(160, 'This title is too long'),
  description: z.string().trim().max(2000, 'This description is too long').optional(),
  category: z.enum(RESOURCE_CATEGORIES).default('COURSE'),
});

export const listMaterialsQuerySchema = z.object({
  courseId: idField.optional(),
  groupId: idField.optional(),
  category: z.enum(RESOURCE_CATEGORIES).optional(),
});

export const uploadVersionQuerySchema = z.object({
  fileName: z.string().trim().min(1, 'A file name is required').max(200, 'This name is too long'),
});

export const versionParamSchema = z.coerce.number().int().positive();

export type CreateMaterialInput = z.infer<typeof createMaterialSchema>;
export type ListMaterialsQuery = z.infer<typeof listMaterialsQuerySchema>;
export type UploadVersionQuery = z.infer<typeof uploadVersionQuerySchema>;
