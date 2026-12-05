import { z } from 'zod';
import { SEMESTERS } from '../auth/auth.constants.js';

const idField = z.string().trim().min(1, 'This field is required');

// M5 / D-01 / D-02: one official document per specialty. The A3 profile must
// always provide a specialty; the department scope comes from its session.
export const editionQuerySchema = z.object({
  specialization: z.string().trim().min(1, 'La spécialité est requise.').max(120),
  section: z.string().trim().max(20).optional(),
  semester: z.enum(SEMESTERS).optional(),
  // Only the Doyen/Rectorat may target another department.
  departmentId: idField.optional(),
});

export type EditionQuery = z.infer<typeof editionQuerySchema>;

// D-03/D-05: the Chef/Doyen/Rectorat targets one teacher.
export const editionTeacherQuerySchema = z.object({
  teacherId: idField,
});

export type EditionTeacherQuery = z.infer<typeof editionTeacherQuerySchema>;
