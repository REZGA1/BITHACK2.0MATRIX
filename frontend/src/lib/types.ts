export const ROLES = [
  'DOYEN',
  'CHEF_DE_DEPARTEMENT',
  'STAFF',
  'TEACHER',
  'STUDENT',
  'RECTORAT',
] as const;

export type Role = (typeof ROLES)[number];

export type UserStatus = 'ACTIVE' | 'PENDING_APPROVAL' | 'INACTIVE';

export type Permission = 'timetable.read' | 'room_availability.read';

export type SessionStatus = 'SCHEDULED' | 'CANCELLED';

export type SessionType = 'LECTURE' | 'TUTORIAL' | 'PRACTICAL';

export type Semester = 'S1' | 'S2';

export type WeekParity = 'ALL' | 'A' | 'B';

export type CalendarEntryType = 'SEMESTER' | 'HOLIDAY' | 'VACATION' | 'RAMADAN' | 'EXAM';

export type AttendanceStatus = 'PRESENT' | 'ABSENT' | 'LATE' | 'EXCUSED';

export type AttendanceMode = 'MANUAL' | 'QR';

export type JustificationStatus = 'PENDING' | 'ACCEPTED' | 'REJECTED';

export type ResourceCategory = 'COURSE' | 'TUTORIAL' | 'PRACTICAL' | 'EXAM' | 'BIBLIOGRAPHY';

export type NotificationType =
  | 'TIMETABLE_PUBLISHED'
  | 'TIMETABLE_CHANGED'
  | 'SESSION_CANCELLED'
  | 'TEACHER_ABSENCE'
  | 'REPLACEMENT_ASSIGNED'
  | 'MAKEUP_SESSION'
  | 'EXAM_SCHEDULE_PUBLISHED'
  | 'EXAM_SCHEDULE_CHANGED'
  | 'DEBT_OVERLAP_WARNING'
  | 'JUSTIFICATION_SUBMITTED'
  | 'JUSTIFICATION_ACCEPTED'
  | 'JUSTIFICATION_REJECTED'
  | 'ABSENCE_THRESHOLD_WARNING'
  | 'ABSENCE_THRESHOLD_EXCEEDED'
  | 'ABSENCE_THRESHOLD'
  | 'EXCLUSION_DECISION'
  | 'ROOM_ASSIGNMENT_REQUESTED'
  | 'ROOM_ASSIGNMENT_APPROVED'
  | 'ROOM_ASSIGNMENT_REJECTED';

export const ROLE_LABELS: Record<Role, string> = {
  DOYEN: 'Doyen',
  CHEF_DE_DEPARTEMENT: 'Chef de département',
  STAFF: 'Personnel',
  TEACHER: 'Enseignant',
  STUDENT: 'Étudiant',
  RECTORAT: 'Rectorat',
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
  faculty: string | null;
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
  faculty: string | null;
  groupId: string | null;
  groupName: string | null;
  subgroup: string | null;
  specialization: string | null;
  level: string | null;
  section: string | null;
  supervisorId: string | null;
  supervisorName: string | null;
  permissions: Permission[];
  createdAt: string;
};

export type RoomType = 'AMPHI' | 'TD' | 'TP' | 'LABO';

export type RoomStatus = 'AVAILABLE' | 'MAINTENANCE';

export type Room = {
  id: string;
  name: string;
  building: string | null;
  capacity: number | null;
  type: RoomType;
  status: RoomStatus;
  equipment: string | null;
  departmentId: string | null;
  departmentName: string | null;
  attributedById: string | null;
  attributedByName: string | null;
  attributedAt: string | null;
};

export type TimetableFilters = {
  groups: AcademicGroup[];
  teachers: Array<{ id: string; name: string }>;
  rooms: Room[];
};

export type RoomOccupancyEntry = {
  kind: 'COURSE' | 'EXAM';
  id: string;
  title: string;
  groupName: string;
  groupSection: string | null;
  teacherName: string | null;
  startsAt: string;
  endsAt: string;
};

export type RoomOccupancySlot = {
  start: string;
  end: string;
  entries: RoomOccupancyEntry[];
};

export type RoomOccupancyDay = {
  date: string;
  label: string;
  blockedBy: string | null;
  slots: RoomOccupancySlot[];
};

export type RoomOccupancy = {
  room: Room;
  weekStart: string;
  weekEnd: string;
  totalSlots: number;
  occupiedSlots: number;
  freeSlots: number;
  occupancyRate: number;
  days: RoomOccupancyDay[];
};

export type Course = {
  id: string;
  code: string;
  name: string;
  level: string | null;
  teachingHours: number | null;
  absenceThreshold: number;
  countAbsences: boolean;
  countLectures: boolean;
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
  originalTeacherName: string;
  replacementTeacherId: string | null;
  replacementTeacherName: string | null;
  groupId: string;
  groupName: string;
  groupSpecialization: string | null;
  groupSection: string | null;
  roomId: string;
  roomName: string;
  startsAt: string;
  endsAt: string;
  sessionType: SessionType;
  semester: Semester;
  status: SessionStatus;
  isPublished: boolean;
  weekParity: WeekParity;
  subgroup: string | null;
  originalSessionId: string | null;
  originalSessionStartsAt: string | null;
  attendanceOpenedAt: string | null;
  attendanceClosedAt: string | null;
  teacherAbsencePresumedAt: string | null;
  isDebt: boolean;
  debtId: string | null;
  debtGroupName: string | null;
  requiresChoice: boolean;
  selected: boolean;
};

