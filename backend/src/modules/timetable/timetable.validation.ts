import { z } from 'zod';
import {
  SEMESTERS,
  SESSION_STATUSES,
  SESSION_TYPES,
  WEEK_PARITIES,
} from '../auth/auth.constants.js';

const idField = z.string().trim().min(1, 'This field is required');
const nameField = z
  .string()
  .trim()
  .min(1, 'This field is required')
  .max(120, 'This name is too long');
const dateTimeField = z
  .string()
  .trim()
  .min(1, 'A date is required')
  .refine((value) => !Number.isNaN(Date.parse(value)), 'Enter a valid date');

export const createRoomSchema = z.object({
  name: z.string().trim().min(1, 'A room name is required').max(80, 'This name is too long'),
  building: z.string().trim().max(80).optional(),
  capacity: z.coerce.number().int().positive().max(2000).optional(),
  departmentId: idField.nullable().optional(),
});

export const createCourseSchema = z.object({
  code: z.string().trim().min(1, 'A course code is required').max(30, 'This code is too long'),
  name: nameField,
  level: z.string().trim().max(40).optional(),
  teachingHours: z.coerce.number().int().positive().max(1000).optional(),
  absenceThreshold: z.coerce.number().int().min(0).max(100).optional(),
  countAbsences: z.boolean().optional(),
  countLectures: z.boolean().optional(),
  departmentId: idField,
});

export const updateCourseSchema = z
  .object({
    absenceThreshold: z.coerce.number().int().min(0).max(100).optional(),
    countAbsences: z.boolean().optional(),
    countLectures: z.boolean().optional(),
  })
  .refine((value) => Object.keys(value).length > 0, 'At least one field is required');

export const createSessionSchema = z
  .object({
    courseId: idField,
    teacherId: idField,
    groupId: idField,
    roomId: idField,
    startsAt: dateTimeField,
    endsAt: dateTimeField,
    sessionType: z.enum(SESSION_TYPES).optional(),
    semester: z.enum(SEMESTERS).optional(),
    weekParity: z.enum(WEEK_PARITIES).optional(),
    subgroup: z.string().trim().max(20).nullish(),
  })
  .refine((value) => new Date(value.endsAt) > new Date(value.startsAt), {
    message: 'The end time must be after the start time',
    path: ['endsAt'],
  });

export const updateSessionSchema = z
  .object({
    courseId: idField.optional(),
    teacherId: idField.optional(),
    groupId: idField.optional(),
    roomId: idField.optional(),
    startsAt: dateTimeField.optional(),
    endsAt: dateTimeField.optional(),
    status: z.enum(SESSION_STATUSES).optional(),
    sessionType: z.enum(SESSION_TYPES).optional(),
    semester: z.enum(SEMESTERS).optional(),
    weekParity: z.enum(WEEK_PARITIES).optional(),
    subgroup: z.string().trim().max(20).nullish(),
  })
  .refine((value) => Object.keys(value).length > 0, 'At least one field is required');

export const cancelSessionSchema = z.object({
  reason: z.string().trim().max(500).optional(),
});

export const assignReplacementSchema = z.object({
  teacherId: idField,
});

export const rescheduleSessionSchema = z
  .object({
    startsAt: dateTimeField,
    endsAt: dateTimeField,
    roomId: idField.optional(),
    teacherId: idField.optional(),
  })
  .refine((value) => new Date(value.endsAt) > new Date(value.startsAt), {
    message: 'The end time must be after the start time',
    path: ['endsAt'],
  });

export const createMakeupSchema = z
  .object({
    startsAt: dateTimeField,
    endsAt: dateTimeField,
    teacherId: idField.optional(),
    roomId: idField.optional(),
  })
  .refine((value) => new Date(value.endsAt) > new Date(value.startsAt), {
    message: 'The end time must be after the start time',
    path: ['endsAt'],
  });

export const listTimetableQuerySchema = z.object({
  from: dateTimeField.optional(),
  to: dateTimeField.optional(),
  groupId: idField.optional(),
  teacherId: idField.optional(),
  roomId: idField.optional(),
  courseId: idField.optional(),
  semester: z.enum(SEMESTERS).optional(),
});

export const timeGridQuerySchema = z.object({
  departmentId: idField.optional(),
  date: dateTimeField.optional(),
});

export type CreateRoomInput = z.infer<typeof createRoomSchema>;
export type CreateCourseInput = z.infer<typeof createCourseSchema>;
export type UpdateCourseInput = z.infer<typeof updateCourseSchema>;
export type CreateSessionInput = z.infer<typeof createSessionSchema>;
export type UpdateSessionInput = z.infer<typeof updateSessionSchema>;
export type CreateMakeupInput = z.infer<typeof createMakeupSchema>;
export type RescheduleSessionInput = z.infer<typeof rescheduleSessionSchema>;
export type ListTimetableQuery = z.infer<typeof listTimetableQuerySchema>;
export type TimeGridQuery = z.infer<typeof timeGridQuerySchema>;
