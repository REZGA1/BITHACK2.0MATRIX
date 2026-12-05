import { z } from 'zod';
import { ATTENDANCE_STATUSES } from '../auth/auth.constants.js';

const idField = z.string().trim().min(1, 'This field is required');
const dateField = z
  .string()
  .trim()
  .min(1)
  .refine((value) => !Number.isNaN(Date.parse(value)), 'Enter a valid date');

export const saveAttendanceSchema = z.object({
  records: z
    .array(
      z.object({
        studentId: idField,
        status: z.enum(ATTENDANCE_STATUSES),
      }),
    )
    .min(1, 'At least one attendance record is required'),
  // P-02/P-03: a manual correction of an already recorded status must be
  // justified. The service only requires it when a status actually changes.
  reason: z.string().trim().max(1000, 'This reason is too long').optional(),
});

export const syncAttendanceSchema = z.object({
  // Offline queue replay. Records already stored with the same status are
  // ignored, which makes the endpoint idempotent.
  records: z
    .array(
      z.object({
        studentId: idField,
        status: z.enum(ATTENDANCE_STATUSES),
        recordedAt: dateField.optional(),
      }),
    )
    .min(1, 'At least one attendance record is required'),
});

export const attendanceStatsQuerySchema = z.object({
  from: dateField.optional(),
  to: dateField.optional(),
  groupId: idField.optional(),
  courseId: idField.optional(),
  studentId: idField.optional(),
});

export const scanQrSchema = z.object({
  token: z.string().trim().min(10, 'QR code invalide').max(200, 'QR code invalide'),
});

export type SaveAttendanceInput = z.infer<typeof saveAttendanceSchema>;
export type SyncAttendanceInput = z.infer<typeof syncAttendanceSchema>;
export type AttendanceStatsQuery = z.infer<typeof attendanceStatsQuerySchema>;
export type ScanQrInput = z.infer<typeof scanQrSchema>;