export type CalendarEntry = {
  id: string;
  name: string;
  type: CalendarEntryType;
  startsAt: string;
  endsAt: string;
  departmentId: string | null;
};

export type TimetableResponse = {
  sessions: TimetableSession[];
  calendar: CalendarEntry[];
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
  attendanceDeadline: string;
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
  endsAt: string;
  counted: boolean;
  justificationId: string | null;
  justificationStatus: JustificationStatus | null;
  justificationReason: string | null;
  justificationSubmittedAt: string | null;
  justificationDeadline: string;
};

export type ModuleAbsenceRate = {
  courseId: string;
  courseCode: string;
  courseName: string;
  threshold: number;
  countAbsences: boolean;
  countLectures: boolean;
  total: number;
  countedTotal: number;
  absent: number;
  justified: number;
  countedAbsences: number;
  rate: number;
};

export type OverallAbsenceRate = {
  total: number;
  absent: number;
  justified: number;
  rawTotal: number;
  rawAbsent: number;
  rate: number;
};

export type AbsenceAlert = {
  id: string;
  courseId: string;
  level: 'WARNING' | 'EXCEEDED';
  threshold: number;
  triggeredAt: string;
};

export type MyAttendance = {
  summary: AttendanceSummary[];
  history: StudentAttendanceHistory[];
  absences: StudentAttendanceHistory[];
  absenceRates: ModuleAbsenceRate[];
  overallAbsenceRate: OverallAbsenceRate;
  alerts: AbsenceAlert[];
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
  coefficient: number;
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
  studentReason: string | null;
  reason: string | null;
  submittedAt: string;
  reviewedAt: string | null;
  reviewedByName: string | null;
};

export type ExamRoomInfo = {
  roomId: string;
  roomName: string;
  building: string | null;
  section: string | null;
  subgroup: string | null;
};

export type Exam = {
  id: string;
  courseId: string;
  courseCode: string;
  courseName: string;
  groupId: string;
  groupName: string;
  groupSection: string | null;
  startsAt: string;
  endsAt: string;
  semester: Semester;
  status: SessionStatus;
  isPublished: boolean;
  notes: string | null;
  isDebt: boolean;
  roomId: string | null;
  roomName: string | null;
  roomBuilding: string | null;
  rooms: ExamRoomInfo[];
};

export type ExamInvigilatorInfo = {
  examId: string;
  teacherId: string;
  teacherName: string;
  roomId: string | null;
};

export type ManagedExam = {
  id: string;
  courseId: string;
  courseCode: string;
  courseName: string;
  departmentId: string;
  groupId: string;
  groupName: string;
  groupSection: string | null;
  groupSpecialization: string | null;
  startsAt: string;
  endsAt: string;
  semester: Semester;
  status: SessionStatus;
  isPublished: boolean;
  notes: string | null;
  rooms: ExamRoomInfo[];
  invigilators: ExamInvigilatorInfo[];
};

export type ExamRoomProposal = {
  id: string;
  name: string;
  building: string | null;
  capacity: number | null;
  departmentId: string | null;
};

export type ExamTeacherProposal = {
  id: string;
  name: string;
  firstName: string;
  lastName: string;
  departmentId: string | null;
  isCourseTeacher: boolean;
};

export type DebtSession = TimetableSession & {
  selected: boolean;
  requiresChoice: boolean;
  overlaps: {
    sessionId: string;
    courseCode: string;
    startsAt: string;
    endsAt: string;
  }[];
};

export type Debt = {
  id: string;
  studentId: string;
  courseId: string;
  courseCode: string;
  courseName: string;
  groupId: string;
  groupName: string;
  groupLevel: string | null;
  groupSection: string | null;
  semester: Semester;
  status: 'ACTIVE' | 'CLOSED';
  createdAt: string;
  sessions: DebtSession[];
  hasConflict: boolean;
};

export type ExclusionDecision = {
  id: string;
  status: 'PROPOSED' | 'CONFIRMED' | 'REJECTED';
  reason: string | null;
  decisionNumber: string;
  verificationCode: string;
  issuedAt: string | null;
  createdAt: string;
  canDownload: boolean;
  fileName: string;
};

export type StudentJustification = Justification & { deadline: string };

export type NotificationPreferences = {
  emailEnabled: boolean;
  email: string | null;
  emailConfigured: boolean;
  inAppEnabled: boolean;
};

export function isAdminRole(role: Role | string): boolean {
  return role === 'DOYEN' || role === 'CHEF_DE_DEPARTEMENT';
}

export function displayName(user: Pick<AppUser, 'firstName' | 'lastName' | 'name'>): string {
  return `${user.firstName} ${user.lastName}`.trim() || user.name;
}
