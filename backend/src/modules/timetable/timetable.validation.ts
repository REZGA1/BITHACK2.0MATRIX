import { z } from 'zod';
import {
  ROOM_STATUSES,
  ROOM_TYPES,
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
  type: z.enum(ROOM_TYPES).optional(),
  status: z.enum(ROOM_STATUSES).optional(),
  equipment: z.string().trim().max(300).optional(),
  departmentId: idField.nullable().optional(),
});

// C-02: the faculty (Doyen) attributes an existing room to a department. A
// motive is mandatory because RG-16 traces the change with its author.
export const roomAssignmentSchema = z.object({
  departmentId: idField.nullable(),
  reason: z.string().trim().min(1, 'Un motif est requis.').max(500),
});

export const roomOccupancyQuerySchema = z.object({
  weekStart: dateTimeField,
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
  // D-01 / E-07: filter a department timetable by specialty.
  specialization: z.string().trim().max(120).optional(),
  semester: z.enum(SEMESTERS).optional(),
});

export const timeGridQuerySchema = z.object({
  departmentId: idField.optional(),
  date: dateTimeField.optional(),
});

export type CreateRoomInput = z.infer<typeof createRoomSchema>;
export type RoomAssignmentInput = z.infer<typeof roomAssignmentSchema>;
export type RoomOccupancyQuery = z.infer<typeof roomOccupancyQuerySchema>;
export type CreateCourseInput = z.infer<typeof createCourseSchema>;
export type UpdateCourseInput = z.infer<typeof updateCourseSchema>;
export type CreateSessionInput = z.infer<typeof createSessionSchema>;
export type UpdateSessionInput = z.infer<typeof updateSessionSchema>;
export type CreateMakeupInput = z.infer<typeof createMakeupSchema>;
export type RescheduleSessionInput = z.infer<typeof rescheduleSessionSchema>;
export type ListTimetableQuery = z.infer<typeof listTimetableQuerySchema>;
export type TimeGridQuery = z.infer<typeof timeGridQuerySchema>;

// E-05: N2/N3 may target one department; N1 is always scoped server-side.
export const conflictReportQuerySchema = z.object({
  departmentId: idField.optional(),
});

export type ConflictReportQuery = z.infer<typeof conflictReportQuerySchema>;

// RG-07: rooms available for one session slot. The headcount is the group plus
// every active academic-debt student registered for the same module/group.
export const availableRoomsQuerySchema = z
  .object({
    courseId: idField,
    groupId: idField,
    teacherId: idField.optional(),
    startsAt: dateTimeField,
    endsAt: dateTimeField,
    sessionType: z.enum(SESSION_TYPES).optional(),
  })
  .refine((value) => new Date(value.endsAt) > new Date(value.startsAt), {
    message: 'The end time must be after the start time',
    path: ['endsAt'],
  });

export type AvailableRoomsQuery = z.infer<typeof availableRoomsQuerySchema>;
