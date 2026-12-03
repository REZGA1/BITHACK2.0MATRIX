import { z } from 'zod';
import { PERMISSIONS, ROLES, USER_STATUSES } from '../auth/auth.constants.js';

const nameField = z
  .string()
  .trim()
  .min(1, 'This field is required')
  .max(80, 'This field is too long');
const emailField = z
  .string()
  .trim()
  .min(1, 'Email is required')
  .email('Enter a valid email address')
  .max(255);
const passwordField = z
  .string()
  .min(8, 'Password must be at least 8 characters')
  .max(128, 'Password is too long');
const permissionField = z.array(z.enum(PERMISSIONS)).max(PERMISSIONS.length);

export const createUserSchema = z.object({
  firstName: nameField,
  lastName: nameField,
  email: emailField,
  password: passwordField,
  role: z.enum(['CHEF_DE_DEPARTEMENT', 'STAFF']),
  departmentId: z.string().min(1).nullable().optional(),
  permissions: permissionField.optional(),
});

export const updateUserSchema = z
  .object({
    firstName: nameField.optional(),
    lastName: nameField.optional(),
    role: z.enum(ROLES).optional(),
    status: z.enum(USER_STATUSES).optional(),
    departmentId: z.string().min(1).nullable().optional(),
    groupId: z.string().min(1).nullable().optional(),
    permissions: permissionField.optional(),
  })
  .refine((value) => Object.keys(value).length > 0, 'At least one field is required');

export const approveTeacherSchema = z.object({
  departmentId: z.string().min(1, 'A department is required'),
});

export const listUsersQuerySchema = z.object({
  role: z.enum(ROLES).optional(),
  status: z.enum(USER_STATUSES).optional(),
  departmentId: z.string().min(1).optional(),
  search: z.string().trim().max(120).optional(),
});

export type CreateUserInput = z.infer<typeof createUserSchema>;
export type UpdateUserInput = z.infer<typeof updateUserSchema>;
export type ListUsersQuery = z.infer<typeof listUsersQuerySchema>;
export type ApproveTeacherInput = z.infer<typeof approveTeacherSchema>;
