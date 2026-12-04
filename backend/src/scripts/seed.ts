import dns from 'node:dns';
import { and, eq, inArray, like } from 'drizzle-orm';
import { hashPassword } from 'better-auth/crypto';
import { PutObjectCommand } from '@aws-sdk/client-s3';
import { db, pool } from '../shared/db.js';
import { s3, UPLOADS_BUCKET } from '../shared/storage.js';
import { account, user } from '../modules/auth/auth.schema.js';
import type { Permission, Role, UserStatus } from '../modules/auth/auth.constants.js';
import { academicGroup, department } from '../modules/departments/departments.schema.js';
import { classSession, course, room } from '../modules/timetable/timetable.schema.js';
import { absenceAlert, attendanceRecord } from '../modules/attendance/attendance.schema.js';
import { evaluateAbsenceThreshold } from '../modules/attendance/absence-alerts.service.js';
import { appNotification } from '../modules/notifications/notifications.schema.js';
import { createNotificationsForUsers } from '../modules/notifications/notifications.repository.js';
import { material, materialVersion } from '../modules/materials/materials.schema.js';
import { progressGrade } from '../modules/grades/grades.schema.js';
import { academicCalendarEntry } from '../modules/calendar/calendar.schema.js';
import { debtSessionChoice, studentDebt } from '../modules/debts/debts.schema.js';
import { exclusionDecision } from '../modules/decisions/decisions.schema.js';
import { exam, examRoom } from '../modules/exams/exams.schema.js';
import { createTextPdf } from '../shared/pdf.js';
import type { WeekParity } from '../modules/auth/auth.constants.js';

dns.setDefaultResultOrder('ipv4first');

const demoDoyenPassword = process.env.DEMO_DOYEN_PASSWORD ?? 'Doyen';
// Initial demo passwords follow the rule: the student's first name for
// students, and the first-name portion for the other provisioned accounts.
const semester = 'S1';
const academicYear = '2026-2027';

type SeedUser = {
  id: string;
  firstName: string;
  lastName: string;
  email: string;
  registrationNumber?: string;
  role: Role;
  status: UserStatus;
  departmentId: string | null;
  groupId: string | null;
  subgroup?: string | null;
  supervisorId: string | null;
  permissions: Permission[];
  password: string;
};

const departments = [
  { id: 'demo-dept-info', name: 'Informatique', faculty: 'Faculté des Sciences' },
  { id: 'demo-dept-math', name: 'Mathématiques', faculty: 'Faculté des Sciences' },
];

const groups = [
  {
    id: 'demo-group-l3a',
    departmentId: 'demo-dept-info',
    name: 'L3 Informatique A',
    specialization: 'Informatique',
    level: 'Licence 3',
    section: 'A',
  },
  {
    id: 'demo-group-l3b',
    departmentId: 'demo-dept-info',
    name: 'L3 Informatique B',
    specialization: 'Informatique',
    level: 'Licence 3',
    section: 'B',
  },
  {
    id: 'demo-group-m1',
    departmentId: 'demo-dept-math',
    name: 'M1 Mathématiques',
    specialization: 'Mathématiques',
    level: 'Master 1',
    section: 'Unique',
  },
];

const rooms = [
  {
    id: 'demo-room-b12',
    name: 'B12',
    building: 'Bâtiment B',
    capacity: 40,
    departmentId: 'demo-dept-info',
  },
  {
    id: 'demo-room-b14',
    name: 'B14',
    building: 'Bâtiment B',
    capacity: 30,
    departmentId: 'demo-dept-info',
  },
  {
    id: 'demo-room-a101',
    name: 'A101',
    building: 'Bâtiment A',
    capacity: 60,
    departmentId: null,
  },
  {
    id: 'demo-room-c201',
    name: 'C201',
    building: 'Bâtiment C',
    capacity: 35,
    departmentId: 'demo-dept-math',
  },
];

const courses = [
  {
    id: 'demo-course-inf301',
    code: 'INF301',
    name: 'Développement Web',
    level: 'Licence 3',
    teachingHours: 42,
    absenceThreshold: 5,
    countAbsences: true,
    countLectures: false,
    departmentId: 'demo-dept-info',
  },
  {
    id: 'demo-course-inf302',
    code: 'INF302',
    name: 'Bases de données',
    level: 'Licence 3',
    teachingHours: 36,
    absenceThreshold: 5,
    countAbsences: true,
    // The department enabled lecture counting for this module (RG-12).
    countLectures: true,
    departmentId: 'demo-dept-info',
  },
  {
    id: 'demo-course-inf303',
    code: 'INF303',
    name: 'Algorithmique avancée',
    level: 'Licence 3',
    teachingHours: 30,
    absenceThreshold: 5,
    countAbsences: true,
    countLectures: false,
    departmentId: 'demo-dept-info',
  },
  {
    id: 'demo-course-mat201',
    code: 'MAT201',
    name: 'Analyse numérique',
    level: 'Master 1',
    teachingHours: 36,
    absenceThreshold: 5,
    countAbsences: true,
    countLectures: false,
    departmentId: 'demo-dept-math',
  },
  {
    id: 'demo-course-mat202',
    code: 'MAT202',
    name: 'Probabilités et statistiques',
    level: 'Master 1',
    teachingHours: 30,
    absenceThreshold: 5,
    countAbsences: true,
    countLectures: false,
    departmentId: 'demo-dept-math',
  },
];

