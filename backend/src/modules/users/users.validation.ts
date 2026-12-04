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

export const createUserSchema = z
  .object({
    firstName: nameField,
    lastName: nameField,
    email: emailField.optional(),
    password: passwordField.optional(),
    role: z.enum(['CHEF_DE_DEPARTEMENT', 'STAFF', 'TEACHER', 'STUDENT']),
    departmentId: z.string().min(1).nullable().optional(),
    groupId: z.string().min(1).nullable().optional(),
    registrationNumber: z.string().trim().min(1).max(40).optional(),
    permissions: permissionField.optional(),
  })
  .superRefine((value, ctx) => {
    // Students are provisioned with a registration number and a group; their
    // internal email alias and initial password are derived by the service.
    if (value.role === 'STUDENT') {
      if (!value.registrationNumber) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['registrationNumber'],
          message: 'A registration number is required for a student',
        });
      }
      if (!value.groupId) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['groupId'],
          message: 'A group is required for a student',
        });
      }
      return;
    }

    if (!value.email) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['email'],
        message: 'Email is required',
      });
    }
    if (value.role !== 'TEACHER' && !value.password) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['password'],
        message: 'Password is required',
      });
    }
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
