export const ROLES = ['DOYEN', 'RECTORAT', 'CHEF_DE_DEPARTEMENT', 'STAFF', 'TEACHER', 'STUDENT'] as const;

export type Role = (typeof ROLES)[number];

export type UserStatus = 'ACTIVE' | 'PENDING_APPROVAL' | 'INACTIVE';

export type Permission = 'timetable.read' | 'room_availability.read';

export type SessionStatus = 'SCHEDULED' | 'CANCELLED';

export type SessionType = 'LECTURE' | 'TUTORIAL' | 'PRACTICAL';

export type Semester = 'S1' | 'S2';

export type AttendanceStatus = 'PRESENT' | 'ABSENT' | 'LATE' | 'EXCUSED';

export type AttendanceMode = 'MANUAL' | 'QR';

export type JustificationStatus = 'PENDING' | 'ACCEPTED' | 'REJECTED';

export type ResourceCategory = 'COURSE' | 'TUTORIAL' | 'PRACTICAL' | 'EXAM' | 'BIBLIOGRAPHY';

export type NotificationType =
  | 'TIMETABLE_PUBLISHED'
  | 'TIMETABLE_CHANGED'
  | 'JUSTIFICATION_SUBMITTED'
  | 'JUSTIFICATION_ACCEPTED'
  | 'JUSTIFICATION_REJECTED'
  | 'ABSENCE_THRESHOLD'
  | 'TEACHER_ABSENCE_RECORDED';

export const ROLE_LABELS: Record<Role, string> = {
  DOYEN: 'Doyen',
  RECTORAT: 'Rectorat',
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

export const SESSION_TYPE_LABELS: Record<SessionType, string> = {
  LECTURE: 'Cours magistral',
  TUTORIAL: 'Travaux dirigés',
  PRACTICAL: 'Travaux pratiques',
};

export const SEMESTER_LABELS: Record<Semester, string> = {
  S1: 'Semestre 1',
  S2: 'Semestre 2',
};

export const JUSTIFICATION_STATUS_LABELS: Record<JustificationStatus, string> = {
  PENDING: 'En attente',
  ACCEPTED: 'Accepté',
  REJECTED: 'Refusé',
};

export const RESOURCE_CATEGORY_LABELS: Record<ResourceCategory, string> = {
  COURSE: 'Cours',
  TUTORIAL: 'Travaux dirigés',
  PRACTICAL: 'Travaux pratiques',
  EXAM: 'Annales d’examen',
  BIBLIOGRAPHY: 'Bibliographie',
};

export type AcademicGroup = {
  id: string;
  departmentId: string;
  name: string;
  specialization: string | null;
  level: string | null;
  section: string | null;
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
  registrationNumber: string | null;
  image: string | null;
  role: Role;
  status: UserStatus;
  departmentId: string | null;
  departmentName: string | null;
  groupId: string | null;
  groupName: string | null;
  specialization: string | null;
  level: string | null;
  section: string | null;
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
  level: string | null;
  teachingHours: number | null;
  absenceThreshold: number;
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
  sessionType: SessionType;
  semester: Semester;
  status: SessionStatus;
  isPublished: boolean;
};

export type GroupStudent = {
  id: string;
  firstName: string;
  lastName: string;
  name: string;
  email: string;
};

export type AttendanceRecord = {
  attendanceId: string;
  studentId: string;
  firstName: string;
  lastName: string;
  name: string;
  status: AttendanceStatus;
  mode: AttendanceMode;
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
  attendanceId: string;
  sessionId: string;
  courseId: string;
  courseCode: string;
  courseName: string;
  sessionType: SessionType;
  startsAt: string;
  status: AttendanceStatus;
  mode: AttendanceMode;
  justificationStatus: JustificationStatus | null;
  justificationReason: string | null;
  justificationSubmittedAt: string | null;
};

export type ModuleAbsenceRate = {
  courseId: string;
  courseCode: string;
  courseName: string;
  threshold: number;
  total: number;
  absent: number;
  justified: number;
  rate: number;
};

export type OverallAbsenceRate = {
  total: number;
  absent: number;
  justified: number;
  rate: number;
};

export type MyAttendance = {
  summary: AttendanceSummary[];
  history: StudentAttendanceHistory[];
  absences: StudentAttendanceHistory[];
  absenceRates: ModuleAbsenceRate[];
  overallAbsenceRate: OverallAbsenceRate;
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
  courseLevel: string | null;
  departmentId: string;
  groupId: string;
  groupName: string;
  title: string;
  description: string | null;
  category: ResourceCategory;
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

export type AppNotification = {
  id: string;
  type: NotificationType;
  title: string;
  message: string;
  relatedEntityId: string | null;
  readAt: string | null;
  createdAt: string;
};

export type Justification = {
  id: string;
  attendanceId: string;
  studentId: string;
  studentName: string;
  studentEmail: string;
  courseId: string;
  courseCode: string;
  courseName: string;
  sessionId: string;
  sessionStartsAt: string;
  departmentId: string;
  objectKey: string;
  fileName: string;
  contentType: string;
  size: number;
  status: JustificationStatus;
  reason: string | null;
  submittedAt: string;
  reviewedAt: string | null;
  reviewedByName: string | null;
};

export function isAdminRole(role: Role | string): boolean {
  return role === 'DOYEN' || role === 'CHEF_DE_DEPARTEMENT';
}

export function displayName(user: Pick<AppUser, 'firstName' | 'lastName' | 'name'>): string {
  return `${user.firstName} ${user.lastName}`.trim() || user.name;
}