const users: SeedUser[] = [
  {
    id: 'demo-doyen',
    firstName: 'Mokhtar',
    lastName: 'Badji',
    email: 'doyen@gmail.com',
    role: 'DOYEN',
    status: 'ACTIVE',
    departmentId: null,
    groupId: null,
    supervisorId: null,
    permissions: [],
    password: demoDoyenPassword,
  },
  {
    id: 'demo-chef-info',
    firstName: 'Amel',
    lastName: 'Benali',
    email: 'chef.info@demo.test',
    role: 'CHEF_DE_DEPARTEMENT',
    status: 'ACTIVE',
    departmentId: 'demo-dept-info',
    groupId: null,
    supervisorId: 'demo-doyen',
    permissions: [],
    password: 'Amel',
  },
  {
    id: 'demo-chef-math',
    firstName: 'Karim',
    lastName: 'Haddad',
    email: 'chef.math@demo.test',
    role: 'CHEF_DE_DEPARTEMENT',
    status: 'ACTIVE',
    departmentId: 'demo-dept-math',
    groupId: null,
    supervisorId: 'demo-doyen',
    permissions: [],
    password: 'Karim',
  },
  {
    id: 'demo-staff-info',
    firstName: 'Sara',
    lastName: 'Mansouri',
    email: 'staff.info@demo.test',
    role: 'STAFF',
    status: 'ACTIVE',
    departmentId: 'demo-dept-info',
    groupId: null,
    supervisorId: 'demo-chef-info',
    permissions: ['timetable.read', 'room_availability.read'],
    password: 'Sara',
  },
  {
    id: 'demo-teacher-info',
    firstName: 'Yacine',
    lastName: 'Brahimi',
    email: 'teacher.info@demo.test',
    role: 'TEACHER',
    status: 'ACTIVE',
    departmentId: 'demo-dept-info',
    groupId: null,
    supervisorId: null,
    permissions: [],
    password: 'Yacine',
  },
  {
    id: 'demo-teacher2-info',
    firstName: 'Nadia',
    lastName: 'Cherif',
    email: 'teacher2.info@demo.test',
    role: 'TEACHER',
    status: 'ACTIVE',
    departmentId: 'demo-dept-info',
    groupId: null,
    supervisorId: null,
    permissions: [],
    password: 'Nadia',
  },
  {
    id: 'demo-teacher-math',
    firstName: 'Omar',
    lastName: 'Zerrouki',
    email: 'teacher.math@demo.test',
    role: 'TEACHER',
    status: 'ACTIVE',
    departmentId: 'demo-dept-math',
    groupId: null,
    supervisorId: null,
    permissions: [],
    password: 'Omar',
  },
  {
    id: 'demo-student',
    firstName: 'Lina',
    lastName: 'Bouzid',
    email: '12345@students.local',
    registrationNumber: '12345',
    role: 'STUDENT',
    status: 'ACTIVE',
    departmentId: 'demo-dept-info',
    groupId: 'demo-group-l3a',
    subgroup: 'A',
    supervisorId: null,
    permissions: [],
    password: 'Lina',
  },
  {
    id: 'demo-student-2',
    firstName: 'Yasmine',
    lastName: 'Kaci',
    email: '12346@students.local',
    registrationNumber: '12346',
    role: 'STUDENT',
    status: 'ACTIVE',
    departmentId: 'demo-dept-info',
    groupId: 'demo-group-l3a',
    subgroup: 'A',
    supervisorId: null,
    permissions: [],
    password: 'Yasmine',
  },
  {
    id: 'demo-student-3',
    firstName: 'Sami',
    lastName: 'Belkacem',
    email: '12347@students.local',
    registrationNumber: '12347',
    role: 'STUDENT',
    status: 'ACTIVE',
    departmentId: 'demo-dept-info',
    groupId: 'demo-group-l3a',
    supervisorId: null,
    permissions: [],
    password: 'Sami',
  },
  {
    id: 'demo-student-4',
    firstName: 'Imane',
    lastName: 'Saidi',
    email: '12348@students.local',
    registrationNumber: '12348',
    role: 'STUDENT',
    status: 'ACTIVE',
    departmentId: 'demo-dept-info',
    groupId: 'demo-group-l3a',
    supervisorId: null,
    permissions: [],
    password: 'Imane',
  },
  {
    id: 'demo-student-5',
    firstName: 'Anis',
    lastName: 'Meziane',
    email: '12349@students.local',
    registrationNumber: '12349',
    role: 'STUDENT',
    status: 'ACTIVE',
    departmentId: 'demo-dept-info',
    groupId: 'demo-group-l3a',
    supervisorId: null,
    permissions: [],
    password: 'Anis',
  },
  {
    id: 'demo-student-6',
    firstName: 'Rania',
    lastName: 'Bensalem',
    email: '12350@students.local',
    registrationNumber: '12350',
    role: 'STUDENT',
    status: 'ACTIVE',
    departmentId: 'demo-dept-info',
    groupId: 'demo-group-l3a',
    supervisorId: null,
    permissions: [],
    password: 'Rania',
  },
  {
    id: 'demo-student-7',
    firstName: 'Walid',
    lastName: 'Ait',
    email: '12351@students.local',
    registrationNumber: '12351',
    role: 'STUDENT',
    status: 'ACTIVE',
    departmentId: 'demo-dept-info',
    groupId: 'demo-group-l3b',
    supervisorId: null,
    permissions: [],
    password: 'Walid',
  },
  {
    id: 'demo-student-8',
    firstName: 'Nesrine',
    lastName: 'Boukhalfa',
    email: '12352@students.local',
    registrationNumber: '12352',
    role: 'STUDENT',
    status: 'ACTIVE',
    departmentId: 'demo-dept-info',
    groupId: 'demo-group-l3b',
    supervisorId: null,
    permissions: [],
    password: 'Nesrine',
  },
  {
    id: 'demo-student-9',
    firstName: 'Hicham',
    lastName: 'Rahmani',
    email: '12353@students.local',
    registrationNumber: '12353',
    role: 'STUDENT',
    status: 'ACTIVE',
    departmentId: 'demo-dept-info',
    groupId: 'demo-group-l3b',
    supervisorId: null,
    permissions: [],
    password: 'Hicham',
  },
  {
    id: 'demo-student-10',
    firstName: 'Meriem',
    lastName: 'Lounis',
    email: '12354@students.local',
    registrationNumber: '12354',
    role: 'STUDENT',
    status: 'ACTIVE',
    departmentId: 'demo-dept-math',
    groupId: 'demo-group-m1',
    supervisorId: null,
    permissions: [],
    password: 'Meriem',
  },
  {
    id: 'demo-student-11',
    firstName: 'Sofiane',
    lastName: 'Belaid',
    email: '12355@students.local',
    registrationNumber: '12355',
    role: 'STUDENT',
    status: 'ACTIVE',
    departmentId: 'demo-dept-math',
    groupId: 'demo-group-m1',
    supervisorId: null,
    permissions: [],
    password: 'Sofiane',
  },
];

