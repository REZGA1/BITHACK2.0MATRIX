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
export type AttendanceStatsQuery = z.infer<typeof attendanceStatsQuerySchema>;
export type ScanQrInput = z.infer<typeof scanQrSchema>;
