export const ROLES = ['DOYEN', 'CHEF_DE_DEPARTEMENT', 'STAFF', 'TEACHER', 'STUDENT'] as const;

export type Role = (typeof ROLES)[number];

export const USER_STATUSES = ['ACTIVE', 'PENDING_APPROVAL', 'INACTIVE'] as const;

export type UserStatus = (typeof USER_STATUSES)[number];

export const PUBLIC_ROLES = ['STUDENT', 'TEACHER'] as const;

export type PublicRole = (typeof PUBLIC_ROLES)[number];

export const PERMISSIONS = ['timetable.read', 'room_availability.read'] as const;

export type Permission = (typeof PERMISSIONS)[number];

export const DEFAULT_STAFF_PERMISSIONS: Permission[] = ['timetable.read'];

export const ADMIN_ROLES: Role[] = ['DOYEN', 'CHEF_DE_DEPARTEMENT'];

export const SESSION_STATUSES = ['SCHEDULED', 'CANCELLED'] as const;

export type SessionStatus = (typeof SESSION_STATUSES)[number];

export const ATTENDANCE_STATUSES = ['PRESENT', 'ABSENT', 'LATE', 'EXCUSED'] as const;

export type AttendanceStatus = (typeof ATTENDANCE_STATUSES)[number];