// Fixed, distinct portraits from the public Random User Generator portrait
// set. Avatars are read-only for every role; the seed is the only writer.
const seedAvatars: Record<string, string> = {
  'demo-doyen': 'https://randomuser.me/api/portraits/men/32.jpg',
  'demo-chef-info': 'https://randomuser.me/api/portraits/women/44.jpg',
  'demo-chef-math': 'https://randomuser.me/api/portraits/men/45.jpg',
  'demo-staff-info': 'https://randomuser.me/api/portraits/women/68.jpg',
  'demo-teacher-info': 'https://randomuser.me/api/portraits/men/12.jpg',
  'demo-teacher2-info': 'https://randomuser.me/api/portraits/women/21.jpg',
  'demo-teacher-math': 'https://randomuser.me/api/portraits/men/76.jpg',
  'demo-student': 'https://randomuser.me/api/portraits/women/65.jpg',
  'demo-student-2': 'https://randomuser.me/api/portraits/women/12.jpg',
  'demo-student-3': 'https://randomuser.me/api/portraits/men/22.jpg',
  'demo-student-4': 'https://randomuser.me/api/portraits/women/33.jpg',
  'demo-student-5': 'https://randomuser.me/api/portraits/men/54.jpg',
  'demo-student-6': 'https://randomuser.me/api/portraits/women/79.jpg',
  'demo-student-7': 'https://randomuser.me/api/portraits/men/61.jpg',
  'demo-student-8': 'https://randomuser.me/api/portraits/women/28.jpg',
  'demo-student-9': 'https://randomuser.me/api/portraits/men/83.jpg',
  'demo-student-10': 'https://randomuser.me/api/portraits/women/57.jpg',
  'demo-student-11': 'https://randomuser.me/api/portraits/men/48.jpg',
};

function startOfWeek(now: Date): Date {
  const date = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const day = date.getDay();
  const offset = day === 0 ? -6 : 1 - day;
  date.setDate(date.getDate() + offset);
  date.setHours(0, 0, 0, 0);
  return date;
}

function at(weekStart: Date, dayOffset: number, hour: number, minute: number): Date {
  const date = new Date(weekStart);
  date.setDate(date.getDate() + dayOffset);
  date.setHours(hour, minute, 0, 0);
  return date;
}

async function seedUsers(): Promise<void> {
  for (const entry of users) {
    await db
      .insert(user)
      .values({
        id: entry.id,
        name: `${entry.firstName} ${entry.lastName}`,
        firstName: entry.firstName,
        lastName: entry.lastName,
        email: entry.email,
        registrationNumber: entry.registrationNumber ?? null,
        emailVerified: true,
        image: seedAvatars[entry.id] ?? (entry.role === 'DOYEN' ? seedAvatars['demo-doyen'] : null),
        role: entry.role,
        status: entry.status,
        departmentId: entry.departmentId,
        groupId: entry.groupId,
        subgroup: entry.subgroup ?? null,
        supervisorId: entry.supervisorId,
        permissions: entry.permissions,
      })
      .onConflictDoUpdate({
        target: user.id,
        set: {
          name: `${entry.firstName} ${entry.lastName}`,
          firstName: entry.firstName,
          lastName: entry.lastName,
          email: entry.email,
          registrationNumber: entry.registrationNumber ?? null,
          image:
            seedAvatars[entry.id] ?? (entry.role === 'DOYEN' ? seedAvatars['demo-doyen'] : null),
          role: entry.role,
          status: entry.status,
          departmentId: entry.departmentId,
          groupId: entry.groupId,
          subgroup: entry.subgroup ?? null,
          supervisorId: entry.supervisorId,
          permissions: entry.permissions,
          updatedAt: new Date(),
        },
      });

    const passwordHash = await hashPassword(entry.password);
    const existingAccount = await db
      .select({ id: account.id })
      .from(account)
      .where(and(eq(account.userId, entry.id), eq(account.providerId, 'credential')))
      .limit(1);

    if (existingAccount[0]) {
      await db
        .update(account)
        .set({ password: passwordHash, updatedAt: new Date() })
        .where(eq(account.id, existingAccount[0].id));
    } else {
      await db.insert(account).values({
        id: `demo-account-${entry.id}`,
        accountId: entry.id,
        providerId: 'credential',
        userId: entry.id,
        password: passwordHash,
        updatedAt: new Date(),
      });
    }
  }
}

