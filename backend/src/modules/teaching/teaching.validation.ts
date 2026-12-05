import { z } from 'zod';
import { SEMESTERS, SESSION_TYPES } from '../auth/auth.constants.js';
import { ASSIGNMENT_ORIGINS, ASSIGNMENT_STATUSES } from './teaching.schema.js';

const idField = z.string().trim().min(1, 'This field is required');
const dateTimeField = z
  .string()
  .trim()
  .min(1, 'A date is required')
  .refine((value) => !Number.isNaN(Date.parse(value)), 'Enter a valid date');
const slotsField = z.array(z.string().trim().min(1).max(60)).max(20).default([]);
const timeValue = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Use HH:MM');
const timeSlotSchema = z
  .object({ start: timeValue, end: timeValue })
  .refine((slot) => slot.end > slot.start, 'The end time must be after the start time');

export const preferenceChoiceSchema = z.object({
  rank: z.coerce.number().int().min(1).max(20),
  courseId: idField,
  specialization: z.string().trim().min(1).max(120),
  level: z.string().trim().min(1).max(80),
  sessionType: z.enum(SESSION_TYPES),
  preferredSlots: slotsField,
  unavailableSlots: slotsField,
  remarks: z.string().trim().max(1000).nullish(),
});

export const preferenceSchema = z.object({
  // RG-17: at least three ranked choices. The service checks the exact message.
  choices: z.array(preferenceChoiceSchema).min(1).max(20),
});

export const createCampaignSchema = z.object({
  semester: z.enum(SEMESTERS),
  label: z.string().trim().max(120).optional(),
  opensAt: dateTimeField,
  closesAt: dateTimeField,
  needs: z
    .array(
      z.object({
        courseId: idField,
        groupId: idField.nullish(),
        sessionType: z.enum(SESSION_TYPES),
        expectedCount: z.coerce.number().int().min(1).max(20).optional(),
      }),
    )
    .max(100)
    .optional(),
});

export const assignmentSchema = z.object({
  campaignId: idField.nullish(),
  teacherId: idField,
  courseId: idField,
  groupId: idField,
  sessionType: z.enum(SESSION_TYPES),
  origin: z.enum(ASSIGNMENT_ORIGINS).optional(),
});

export const updateAssignmentSchema = z
  .object({
    status: z.enum(ASSIGNMENT_STATUSES).optional(),
    origin: z.enum(ASSIGNMENT_ORIGINS).optional(),
    sessionType: z.enum(SESSION_TYPES).optional(),
  })
  .refine((value) => Object.keys(value).length > 0, 'At least one field is required');

export const eligibleTeachersQuerySchema = z.object({
  courseId: idField,
  groupId: idField,
  sessionType: z.enum(SESSION_TYPES),
});

export const updateSettingsSchema = z
  .object({
    tdWeight: z.coerce.number().min(0).max(20).nullable().optional(),
    tpWeight: z.coerce.number().min(0).max(20).nullable().optional(),
    referenceWorkloadByGrade: z
      .record(z.string().trim().min(1), z.coerce.number().min(0))
      .optional(),
    teacherAbsenceGraceMinutes: z.coerce.number().int().min(0).max(120).optional(),
    preferenceReminderDays: z.coerce.number().int().min(0).max(30).optional(),
    ramadanSlots: z.array(timeSlotSchema).max(12).optional(),
  })
  .refine((value) => Object.keys(value).length > 0, 'At least one field is required');

export type PreferenceInput = z.infer<typeof preferenceSchema>;
export type CreateCampaignInput = z.infer<typeof createCampaignSchema>;
export type AssignmentInput = z.infer<typeof assignmentSchema>;
export type UpdateAssignmentInput = z.infer<typeof updateAssignmentSchema>;
export type UpdateSettingsInput = z.infer<typeof updateSettingsSchema>;
export type EligibleTeachersQuery = z.infer<typeof eligibleTeachersQuerySchema>;
