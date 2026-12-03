export const ROLES = ['DOYEN', 'CHEF_DE_DEPARTEMENT', 'STAFF', 'TEACHER', 'STUDENT'] as const;

export type Role = (typeof ROLES)[number];

export type UserStatus = 'ACTIVE' | 'PENDING_APPROVAL' | 'INACTIVE';

export type Permission = 'timetable.read' | 'room_availability.read';

export const PUBLIC_ROLES = ['STUDENT', 'TEACHER'] as const;

export type PublicRole = (typeof PUBLIC_ROLES)[number];

export type SessionStatus = 'SCHEDULED' | 'CANCELLED';

export type AttendanceStatus = 'PRESENT' | 'ABSENT' | 'LATE' | 'EXCUSED';

export const ROLE_LABELS: Record<Role, string> = {
  DOYEN: 'Doyen',
  CHEF_DE_DEPARTEMENT: 'Chef de département',
  STAFF: 'Personnel',
  TEACHER: 'Enseignant',
  STUDENT: 'Étudiant',
};

export const STATUS_LABELS: Record<UserStatus, string> = {
  ACTIVE: 'Actif',
  PENDING_APPROVAL: 'En attente de validation',
  INACTIVE: 'Inactif',
};

export const PERMISSION_LABELS: Record<Permission, string> = {
  'timetable.read': 'Consulter l’emploi du temps',
  'room_availability.read': 'Consulter la disponibilité des salles',
};

export const ATTENDANCE_LABELS: Record<AttendanceStatus, string> = {
  PRESENT: 'Présent',
  ABSENT: 'Absent',
  LATE: 'Retard',
  EXCUSED: 'Excusé',
};

export type AcademicGroup = {
  id: string;
  departmentId: string;
  name: string;
};

export type Department = {
  id: string;
  name: string;
  chefId: string | null;
  chefName: string | null;
  groups: AcademicGroup[];
};

export type AppUser = {
  id: string;
  name: string;
  firstName: string;
  lastName: string;
  email: string;
  image: string | null;
  role: Role;
  status: UserStatus;
  departmentId: string | null;
  departmentName: string | null;
  groupId: string | null;
  groupName: string | null;
  supervisorId: string | null;
  supervisorName: string | null;
  permissions: Permission[];
  createdAt: string;
};

export type Room = {
  id: string;
  name: string;
  building: string | null;
  capacity: number | null;
  departmentId: string | null;
};

export type Course = {
  id: string;
  code: string;
  name: string;
  departmentId: string;
};

export type TimetableSession = {
  id: string;
  courseId: string;
  courseCode: string;
  courseName: string;
  departmentId: string;
  teacherId: string;
  teacherName: string;
  groupId: string;
  groupName: string;
  roomId: string;
  roomName: string;
  startsAt: string;
  endsAt: string;
  status: SessionStatus;
};

export type GroupStudent = {
  id: string;
  firstName: string;
  lastName: string;
  name: string;
  email: string;
};

export type AttendanceRecord = {
  studentId: string;
  firstName: string;
  lastName: string;
  name: string;
  status: AttendanceStatus;
  recordedAt: string;
};

export type SessionSheet = {
  session: TimetableSession;
  students: GroupStudent[];
  records: AttendanceRecord[];
};

export type AttendanceSummary = {
  courseCode: string;
  courseName: string;
  total: number;
  present: number;
  late: number;
  absent: number;
  excused: number;
  rate: number;
};

export type StudentAttendanceHistory = {
  sessionId: string;
  courseCode: string;
  courseName: string;
  startsAt: string;
  status: AttendanceStatus;
};

export type MyAttendance = {
  summary: AttendanceSummary[];
  history: StudentAttendanceHistory[];
};

export type AttendanceStat = {
  studentId: string;
  studentName: string;
  groupId: string;
  groupName: string;
  courseCode: string;
  courseName: string;
  total: number;
  present: number;
  late: number;
  absent: number;
  excused: number;
  rate: number;
};

export type MaterialVersion = {
  id: string;
  materialId: string;
  version: number;
  objectKey: string;
  fileName: string;
  contentType: string;
  size: number;
  uploadedById: string;
  createdAt: string;
};

export type Material = {
  id: string;
  courseId: string;
  courseCode: string;
  courseName: string;
  departmentId: string;
  groupId: string;
  groupName: string;
  title: string;
  description: string | null;
  createdById: string;
  createdByName: string;
  createdAt: string;
  versions: MaterialVersion[];
};

export type TeachingPair = {
  courseId: string;
  courseCode: string;
  courseName: string;
  groupId: string;
  groupName: string;
  departmentId: string;
};

export type Grade = {
  id: string;
  studentId: string;
  studentName: string;
  studentEmail: string;
  groupId: string | null;
  groupName: string | null;
  courseCode: string;
  courseName: string;
  grade: number;
  credits: number;
  semester: string;
  academicYear: string;
  source: string;
  syncedAt: string;
};

export function isAdminRole(role: Role | string): boolean {
  return role === 'DOYEN' || role === 'CHEF_DE_DEPARTEMENT';
}

export function displayName(user: Pick<AppUser, 'firstName' | 'lastName' | 'name'>): string {
  return `${user.firstName} ${user.lastName}`.trim() || user.name;
}