// The database allows exactly one Doyen. If an older dev Doyen already exists,
// reuse that account instead of deleting data, and apply the demo credentials
// requested for the presentation.
async function resolveDoyenIdentity(): Promise<void> {
  const existing = await db
    .select({ id: user.id, email: user.email })
    .from(user)
    .where(eq(user.role, 'DOYEN'))
    .limit(1);

  const existingDoyen = existing[0];
  if (!existingDoyen || existingDoyen.id === 'demo-doyen') {
    return;
  }

  const seedDoyen = users.find((entry) => entry.id === 'demo-doyen');
  if (!seedDoyen) {
    return;
  }

  const previousId = seedDoyen.id;
  seedDoyen.id = existingDoyen.id;
  for (const entry of users) {
    if (entry.supervisorId === previousId) {
      entry.supervisorId = existingDoyen.id;
    }
  }
}

async function seedAcademicData(): Promise<void> {
  for (const entry of departments) {
    await db
      .insert(department)
      .values(entry)
      .onConflictDoUpdate({
        target: department.id,
        set: { name: entry.name, faculty: entry.faculty },
      });
  }

  for (const entry of groups) {
    await db
      .insert(academicGroup)
      .values(entry)
      .onConflictDoUpdate({
        target: academicGroup.id,
        set: {
          departmentId: entry.departmentId,
          name: entry.name,
          specialization: entry.specialization,
          level: entry.level,
          section: entry.section,
        },
      });
  }

  for (const entry of rooms) {
    await db
      .insert(room)
      .values(entry)
      .onConflictDoUpdate({
        target: room.id,
        set: {
          name: entry.name,
          building: entry.building,
          capacity: entry.capacity,
          departmentId: entry.departmentId,
        },
      });
  }

  for (const entry of courses) {
    await db
      .insert(course)
      .values(entry)
      .onConflictDoUpdate({
        target: course.id,
        set: {
          code: entry.code,
          name: entry.name,
          level: entry.level,
          teachingHours: entry.teachingHours,
          absenceThreshold: entry.absenceThreshold,
          countAbsences: entry.countAbsences,
          countLectures: entry.countLectures,
          departmentId: entry.departmentId,
        },
      });
  }
}

const weekStart = startOfWeek(new Date());

type SeedSession = {
  id: string;
  courseId: string;
  teacherId: string;
  groupId: string;
  roomId: string;
  startsAt: Date;
  endsAt: Date;
  status?: 'SCHEDULED' | 'CANCELLED';
  sessionType?: 'LECTURE' | 'TUTORIAL' | 'PRACTICAL';
  weekParity?: WeekParity;
  subgroup?: string | null;
  replacementTeacherId?: string | null;
  originalSessionId?: string | null;
};

const sessions: SeedSession[] = [
  {
    id: 'demo-session-01',
    courseId: 'demo-course-inf301',
    teacherId: 'demo-teacher-info',
    groupId: 'demo-group-l3a',
    roomId: 'demo-room-b12',
    startsAt: at(weekStart, 0, 8, 0),
    endsAt: at(weekStart, 0, 10, 0),
  },
  {
    id: 'demo-session-02',
    courseId: 'demo-course-inf302',
    teacherId: 'demo-teacher2-info',
    groupId: 'demo-group-l3a',
    roomId: 'demo-room-b14',
    startsAt: at(weekStart, 0, 10, 15),
    endsAt: at(weekStart, 0, 12, 15),
  },
  {
    id: 'demo-session-03',
    courseId: 'demo-course-inf303',
    teacherId: 'demo-teacher-info',
    groupId: 'demo-group-l3b',
    roomId: 'demo-room-b12',
    startsAt: at(weekStart, 1, 8, 0),
    endsAt: at(weekStart, 1, 10, 0),
  },
  {
    id: 'demo-session-04',
    courseId: 'demo-course-inf301',
    teacherId: 'demo-teacher-info',
    groupId: 'demo-group-l3b',
    roomId: 'demo-room-a101',
    startsAt: at(weekStart, 1, 10, 15),
    endsAt: at(weekStart, 1, 12, 15),
  },
  {
    id: 'demo-session-05',
    courseId: 'demo-course-mat201',
    teacherId: 'demo-teacher-math',
    groupId: 'demo-group-m1',
    roomId: 'demo-room-c201',
    startsAt: at(weekStart, 2, 8, 0),
    endsAt: at(weekStart, 2, 10, 0),
  },
  {
    id: 'demo-session-06',
    courseId: 'demo-course-mat202',
    teacherId: 'demo-teacher-math',
    groupId: 'demo-group-m1',
    roomId: 'demo-room-c201',
    startsAt: at(weekStart, 2, 10, 15),
    endsAt: at(weekStart, 2, 12, 15),
  },
  {
    id: 'demo-session-07',
    courseId: 'demo-course-inf302',
    teacherId: 'demo-teacher2-info',
    groupId: 'demo-group-l3a',
    roomId: 'demo-room-b14',
    startsAt: at(weekStart, 3, 8, 0),
    endsAt: at(weekStart, 3, 10, 0),
  },
  {
    id: 'demo-session-08',
    courseId: 'demo-course-inf301',
    teacherId: 'demo-teacher-info',
    groupId: 'demo-group-l3a',
    roomId: 'demo-room-a101',
    startsAt: at(weekStart, 3, 10, 15),
    endsAt: at(weekStart, 3, 12, 15),
    replacementTeacherId: 'demo-teacher2-info',
  },
  {
    id: 'demo-session-09',
    courseId: 'demo-course-inf303',
    teacherId: 'demo-teacher-info',
    groupId: 'demo-group-l3a',
    roomId: 'demo-room-b12',
    startsAt: at(weekStart, 4, 8, 0),
    endsAt: at(weekStart, 4, 10, 0),
  },
  {
    id: 'demo-session-10',
    courseId: 'demo-course-mat201',
    teacherId: 'demo-teacher-math',
    groupId: 'demo-group-m1',
    roomId: 'demo-room-c201',
    startsAt: at(weekStart, 4, 10, 15),
    endsAt: at(weekStart, 4, 12, 15),
  },
  // Six historical INF302 sessions carry the demo absence counter above the
  // default threshold of 5 so the pre-warning and exceeded alerts can be shown.
  ...Array.from({ length: 6 }, (_, index): SeedSession => ({
    id: `demo-session-history-${index + 1}`,
    courseId: 'demo-course-inf302',
    teacherId: 'demo-teacher2-info',
    groupId: 'demo-group-l3a',
    roomId: 'demo-room-b14',
    startsAt: at(weekStart, -7 * (index + 1), 14, 0),
    endsAt: at(weekStart, -7 * (index + 1), 16, 0),
  })),
  // TP sub-group session (Bonus: advanced session formats).
  {
    id: 'demo-session-subgroup-a',
    courseId: 'demo-course-inf303',
    teacherId: 'demo-teacher-info',
    groupId: 'demo-group-l3a',
    roomId: 'demo-room-b12',
    startsAt: at(weekStart, 4, 14, 0),
    endsAt: at(weekStart, 4, 17, 0),
    sessionType: 'PRACTICAL',
    subgroup: 'A',
  },
  // Debt session in L3B. It overlaps the L3A INF301 session on Wednesday, so
  // the indebted student must choose which session to attend.
  {
    id: 'demo-session-debt-01',
    courseId: 'demo-course-inf303',
    teacherId: 'demo-teacher2-info',
    groupId: 'demo-group-l3b',
    roomId: 'demo-room-b14',
    startsAt: at(weekStart, 0, 8, 0),
    endsAt: at(weekStart, 0, 10, 0),
    sessionType: 'TUTORIAL',
  },
  // Cancelled session and its validated make-up session (Bonus).
  {
    id: 'demo-session-cancelled',
    courseId: 'demo-course-inf301',
    teacherId: 'demo-teacher-info',
    groupId: 'demo-group-l3a',
    roomId: 'demo-room-b12',
    startsAt: at(weekStart, -4, 8, 0),
    endsAt: at(weekStart, -4, 10, 0),
    status: 'CANCELLED',
  },
  {
    id: 'demo-session-makeup',
    courseId: 'demo-course-inf301',
    teacherId: 'demo-teacher-info',
    groupId: 'demo-group-l3a',
    roomId: 'demo-room-b12',
    startsAt: at(weekStart, 11, 8, 0),
    endsAt: at(weekStart, 11, 10, 0),
    originalSessionId: 'demo-session-cancelled',
  },
];

