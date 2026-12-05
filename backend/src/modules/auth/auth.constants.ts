export const ROLES = [
  'DOYEN',
  'CHEF_DE_DEPARTEMENT',
  'STAFF',
  'TEACHER',
  'STUDENT',
  'RECTORAT',
] as const;

export type Role = (typeof ROLES)[number];

export const USER_STATUSES = ['ACTIVE', 'PENDING_APPROVAL', 'INACTIVE'] as const;

export type UserStatus = (typeof USER_STATUSES)[number];

export const TEACHER_STATUSES = ['PERMANENT', 'VACATAIRE'] as const;

export type TeacherStatus = (typeof TEACHER_STATUSES)[number];

export const PERMISSIONS = ['timetable.read', 'room_availability.read'] as const;

export type Permission = (typeof PERMISSIONS)[number];

export const DEFAULT_STAFF_PERMISSIONS: Permission[] = ['timetable.read'];

export const ADMIN_ROLES: Role[] = ['DOYEN', 'CHEF_DE_DEPARTEMENT'];

export const SESSION_STATUSES = ['SCHEDULED', 'CANCELLED'] as const;

export type SessionStatus = (typeof SESSION_STATUSES)[number];

export const ATTENDANCE_STATUSES = ['PRESENT', 'ABSENT', 'LATE', 'EXCUSED'] as const;

export type AttendanceStatus = (typeof ATTENDANCE_STATUSES)[number];

export const SESSION_TYPES = ['LECTURE', 'TUTORIAL', 'PRACTICAL'] as const;

export type SessionType = (typeof SESSION_TYPES)[number];

export const ROOM_TYPES = ['AMPHI', 'TD', 'TP', 'LABO'] as const;

export type RoomType = (typeof ROOM_TYPES)[number];

export const ROOM_STATUSES = ['AVAILABLE', 'MAINTENANCE'] as const;

export type RoomStatus = (typeof ROOM_STATUSES)[number];

export const SEMESTERS = ['S1', 'S2'] as const;

export type Semester = (typeof SEMESTERS)[number];

export const WEEK_PARITIES = ['ALL', 'A', 'B'] as const;

export type WeekParity = (typeof WEEK_PARITIES)[number];

export const RESOURCE_CATEGORIES = [
  'COURSE',
  'TUTORIAL',
  'PRACTICAL',
  'EXAM',
  'BIBLIOGRAPHY',
] as const;

export type ResourceCategory = (typeof RESOURCE_CATEGORIES)[number];

export const ATTENDANCE_MODES = ['MANUAL', 'QR', 'CORRECTION'] as const;

export type AttendanceMode = (typeof ATTENDANCE_MODES)[number];

export const JUSTIFICATION_STATUSES = ['PENDING', 'ACCEPTED', 'REJECTED'] as const;

export type JustificationStatus = (typeof JUSTIFICATION_STATUSES)[number];

export const NOTIFICATION_TYPES = [
  'TIMETABLE_PUBLISHED',
  'TIMETABLE_CHANGED',
  'SESSION_CANCELLED',
  'TEACHER_ABSENCE',
  'REPLACEMENT_ASSIGNED',
  'MAKEUP_SESSION',
  'EXAM_SCHEDULE_PUBLISHED',
  'EXAM_SCHEDULE_CHANGED',
  'DEBT_OVERLAP_WARNING',
  'JUSTIFICATION_SUBMITTED',
  'JUSTIFICATION_ACCEPTED',
  'JUSTIFICATION_REJECTED',
  'ABSENCE_THRESHOLD_WARNING',
  'ABSENCE_THRESHOLD_EXCEEDED',
  'PREFERENCE_CAMPAIGN_OPENED',
  'PREFERENCE_REMINDER',
  'PREFERENCE_SUBMITTED',
  'WORKLOAD_ASSIGNED',
  'WORKLOAD_UPDATED',
  'TEACHER_ABSENCE_TO_REGULARIZE',
  'ROOM_ASSIGNMENT_REQUESTED',
  'ROOM_ASSIGNMENT_APPROVED',
  'ROOM_ASSIGNMENT_REJECTED',
  // Legacy value kept so existing rows remain readable.
  'ABSENCE_THRESHOLD',
  'EXCLUSION_DECISION',
] as const;

export type NotificationType = (typeof NOTIFICATION_TYPES)[number];