async function seedSessions(): Promise<void> {
  // Remove every demo-owned session (including sessions created by older demo
  // versions) so the seeded timetable is conflict-free. Real user sessions use
  // random UUIDs and are not touched.
  await db.delete(classSession).where(like(classSession.id, 'demo-session-%'));

  const now = new Date();
  await db.insert(classSession).values(
    sessions.map((entry, index) => {
      const past = entry.startsAt.getTime() < now.getTime();
      const closedAt = new Date(
        Math.min(entry.startsAt.getTime() + 15 * 60 * 1000, entry.endsAt.getTime()),
      );
      return {
        ...entry,
        status: entry.status ?? ('SCHEDULED' as const),
        sessionType:
          entry.sessionType ?? (['LECTURE', 'TUTORIAL', 'PRACTICAL'] as const)[index % 3],
        semester: 'S1' as const,
        weekParity: entry.weekParity ?? ('ALL' as const),
        subgroup: entry.subgroup ?? null,
        replacementTeacherId: entry.replacementTeacherId ?? null,
        originalSessionId: entry.originalSessionId ?? null,
        isPublished: true,
        // Seeded past sessions were "opened" by their teacher so the
        // teacher-presence sweep does not flag the whole demo timetable.
        attendanceOpenedAt: past ? entry.startsAt : null,
        attendanceClosedAt: past ? closedAt : null,
      };
    }),
  );

  // A live session for the QR demonstration. It is inserted separately so a
  // conflict at the current time does not fail the whole seed. The first group
  // whose group/teacher/room are free is used.
  const liveStartsAt = new Date(now.getTime() - 5 * 60 * 1000);
  const liveEndsAt = new Date(now.getTime() + 115 * 60 * 1000);
  const candidates = [
    {
      courseId: 'demo-course-inf301',
      teacherId: 'demo-teacher-info',
      groupId: 'demo-group-l3a',
      roomId: 'demo-room-a101',
      sessionType: 'LECTURE' as const,
    },
    {
      courseId: 'demo-course-inf303',
      teacherId: 'demo-teacher-info',
      groupId: 'demo-group-l3b',
      roomId: 'demo-room-b12',
      sessionType: 'TUTORIAL' as const,
    },
    {
      courseId: 'demo-course-mat201',
      teacherId: 'demo-teacher-math',
      groupId: 'demo-group-m1',
      roomId: 'demo-room-c201',
      sessionType: 'LECTURE' as const,
    },
  ];

  for (const candidate of candidates) {
    const conflict = sessions.some(
      (entry) =>
        entry.status !== 'CANCELLED' &&
        entry.startsAt.getTime() < liveEndsAt.getTime() &&
        entry.endsAt.getTime() > liveStartsAt.getTime() &&
        (entry.groupId === candidate.groupId ||
          entry.teacherId === candidate.teacherId ||
          entry.replacementTeacherId === candidate.teacherId ||
          entry.roomId === candidate.roomId),
    );
    if (conflict) {
      continue;
    }
    try {
      await db.insert(classSession).values({
        id: 'demo-session-live',
        ...candidate,
        startsAt: liveStartsAt,
        endsAt: liveEndsAt,
        status: 'SCHEDULED',
        semester: 'S1',
        weekParity: 'ALL',
        isPublished: true,
      });
      return;
    } catch {
      // Try the next group.
    }
  }

  console.warn('Live QR demo session skipped (no free group at the current time).');
}

const studentsByGroup = new Map<string, SeedUser[]>();
for (const entry of users) {
  if (entry.role === 'STUDENT' && entry.groupId) {
    const list = studentsByGroup.get(entry.groupId) ?? [];
    list.push(entry);
    studentsByGroup.set(entry.groupId, list);
  }
}

async function seedAttendance(): Promise<void> {
  const now = new Date();
  const latestPastL3A = sessions
    .filter(
      (entry) =>
        entry.groupId === 'demo-group-l3a' &&
        entry.status !== 'CANCELLED' &&
        entry.startsAt.getTime() <= now.getTime(),
    )
    .sort((a, b) => b.startsAt.getTime() - a.startsAt.getTime())[0];
  const records: {
    sessionId: string;
    studentId: string;
    status: 'PRESENT' | 'ABSENT' | 'LATE' | 'EXCUSED';
    mode: 'MANUAL';
    recordedById: string;
    recordedAt: Date;
  }[] = [];

  sessions.forEach((session, sessionIndex) => {
    if (session.startsAt.getTime() > now.getTime()) {
      return;
    }
    if (session.status === 'CANCELLED') {
      return;
    }

    const students = studentsByGroup.get(session.groupId) ?? [];
    students.forEach((student, index) => {
      let status: 'PRESENT' | 'ABSENT' | 'LATE' | 'EXCUSED' = 'PRESENT';
      const thresholdDemoAbsence =
        student.id === 'demo-student' &&
        (session.id.startsWith('demo-session-history-') || session.id === latestPastL3A?.id);
      // The first demo student has real absences so the justification and
      // threshold scenarios can be demonstrated immediately.
      if (thresholdDemoAbsence || (sessionIndex === 1 && index === 0)) {
        status = 'ABSENT';
      } else if (index > 0 && index % 9 === 0) {
        status = 'ABSENT';
      } else if (index > 0 && index % 7 === 0) {
        status = 'LATE';
      } else if (index > 0 && index % 11 === 0) {
        status = 'EXCUSED';
      }

      records.push({
        sessionId: session.id,
        studentId: student.id,
        status,
        mode: 'MANUAL',
        recordedById: session.teacherId,
        recordedAt: session.endsAt,
      });
    });
  });

  if (records.length > 0) {
    await db.insert(attendanceRecord).values(records);
  }
}

type SeedMaterial = {
  id: string;
  courseId: string;
  groupId: string;
  title: string;
  description: string;
  category: 'COURSE' | 'TUTORIAL' | 'PRACTICAL' | 'EXAM' | 'BIBLIOGRAPHY';
  createdById: string;
  versions: number;
};

const materials: SeedMaterial[] = [
  {
    id: 'demo-material-01',
    courseId: 'demo-course-inf301',
    groupId: 'demo-group-l3a',
    title: 'Chapitre 1 — HTML et CSS',
    description: 'Support de cours et exercices du chapitre 1.',
    category: 'COURSE',
    createdById: 'demo-teacher-info',
    versions: 2,
  },
  {
    id: 'demo-material-02',
    courseId: 'demo-course-inf302',
    groupId: 'demo-group-l3a',
    title: 'TD 1 — Requêtes SQL',
    description: 'Énoncé du premier TD.',
    category: 'TUTORIAL',
    createdById: 'demo-teacher2-info',
    versions: 2,
  },
  {
    id: 'demo-material-03',
    courseId: 'demo-course-mat201',
    groupId: 'demo-group-m1',
    title: 'Analyse numérique — notes de cours',
    description: 'Notes de cours et méthodes de résolution.',
    category: 'COURSE',
    createdById: 'demo-teacher-math',
    versions: 2,
  },
  {
    id: 'demo-material-04',
    courseId: 'demo-course-inf303',
    groupId: 'demo-group-l3b',
    title: 'Algorithmique — TD 1',
    description: 'Feuille de travaux dirigés réservée au groupe L3 B.',
    category: 'TUTORIAL',
    createdById: 'demo-teacher-info',
    versions: 1,
  },
  {
    id: 'demo-material-05',
    courseId: 'demo-course-inf302',
    groupId: 'demo-group-l3a',
    title: 'TP 1 — Requêtes SQL',
    description: 'Énoncé du premier travaux pratiques sur les requêtes SQL.',
    category: 'PRACTICAL',
    createdById: 'demo-teacher2-info',
    versions: 1,
  },
];

async function seedMaterials(): Promise<void> {
  await db.delete(material).where(
    inArray(
      material.id,
      materials.map((entry) => entry.id),
    ),
  );

  for (const entry of materials) {
    await db.insert(material).values({
      id: entry.id,
      courseId: entry.courseId,
      groupId: entry.groupId,
      title: entry.title,
      description: entry.description,
      category: entry.category,
      createdById: entry.createdById,
    });

    for (let version = 1; version <= entry.versions; version += 1) {
      const fileName = `support-v${version}.txt`;
      const objectKey = `materials/${entry.courseId}/${entry.id}/v${version}/${fileName}`;
      const content = Buffer.from(
        `${entry.title}\nVersion ${version}\n\nCe fichier est un exemple synthétique pour la démonstration du PUI.\n`,
        'utf8',
      );

      await s3.send(
        new PutObjectCommand({
          Bucket: UPLOADS_BUCKET,
          Key: objectKey,
          Body: content,
          ContentType: 'text/plain',
        }),
      );

      await db.insert(materialVersion).values({
        id: `demo-version-${entry.id}-${version}`,
        materialId: entry.id,
        version,
        objectKey,
        fileName,
        contentType: 'text/plain',
        size: content.length,
        uploadedById: entry.createdById,
      });
    }
  }
}

const courseByCode = new Map(courses.map((entry) => [entry.code, entry]));

const studentCourses: Record<string, string[]> = {
  'demo-group-l3a': ['INF301', 'INF302', 'INF303'],
  'demo-group-l3b': ['INF301', 'INF303'],
  'demo-group-m1': ['MAT201', 'MAT202'],
};

async function seedGrades(): Promise<void> {
  const studentIds = users.filter((entry) => entry.role === 'STUDENT').map((entry) => entry.id);
  await db.delete(progressGrade).where(inArray(progressGrade.studentId, studentIds));

  const values: (typeof progressGrade.$inferInsert)[] = [];
  const students = users.filter((entry) => entry.role === 'STUDENT');

  students.forEach((student, studentIndex) => {
    const codes = student.groupId ? (studentCourses[student.groupId] ?? []) : [];
    codes.forEach((code, courseIndex) => {
      const courseEntry = courseByCode.get(code);
      if (!courseEntry) {
        return;
      }

      const grade = 10.5 + ((studentIndex * 3 + courseIndex * 2) % 9);
      values.push({
        id: `demo-grade-${student.id}-${code}`,
        studentId: student.id,
        courseCode: courseEntry.code,
        courseName: courseEntry.name,
        grade: grade.toFixed(2),
        credits: courseIndex === 0 ? 6 : 5,
        semester,
        academicYear,
        source: 'PROGRES',
      });
    });
  });

  if (values.length > 0) {
    await db.insert(progressGrade).values(values);
  }
}

const calendarEntries = [
  {
    id: 'demo-calendar-ramadan',
    departmentId: null,
    name: 'Horaire du Ramadan',
    type: 'RAMADAN' as const,
    startsAt: new Date('2027-02-18T00:00:00+01:00'),
    endsAt: new Date('2027-03-19T23:59:59+01:00'),
  },
  {
    id: 'demo-calendar-winter',
    departmentId: null,
    name: 'Vacances d’hiver',
    type: 'VACATION' as const,
    startsAt: new Date('2026-12-20T00:00:00+01:00'),
    endsAt: new Date('2027-01-03T23:59:59+01:00'),
  },
  {
    id: 'demo-calendar-holiday',
    departmentId: null,
    name: 'Journée de l’Université',
    type: 'HOLIDAY' as const,
    startsAt: new Date('2026-12-15T00:00:00+01:00'),
    endsAt: new Date('2026-12-15T23:59:59+01:00'),
  },
];

async function seedCalendar(): Promise<void> {
  await db.delete(academicCalendarEntry).where(
    inArray(
      academicCalendarEntry.id,
      calendarEntries.map((entry) => entry.id),
    ),
  );
  await db.insert(academicCalendarEntry).values(calendarEntries);
}

const examWeek = at(weekStart, 21, 9, 0);

const exams = [
  {
    id: 'demo-exam-inf301',
    courseId: 'demo-course-inf301',
    groupId: 'demo-group-l3a',
    startsAt: new Date(examWeek),
    endsAt: new Date(examWeek.getTime() + 2 * 3600 * 1000),
  },
  {
    id: 'demo-exam-inf302',
    courseId: 'demo-course-inf302',
    groupId: 'demo-group-l3a',
    startsAt: at(weekStart, 22, 9, 0),
    endsAt: at(weekStart, 22, 11, 0),
  },
  {
    id: 'demo-exam-inf303',
    courseId: 'demo-course-inf303',
    groupId: 'demo-group-l3a',
    startsAt: at(weekStart, 23, 9, 0),
    endsAt: at(weekStart, 23, 11, 0),
  },
  {
    id: 'demo-exam-mat201',
    courseId: 'demo-course-mat201',
    groupId: 'demo-group-m1',
    startsAt: at(weekStart, 22, 14, 0),
    endsAt: at(weekStart, 22, 16, 0),
  },
  {
    id: 'demo-exam-debt-inf303',
    courseId: 'demo-course-inf303',
    groupId: 'demo-group-l3b',
    startsAt: at(weekStart, 23, 14, 0),
    endsAt: at(weekStart, 23, 16, 0),
  },
];

const examRooms = [
  { id: 'demo-exam-room-01', examId: 'demo-exam-inf301', roomId: 'demo-room-b12', section: 'A' },
  { id: 'demo-exam-room-02', examId: 'demo-exam-inf301', roomId: 'demo-room-b14', section: 'B' },
  { id: 'demo-exam-room-03', examId: 'demo-exam-inf302', roomId: 'demo-room-a101', section: null },
  { id: 'demo-exam-room-04', examId: 'demo-exam-inf303', roomId: 'demo-room-b12', section: null },
  { id: 'demo-exam-room-05', examId: 'demo-exam-mat201', roomId: 'demo-room-c201', section: null },
  {
    id: 'demo-exam-room-06',
    examId: 'demo-exam-debt-inf303',
    roomId: 'demo-room-b14',
    section: null,
  },
];

async function seedExams(): Promise<void> {
  await db.delete(exam).where(
    inArray(
      exam.id,
      exams.map((entry) => entry.id),
    ),
  );
  await db.insert(exam).values(
    exams.map((entry) => ({
      ...entry,
      semester: 'S1' as const,
      status: 'SCHEDULED' as const,
      isPublished: true,
    })),
  );
  await db.insert(examRoom).values(examRooms);
}

async function seedDebts(): Promise<void> {
  await db.delete(studentDebt).where(inArray(studentDebt.id, ['demo-debt-01']));
  await db.insert(studentDebt).values({
    id: 'demo-debt-01',
    studentId: 'demo-student-2',
    courseId: 'demo-course-inf303',
    groupId: 'demo-group-l3b',
    semester: 'S1',
    status: 'ACTIVE',
  });
  // No session choice yet: the Student must choose in the UI before scanning a
  // conflicting debt session.
  await db.delete(debtSessionChoice).where(eq(debtSessionChoice.debtId, 'demo-debt-01'));
}

async function seedDecision(): Promise<void> {
  const decisionId = 'demo-decision-01';
  const studentId = 'demo-student-5';
  const decisionNumber = 'R2-2026-EXC-0042';
  const verificationCode = 'R2V-EXC-0042-2026';
  const pdf = createTextPdf([
    'UNIVERSITE BADJI MOKHTAR — ANNABA',
    'PUI R2 PEDAGOGIE',
    '',
    `DECISION D'EXCLUSION POUR ABSENTEISME N° ${decisionNumber}`,
    '',
    'Etudiant : Anis MEZIANE',
    'Matricule : 12349',
    'Departement : Informatique',
    '',
    'La commission a confirme l’exclusion pour absences non justifiees',
    'conformement aux regles RG-11 a RG-13.',
    '',
    `Code de verification : ${verificationCode}`,
    "Verifiez ce document via le QR code ou l'endpoint public de verification.",
    '',
    'Document genere pour la demonstration du PUI R2 Pedagogie.',
  ]);
  const objectKey = `decisions/${studentId}/${decisionId}.pdf`;

  await s3.send(
    new PutObjectCommand({
      Bucket: UPLOADS_BUCKET,
      Key: objectKey,
      Body: pdf,
      ContentType: 'application/pdf',
    }),
  );

  await db.delete(exclusionDecision).where(eq(exclusionDecision.id, decisionId));
  await db.insert(exclusionDecision).values({
    id: decisionId,
    studentId,
    departmentId: 'demo-dept-info',
    status: 'CONFIRMED',
    reason: 'Absences non justifiées au-delà du seuil départemental.',
    decisionNumber,
    verificationCode,
    issuedAt: new Date(),
    decidedById: 'demo-chef-info',
    documentObjectKey: objectKey,
    fileName: `decision-exclusion-${decisionNumber}.pdf`,
    contentType: 'application/pdf',
    size: pdf.length,
  });
}

async function seedNotifications(): Promise<void> {
  const l3aStudents = users
    .filter((entry) => entry.role === 'STUDENT' && entry.groupId === 'demo-group-l3a')
    .map((entry) => entry.id);

  await createNotificationsForUsers(l3aStudents, {
    type: 'EXAM_SCHEDULE_PUBLISHED',
    title: 'Planning des examens publié',
    message:
      'Le planning des examens du semestre 1 est publié. Consultez « Examens EMD » pour vos salles.',
    relatedEntityId: 'demo-exam-inf301',
  });
  await createNotificationsForUsers(l3aStudents, {
    type: 'REPLACEMENT_ASSIGNED',
    title: 'Enseignant remplacé',
    message: 'La séance INF301 du mercredi 10:15 sera assurée par Nadia Cherif (remplacement).',
    relatedEntityId: 'demo-session-08',
  });
  await createNotificationsForUsers(l3aStudents, {
    type: 'MAKEUP_SESSION',
    title: 'Séance de rattrapage',
    message: 'Une séance de rattrapage INF301 est planifiée vendredi de 08:00 à 10:00.',
    relatedEntityId: 'demo-session-makeup',
  });
  await createNotificationsForUsers(l3aStudents, {
    type: 'SESSION_CANCELLED',
    title: 'Séance annulée',
    message: 'La séance INF301 de la semaine dernière a été annulée.',
    relatedEntityId: 'demo-session-cancelled',
  });
  await createNotificationsForUsers(['demo-student-2'], {
    type: 'EXAM_SCHEDULE_PUBLISHED',
    title: 'Examen de dette publié',
    message:
      'L’examen INF303 de votre dette (groupe L3 B) est planifié. Consultez « Examens EMD ».',
    relatedEntityId: 'demo-exam-debt-inf303',
  });
  await createNotificationsForUsers(['demo-student-2'], {
    type: 'DEBT_OVERLAP_WARNING',
    title: 'Conflit de séances de dette',
    message:
      'Votre dette INF303 (groupe L3 B) chevauche une séance de votre groupe. Choisissez la séance que vous suivez.',
    relatedEntityId: 'demo-debt-01',
  });
  await createNotificationsForUsers(['demo-student-5'], {
    type: 'EXCLUSION_DECISION',
    title: 'Décision officielle d’exclusion',
    message:
      'Une décision officielle concernant votre assiduité est disponible dans « Décisions ».',
    relatedEntityId: 'demo-decision-01',
  });
}

try {
  await db.delete(appNotification);
  await db.delete(absenceAlert);
  await seedAcademicData();
  await resolveDoyenIdentity();
  await seedUsers();
  await seedSessions();
  await seedAttendance();
  await seedMaterials();
  await seedGrades();
  await seedCalendar();
  await seedExams();
  await seedDebts();
  await seedDecision();
  // The seeded absences already exceed INF302's configured threshold, so the
  // demonstration starts with the expected student and department alerts.
  await evaluateAbsenceThreshold('demo-student', 'demo-course-inf302', 'demo-session-02');
  await seedNotifications();

  console.log('Demo data seeded.');
  console.log('');
  console.log('Demo accounts:');
  console.log(`  Doyen      : Doyen@gmail.com / ${demoDoyenPassword}`);
  console.log('  Chef       : chef.info@demo.test / Amel');
  console.log('  Enseignant : teacher.info@demo.test / Yacine');
  console.log('  Étudiant   : 12345 / Lina');
  console.log('');
  console.log(`Sessions: ${sessions.length}, materials: ${materials.length}`);
} catch (error) {
  console.error('Seed failed:');
  console.error(error);
  process.exitCode = 1;
} finally {
  await pool.end();
}
