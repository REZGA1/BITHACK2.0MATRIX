import dns from 'node:dns';
import { faker } from '@faker-js/faker';
import { and, eq, inArray, like, notInArray } from 'drizzle-orm';
import { hashPassword } from 'better-auth/crypto';
import { PutObjectCommand } from '@aws-sdk/client-s3';
import { db, pool } from '../shared/db.js';
import { s3, UPLOADS_BUCKET } from '../shared/storage.js';
import { account, user } from '../modules/auth/auth.schema.js';
import type { Permission, Role, UserStatus } from '../modules/auth/auth.constants.js';
import {
  academicGroup,
  department,
  departmentSettings,
} from '../modules/departments/departments.schema.js';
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
import { exam, examInvigilator, examRoom } from '../modules/exams/exams.schema.js';
import {
  teachingAssignment,
  teachingCampaign,
  teachingNeed,
  teachingPreference,
  teachingPreferenceChoice,
} from '../modules/teaching/teaching.schema.js';
import { teacherAbsence } from '../modules/teacher-absences/teacher-absences.schema.js';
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
  teacherStatus?: 'PERMANENT' | 'VACATAIRE';
  grade?: string | null;
};

const departments = [
  { id: 'demo-dept-info', name: 'Informatique', faculty: 'Faculté des Sciences' },
  { id: 'demo-dept-math', name: 'Mathématiques', faculty: 'Faculté des Sciences' },
];

const groupSpecs = [
  {
    departmentId: 'demo-dept-info',
    specialization: 'Informatique',
    level: 'Licence 3',
    section: 'A',
    ids: ['demo-group-l3a', 'demo-group-l3a2', 'demo-group-l3a3'],
    names: ['L3 Informatique A', 'L3 Informatique A2', 'L3 Informatique A3'],
  },
  {
    departmentId: 'demo-dept-info',
    specialization: 'Informatique',
    level: 'Licence 3',
    section: 'B',
    ids: ['demo-group-l3b', 'demo-group-l3b2', 'demo-group-l3b3'],
    names: ['L3 Informatique B', 'L3 Informatique B2', 'L3 Informatique B3'],
  },
  {
    departmentId: 'demo-dept-info',
    specialization: 'Génie logiciel',
    level: 'Licence 3',
    section: 'A',
    ids: ['demo-group-gl3a1', 'demo-group-gl3a2', 'demo-group-gl3a3'],
    names: ['L3 Génie logiciel A1', 'L3 Génie logiciel A2', 'L3 Génie logiciel A3'],
  },
  {
    departmentId: 'demo-dept-info',
    specialization: 'Génie logiciel',
    level: 'Licence 3',
    section: 'B',
    ids: ['demo-group-gl3b1', 'demo-group-gl3b2', 'demo-group-gl3b3'],
    names: ['L3 Génie logiciel B1', 'L3 Génie logiciel B2', 'L3 Génie logiciel B3'],
  },
  {
    departmentId: 'demo-dept-math',
    specialization: 'Mathématiques',
    level: 'Master 1',
    section: 'A',
    ids: ['demo-group-m1', 'demo-group-m1a2', 'demo-group-m1a3'],
    names: ['M1 Mathématiques', 'M1 Mathématiques A2', 'M1 Mathématiques A3'],
  },
  {
    departmentId: 'demo-dept-math',
    specialization: 'Mathématiques',
    level: 'Master 1',
    section: 'B',
    ids: ['demo-group-m1b1', 'demo-group-m1b2', 'demo-group-m1b3'],
    names: ['M1 Mathématiques B1', 'M1 Mathématiques B2', 'M1 Mathématiques B3'],
  },
  {
    departmentId: 'demo-dept-math',
    specialization: 'Statistiques',
    level: 'Master 1',
    section: 'A',
    ids: ['demo-group-st1a1', 'demo-group-st1a2', 'demo-group-st1a3'],
    names: ['M1 Statistiques A1', 'M1 Statistiques A2', 'M1 Statistiques A3'],
  },
  {
    departmentId: 'demo-dept-math',
    specialization: 'Statistiques',
    level: 'Master 1',
    section: 'B',
    ids: ['demo-group-st1b1', 'demo-group-st1b2', 'demo-group-st1b3'],
    names: ['M1 Statistiques B1', 'M1 Statistiques B2', 'M1 Statistiques B3'],
  },
];

const groups = groupSpecs.flatMap((spec) =>
  spec.ids.map((id, index) => ({
    id,
    departmentId: spec.departmentId,
    name: spec.names[index] ?? spec.names[0] ?? id,
    specialization: spec.specialization,
    level: spec.level,
    section: spec.section,
  })),
);

// CDC demo kit: 12 typed rooms, one in maintenance, with some attributions
// left for the faculty (Doyen) to make during the demo.
const rooms = [
  {
    id: 'demo-room-b12',
    name: 'B12',
    building: 'Bâtiment B',
    capacity: 40,
    type: 'TD' as const,
    status: 'AVAILABLE' as const,
    equipment: 'Tableau, vidéoprojecteur',
    departmentId: 'demo-dept-info',
    attributedById: 'demo-doyen',
  },
  {
    id: 'demo-room-b14',
    name: 'B14',
    building: 'Bâtiment B',
    capacity: 30,
    type: 'TP' as const,
    status: 'AVAILABLE' as const,
    equipment: '30 postes de travail',
    departmentId: 'demo-dept-info',
    attributedById: 'demo-doyen',
  },
  {
    id: 'demo-room-a101',
    name: 'A101',
    building: 'Bâtiment A',
    capacity: 60,
    type: 'AMPHI' as const,
    status: 'AVAILABLE' as const,
    equipment: 'Vidéoprojecteur, sonorisation',
    departmentId: null,
    attributedById: null,
  },
  {
    id: 'demo-room-c201',
    name: 'C201',
    building: 'Bâtiment C',
    capacity: 35,
    type: 'TD' as const,
    status: 'AVAILABLE' as const,
    equipment: 'Tableau',
    departmentId: 'demo-dept-math',
    attributedById: 'demo-doyen',
  },
  {
    id: 'demo-room-am1',
    name: 'AM1',
    building: 'Bâtiment A',
    capacity: 250,
    type: 'AMPHI' as const,
    status: 'AVAILABLE' as const,
    equipment: 'Vidéoprojecteur, sonorisation',
    departmentId: null,
    attributedById: null,
  },
  {
    id: 'demo-room-am2',
    name: 'AM2',
    building: 'Bâtiment A',
    capacity: 180,
    type: 'AMPHI' as const,
    status: 'AVAILABLE' as const,
    equipment: 'Vidéoprojecteur',
    departmentId: null,
    attributedById: null,
  },
  {
    id: 'demo-room-b21',
    name: 'B21',
    building: 'Bâtiment B',
    capacity: 40,
    type: 'TD' as const,
    status: 'AVAILABLE' as const,
    equipment: 'Tableau',
    departmentId: 'demo-dept-info',
    attributedById: 'demo-doyen',
  },
  {
    id: 'demo-room-b22',
    name: 'B22',
    building: 'Bâtiment B',
    capacity: 40,
    type: 'TD' as const,
    status: 'AVAILABLE' as const,
    equipment: 'Tableau blanc',
    departmentId: null,
    attributedById: null,
  },
  {
    id: 'demo-room-b23',
    name: 'B23',
    building: 'Bâtiment B',
    capacity: 30,
    type: 'TD' as const,
    status: 'AVAILABLE' as const,
    equipment: 'Tableau',
    departmentId: 'demo-dept-math',
    attributedById: 'demo-doyen',
  },
  {
    id: 'demo-room-c301',
    name: 'C301',
    building: 'Bâtiment C',
    capacity: 24,
    type: 'TP' as const,
    status: 'AVAILABLE' as const,
    equipment: '24 postes de travail',
    departmentId: 'demo-dept-info',
    attributedById: 'demo-doyen',
  },
  {
    id: 'demo-room-c302',
    name: 'C302',
    building: 'Bâtiment C',
    capacity: 20,
    type: 'LABO' as const,
    status: 'AVAILABLE' as const,
    equipment: 'Bancs de laboratoire',
    departmentId: 'demo-dept-math',
    attributedById: 'demo-doyen',
  },
  {
    id: 'demo-room-d01',
    name: 'D01',
    building: 'Bâtiment D',
    capacity: 35,
    type: 'TD' as const,
    status: 'MAINTENANCE' as const,
    equipment: 'Travaux de rénovation',
    departmentId: null,
    attributedById: null,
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
    // Sixth module of the kit: its absences are not counted, so the demo can
    // show that an uncounted module never raises a threshold alert.
    id: 'demo-course-inf304',
    code: 'INF304',
    name: 'Anglais technique',
    level: 'Licence 3',
    teachingHours: 24,
    absenceThreshold: 5,
    countAbsences: false,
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
    id: 'demo-rectorat',
    firstName: 'Leïla',
    lastName: 'Mansour',
    email: 'rectorat@demo.test',
    role: 'RECTORAT',
    status: 'ACTIVE',
    departmentId: null,
    groupId: null,
    supervisorId: null,
    permissions: [],
    password: 'Rectorat',
    grade: null,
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
    teacherStatus: 'PERMANENT',
    grade: 'Maître de conférences',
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
    teacherStatus: 'PERMANENT',
    grade: 'Assistante',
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
    teacherStatus: 'VACATAIRE',
    grade: null,
  },
  {
    // Cross-department teacher: primary department is Mathematics, but she also
    // has a validated assignment in Computer Science (M0/RG-18).
    id: 'demo-teacher-cross',
    firstName: 'Ines',
    lastName: 'Trabelsi',
    email: 'teacher.cross@demo.test',
    role: 'TEACHER',
    status: 'ACTIVE',
    departmentId: 'demo-dept-math',
    groupId: null,
    supervisorId: null,
    permissions: [],
    password: 'Ines',
    teacherStatus: 'PERMANENT',
    grade: 'Maître-assistante',
  },
  {
    id: 'demo-teacher3-info',
    firstName: 'Sofiane',
    lastName: 'Benkhelifa',
    email: 'teacher3.info@demo.test',
    role: 'TEACHER',
    status: 'ACTIVE',
    departmentId: 'demo-dept-info',
    groupId: null,
    supervisorId: null,
    permissions: [],
    password: 'Sofiane',
    teacherStatus: 'PERMANENT',
    grade: 'Maître-assistant',
  },
  {
    id: 'demo-teacher4-info',
    firstName: 'Samira',
    lastName: 'Boudiaf',
    email: 'teacher4.info@demo.test',
    role: 'TEACHER',
    status: 'ACTIVE',
    departmentId: 'demo-dept-info',
    groupId: null,
    supervisorId: null,
    permissions: [],
    password: 'Samira',
    teacherStatus: 'PERMANENT',
    grade: 'Assistante',
  },
  {
    id: 'demo-teacher5-info',
    firstName: 'Rachid',
    lastName: 'Khelifi',
    email: 'teacher5.info@demo.test',
    role: 'TEACHER',
    status: 'ACTIVE',
    departmentId: 'demo-dept-info',
    groupId: null,
    supervisorId: null,
    permissions: [],
    password: 'Rachid',
    teacherStatus: 'PERMANENT',
    grade: 'Maître de conférences',
  },
  {
    id: 'demo-teacher3-math',
    firstName: 'Farida',
    lastName: 'Belaïd',
    email: 'teacher3.math@demo.test',
    role: 'TEACHER',
    status: 'ACTIVE',
    departmentId: 'demo-dept-math',
    groupId: null,
    supervisorId: null,
    permissions: [],
    password: 'Farida',
    teacherStatus: 'PERMANENT',
    grade: 'Maître-assistante',
  },
  {
    id: 'demo-teacher4-math',
    firstName: 'Hocine',
    lastName: 'Meziane',
    email: 'teacher4.math@demo.test',
    role: 'TEACHER',
    status: 'ACTIVE',
    departmentId: 'demo-dept-math',
    groupId: null,
    supervisorId: null,
    permissions: [],
    password: 'Hocine',
    teacherStatus: 'PERMANENT',
    grade: 'Professeur',
  },
  {
    id: 'demo-teacher2-math',
    firstName: 'Noura',
    lastName: 'Saadi',
    email: 'teacher2.math@demo.test',
    role: 'TEACHER',
    status: 'ACTIVE',
    departmentId: 'demo-dept-math',
    groupId: null,
    supervisorId: null,
    permissions: [],
    password: 'Noura',
    teacherStatus: 'VACATAIRE',
    grade: null,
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
  'demo-rectorat': 'https://randomuser.me/api/portraits/women/50.jpg',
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
  // M1: the teaching week starts on Saturday and ends on Thursday.
  date.setDate(date.getDate() - ((date.getDay() + 1) % 7));
  date.setHours(0, 0, 0, 0);
  return date;
}

function at(weekStart: Date, dayOffset: number, hour: number, minute: number): Date {
  const date = new Date(weekStart);
  date.setDate(date.getDate() + dayOffset);
  date.setHours(hour, minute, 0, 0);
  return date;
}

// C-02: attribution metadata is applied after the accounts exist, because the
// rooms point at the Doyen account (the linked branch may use a random id).
async function seedRoomAttributions(): Promise<void> {
  const doyen = await db.select({ id: user.id }).from(user).where(eq(user.role, 'DOYEN')).limit(1);
  const doyenId = doyen[0]?.id ?? null;

  for (const entry of rooms) {
    await db
      .update(room)
      .set({
        attributedById: entry.departmentId ? doyenId : null,
        attributedAt: entry.departmentId ? new Date('2026-09-01T00:00:00+01:00') : null,
      })
      .where(eq(room.id, entry.id));
  }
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
        teacherStatus: entry.teacherStatus ?? 'PERMANENT',
        grade: entry.grade ?? null,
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
          teacherStatus: entry.teacherStatus ?? 'PERMANENT',
          grade: entry.grade ?? null,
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
async function seedKitStudents(): Promise<void> {
  await db.delete(user).where(like(user.id, 'demo-kit-student-%'));

  const namedByGroup = new Map<string, number>();
  for (const entry of users) {
    if (entry.role === 'STUDENT' && entry.groupId) {
      namedByGroup.set(entry.groupId, (namedByGroup.get(entry.groupId) ?? 0) + 1);
    }
  }

  faker.seed(20261205);
  const rows: (typeof user.$inferInsert)[] = [];
  let counter = 0;
  for (const group of groups) {
    const named = namedByGroup.get(group.id) ?? 0;
    const fillerCount = Math.max(0, 30 - named);
    for (let index = 0; index < fillerCount; index += 1) {
      counter += 1;
      const firstName = faker.person.firstName();
      const lastName = faker.person.lastName();
      rows.push({
        id: `demo-kit-student-${counter}`,
        name: `${firstName} ${lastName}`,
        firstName,
        lastName,
        email: `kit.${counter}@students.local`,
        registrationNumber: `KIT${String(counter).padStart(4, '0')}`,
        emailVerified: true,
        image: null,
        role: 'STUDENT',
        status: 'ACTIVE',
        departmentId: group.departmentId,
        groupId: group.id,
        subgroup: null,
        supervisorId: null,
        permissions: [],
        teacherStatus: 'PERMANENT',
        grade: null,
      });
    }
  }

  // Bulk insert without Better Auth accounts: these are roster students for
  // the CDC kit, not demo login accounts. The named demo students keep theirs.
  for (let index = 0; index < rows.length; index += 200) {
    await db.insert(user).values(rows.slice(index, index + 200));
  }
}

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

  // Remove stale demo groups from older kit versions; user-created groups use
  // random UUIDs and are not touched.
  await db.delete(academicGroup).where(
    and(
      like(academicGroup.id, 'demo-group-%'),
      notInArray(
        academicGroup.id,
        groups.map((entry) => entry.id),
      ),
    ),
  );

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
      .values({
        id: entry.id,
        name: entry.name,
        building: entry.building,
        capacity: entry.capacity,
        type: entry.type,
        status: entry.status,
        equipment: entry.equipment,
        departmentId: entry.departmentId,
      })
      .onConflictDoUpdate({
        target: room.id,
        set: {
          name: entry.name,
          building: entry.building,
          capacity: entry.capacity,
          type: entry.type,
          status: entry.status,
          equipment: entry.equipment,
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
  semester?: 'S1' | 'S2';
};

const sessions: SeedSession[] = [
  {
    id: 'demo-session-01',
    courseId: 'demo-course-inf301',
    teacherId: 'demo-teacher-info',
    groupId: 'demo-group-l3a',
    roomId: 'demo-room-b12',
    startsAt: at(weekStart, 0, 8, 0),
    endsAt: at(weekStart, 0, 9, 30),
  },
  {
    id: 'demo-session-02',
    courseId: 'demo-course-inf302',
    teacherId: 'demo-teacher2-info',
    groupId: 'demo-group-l3a',
    roomId: 'demo-room-b14',
    startsAt: at(weekStart, 0, 9, 40),
    endsAt: at(weekStart, 0, 11, 10),
  },
  {
    id: 'demo-session-03',
    courseId: 'demo-course-inf303',
    teacherId: 'demo-teacher-info',
    groupId: 'demo-group-l3b',
    roomId: 'demo-room-b12',
    startsAt: at(weekStart, 1, 8, 0),
    endsAt: at(weekStart, 1, 9, 30),
  },
  {
    id: 'demo-session-04',
    courseId: 'demo-course-inf301',
    teacherId: 'demo-teacher-info',
    groupId: 'demo-group-l3b',
    roomId: 'demo-room-a101',
    startsAt: at(weekStart, 1, 9, 40),
    endsAt: at(weekStart, 1, 11, 10),
  },
  {
    id: 'demo-session-05',
    courseId: 'demo-course-mat201',
    teacherId: 'demo-teacher-math',
    groupId: 'demo-group-m1',
    roomId: 'demo-room-c201',
    startsAt: at(weekStart, 2, 8, 0),
    endsAt: at(weekStart, 2, 9, 30),
  },
  {
    id: 'demo-session-06',
    courseId: 'demo-course-mat202',
    teacherId: 'demo-teacher-math',
    groupId: 'demo-group-m1',
    roomId: 'demo-room-c201',
    startsAt: at(weekStart, 2, 9, 40),
    endsAt: at(weekStart, 2, 11, 10),
  },
  {
    id: 'demo-session-07',
    courseId: 'demo-course-inf302',
    teacherId: 'demo-teacher2-info',
    groupId: 'demo-group-l3a',
    roomId: 'demo-room-b14',
    startsAt: at(weekStart, 3, 8, 0),
    endsAt: at(weekStart, 3, 9, 30),
  },
  {
    id: 'demo-session-08',
    courseId: 'demo-course-inf301',
    teacherId: 'demo-teacher-info',
    groupId: 'demo-group-l3a',
    roomId: 'demo-room-a101',
    startsAt: at(weekStart, 3, 9, 40),
    endsAt: at(weekStart, 3, 11, 10),
    replacementTeacherId: 'demo-teacher2-info',
  },
  {
    id: 'demo-session-09',
    courseId: 'demo-course-inf303',
    teacherId: 'demo-teacher-info',
    groupId: 'demo-group-l3a',
    roomId: 'demo-room-b12',
    startsAt: at(weekStart, 4, 8, 0),
    endsAt: at(weekStart, 4, 9, 30),
  },
  {
    id: 'demo-session-10',
    courseId: 'demo-course-mat201',
    teacherId: 'demo-teacher-math',
    groupId: 'demo-group-m1',
    roomId: 'demo-room-c201',
    startsAt: at(weekStart, 4, 9, 40),
    endsAt: at(weekStart, 4, 11, 10),
  },
  // Six historical INF302 sessions carry the demo absence counter above the
  // default threshold of 5 so the pre-warning and exceeded alerts can be shown.
  ...Array.from({ length: 6 }, (_, index): SeedSession => ({
    id: `demo-session-history-${index + 1}`,
    courseId: 'demo-course-inf302',
    teacherId: 'demo-teacher2-info',
    groupId: 'demo-group-l3a',
    roomId: 'demo-room-b14',
    startsAt: at(weekStart, -7 * (index + 1), 14, 40),
    endsAt: at(weekStart, -7 * (index + 1), 16, 10),
  })),
  // Demo kit absence history (CDC §7), targeted per student:
  // - 6 INF301 TD sessions: Sami 4 absences, Imane 5, Anis 6 (counted module);
  // - 7 INF304 sessions: Rania 7 absences in an uncounted module;
  // - 3 INF303 CM + 3 TD: Walid absent 6 times, only the 3 TD are counted.
  ...Array.from({ length: 6 }, (_, index): SeedSession => ({
    id: `demo-session-kit-inf301-td-${index + 1}`,
    courseId: 'demo-course-inf301',
    teacherId: 'demo-teacher-info',
    groupId: 'demo-group-l3a',
    roomId: 'demo-room-b14',
    startsAt: at(weekStart, -7 * (index + 1) + 2, 8, 0),
    endsAt: at(weekStart, -7 * (index + 1) + 2, 9, 30),
    sessionType: 'TUTORIAL',
  })),
  ...Array.from({ length: 7 }, (_, index): SeedSession => ({
    id: `demo-session-kit-inf304-${index + 1}`,
    courseId: 'demo-course-inf304',
    teacherId: 'demo-teacher-cross',
    groupId: 'demo-group-l3a',
    roomId: 'demo-room-b12',
    startsAt: at(weekStart, -7 * (index + 1) + 1, 10, 0),
    endsAt: at(weekStart, -7 * (index + 1) + 1, 11, 30),
    sessionType: 'LECTURE',
  })),
  ...Array.from({ length: 3 }, (_, index): SeedSession[] => [
    {
      id: `demo-session-kit-inf303-cm-${index + 1}`,
      courseId: 'demo-course-inf303',
      teacherId: 'demo-teacher2-info',
      groupId: 'demo-group-l3b',
      roomId: 'demo-room-a101',
      startsAt: at(weekStart, -7 * (index + 1) + 2, 8, 0),
      endsAt: at(weekStart, -7 * (index + 1) + 2, 9, 30),
      sessionType: 'LECTURE',
    },
    {
      id: `demo-session-kit-inf303-td-${index + 1}`,
      courseId: 'demo-course-inf303',
      teacherId: 'demo-teacher2-info',
      groupId: 'demo-group-l3b',
      roomId: 'demo-room-a101',
      startsAt: at(weekStart, -7 * (index + 1) + 2, 9, 40),
      endsAt: at(weekStart, -7 * (index + 1) + 2, 11, 10),
      sessionType: 'TUTORIAL',
    },
  ]).flat(),
  // TP sub-group session (Bonus: advanced session formats).
  {
    id: 'demo-session-subgroup-a',
    courseId: 'demo-course-inf303',
    teacherId: 'demo-teacher-info',
    groupId: 'demo-group-l3a',
    roomId: 'demo-room-b12',
    startsAt: at(weekStart, 4, 14, 40),
    endsAt: at(weekStart, 4, 16, 10),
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
    endsAt: at(weekStart, 0, 9, 30),
    sessionType: 'TUTORIAL',
  },
  // Two non-overlapping debt sessions: the kit requires 3 indebted students,
  // only one of whom has a timetable conflict.
  {
    id: 'demo-session-debt-02',
    courseId: 'demo-course-inf302',
    teacherId: 'demo-teacher2-info',
    groupId: 'demo-group-l3b',
    roomId: 'demo-room-b14',
    startsAt: at(weekStart, 1, 11, 20),
    endsAt: at(weekStart, 1, 12, 50),
    sessionType: 'TUTORIAL',
  },
  {
    id: 'demo-session-debt-03',
    courseId: 'demo-course-inf302',
    teacherId: 'demo-teacher2-info',
    groupId: 'demo-group-l3b',
    roomId: 'demo-room-b14',
    startsAt: at(weekStart, 1, 13, 0),
    endsAt: at(weekStart, 1, 14, 30),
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
    endsAt: at(weekStart, -4, 9, 30),
    status: 'CANCELLED',
  },
  {
    id: 'demo-session-makeup',
    courseId: 'demo-course-inf301',
    teacherId: 'demo-teacher-info',
    groupId: 'demo-group-l3a',
    roomId: 'demo-room-b12',
    startsAt: at(weekStart, 11, 8, 0),
    endsAt: at(weekStart, 11, 9, 30),
    originalSessionId: 'demo-session-cancelled',
  },
  // Past session whose attendance was never opened: supports the automatic
  // "teacher presumed absent" history (AE-02).
  {
    id: 'demo-session-absence-presumed',
    courseId: 'demo-course-inf303',
    teacherId: 'demo-teacher2-info',
    groupId: 'demo-group-l3b',
    roomId: 'demo-room-b14',
    startsAt: at(weekStart, -14, 8, 0),
    endsAt: at(weekStart, -14, 9, 30),
  },
  // M1/RG-20 demo: dated sessions inside the Ramadan period follow the
  // department's Ramadan grid (S2). The student can see them in February.
  {
    id: 'demo-session-ramadan-01',
    courseId: 'demo-course-inf301',
    teacherId: 'demo-teacher-info',
    groupId: 'demo-group-l3a',
    roomId: 'demo-room-b12',
    startsAt: new Date('2027-02-23T09:00:00+01:00'),
    endsAt: new Date('2027-02-23T10:30:00+01:00'),
    sessionType: 'LECTURE',
    semester: 'S2',
  },
  {
    id: 'demo-session-ramadan-02',
    courseId: 'demo-course-inf302',
    teacherId: 'demo-teacher2-info',
    groupId: 'demo-group-l3a',
    roomId: 'demo-room-b14',
    startsAt: new Date('2027-02-23T10:40:00+01:00'),
    endsAt: new Date('2027-02-23T12:10:00+01:00'),
    sessionType: 'TUTORIAL',
    semester: 'S2',
  },
  {
    id: 'demo-session-ramadan-03',
    courseId: 'demo-course-inf303',
    teacherId: 'demo-teacher-info',
    groupId: 'demo-group-l3b',
    roomId: 'demo-room-a101',
    startsAt: new Date('2027-02-24T09:00:00+01:00'),
    endsAt: new Date('2027-02-24T10:30:00+01:00'),
    sessionType: 'LECTURE',
    semester: 'S2',
  },
  // A past Mathematics session keeps the second department represented in the
  // global dashboard and in the attendance history.
  {
    id: 'demo-session-math-history',
    courseId: 'demo-course-mat201',
    teacherId: 'demo-teacher-math',
    groupId: 'demo-group-m1',
    roomId: 'demo-room-c201',
    startsAt: at(weekStart, -7, 8, 0),
    endsAt: at(weekStart, -7, 9, 30),
    sessionType: 'LECTURE',
  },
];

// A recent past session keeps an unjustified absence inside the three-working-
// day justification window no matter when the seed runs. Friday is the only
// non-teaching day, so stepping back at most two days lands on a class day.
const recentJustificationDay = new Date();
recentJustificationDay.setDate(recentJustificationDay.getDate() - 1);
while (recentJustificationDay.getDay() === 5) {
  recentJustificationDay.setDate(recentJustificationDay.getDate() - 1);
}
recentJustificationDay.setHours(18, 0, 0, 0);
sessions.push({
  id: 'demo-session-recent-justification',
  courseId: 'demo-course-inf301',
  teacherId: 'demo-teacher-info',
  groupId: 'demo-group-l3a',
  roomId: 'demo-room-b12',
  startsAt: recentJustificationDay,
  endsAt: new Date(recentJustificationDay.getTime() + 90 * 60 * 1000),
  // INF301 lectures are not counted, so use a TD to keep the absence counted.
  sessionType: 'TUTORIAL',
});

async function seedSessions(): Promise<void> {
  // Remove every demo-owned session (including sessions created by older demo
  // versions) so the seeded timetable is conflict-free. Real user sessions use
  // random UUIDs and are not touched.
  // Remove sessions created by the Playwright suite (AE-02) before recreating
  // the demo set.
  await db.delete(classSession).where(eq(classSession.subgroup, 'TEST_SUITE'));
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
        semester: entry.semester ?? ('S1' as const),
        weekParity: entry.weekParity ?? ('ALL' as const),
        subgroup: entry.subgroup ?? null,
        replacementTeacherId: entry.replacementTeacherId ?? null,
        originalSessionId: entry.originalSessionId ?? null,
        isPublished: true,
        // Seeded past sessions were "opened" by their teacher so the
        // teacher-presence sweep does not flag the whole demo timetable. The
        // dedicated presumed-absence session stays unopened on purpose.
        attendanceOpenedAt:
          past && entry.id !== 'demo-session-absence-presumed' ? entry.startsAt : null,
        attendanceClosedAt: past && entry.id !== 'demo-session-absence-presumed' ? closedAt : null,
        teacherAbsencePresumedAt:
          entry.id === 'demo-session-absence-presumed' ? at(weekStart, -14, 8, 16) : null,
      };
    }),
  );

  // A live session for the QR demonstration. It is inserted separately so a
  // conflict at the current time does not fail the whole seed. The first group
  // whose group/teacher/room are free is used.
  // M1: Friday is the only non-teaching day, so no live session is created
  // on Friday.
  const liveDay = new Date().getDay();
  if (liveDay === 5) {
    console.warn('Live QR demo session skipped (Friday).');
    return;
  }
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
    // The CDC kit history is seeded explicitly per student below.
    if (session.id.startsWith('demo-session-kit-')) {
      return;
    }

    const students = studentsByGroup.get(session.groupId) ?? [];
    students.forEach((student, index) => {
      let status: 'PRESENT' | 'ABSENT' | 'LATE' | 'EXCUSED' = 'PRESENT';
      const thresholdDemoAbsence =
        student.id === 'demo-student' &&
        (session.id.startsWith('demo-session-history-') ||
          // The recency-based session must stay absent even when another
          // session was seeded later in the current week (Saturday morning).
          session.id === 'demo-session-recent-justification' ||
          session.id === latestPastL3A?.id);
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

// Deterministic absence history required by the CDC demo kit. It is inserted
// separately so the generic attendance pattern cannot dilute the exact counts.
async function seedAbsenceHistory(): Promise<void> {
  const now = new Date();
  const absentBySession = new Map<string, Set<string>>();
  const target = (sessionId: string): Set<string> => {
    const current = absentBySession.get(sessionId) ?? new Set<string>();
    absentBySession.set(sessionId, current);
    return current;
  };

  for (let index = 0; index < 6; index += 1) {
    const absent = target(`demo-session-kit-inf301-td-${index + 1}`);
    if (index < 4) {
      absent.add('demo-student-3'); // Sami: 4 absences
    }
    if (index < 5) {
      absent.add('demo-student-4'); // Imane: 5 absences
    }
    absent.add('demo-student-5'); // Anis: 6 absences
  }
  for (let index = 0; index < 7; index += 1) {
    target(`demo-session-kit-inf304-${index + 1}`).add('demo-student-6'); // Rania: 7
  }
  for (let index = 0; index < 3; index += 1) {
    target(`demo-session-kit-inf303-cm-${index + 1}`).add('demo-student-7'); // Walid: 3 CM
    target(`demo-session-kit-inf303-td-${index + 1}`).add('demo-student-7'); // Walid: 3 TD
  }

  const records: {
    sessionId: string;
    studentId: string;
    status: 'PRESENT' | 'ABSENT';
    mode: 'MANUAL';
    recordedById: string;
    recordedAt: Date;
  }[] = [];

  for (const session of sessions) {
    if (!session.id.startsWith('demo-session-kit-')) {
      continue;
    }
    if (session.startsAt.getTime() > now.getTime()) {
      continue;
    }
    const absent = absentBySession.get(session.id) ?? new Set<string>();
    for (const student of studentsByGroup.get(session.groupId) ?? []) {
      records.push({
        sessionId: session.id,
        studentId: student.id,
        status: absent.has(student.id) ? 'ABSENT' : 'PRESENT',
        mode: 'MANUAL',
        recordedById: session.teacherId,
        recordedAt: session.endsAt,
      });
    }
  }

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
        coefficient: courseIndex === 0 ? 3 : 2,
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

const examWeek = at(weekStart, 21, 9, 0);

const calendarEntries = [
  {
    id: 'demo-calendar-exam-period',
    departmentId: null,
    name: 'Période d’examens (EMD)',
    type: 'EXAM' as const,
    startsAt: examWeek,
    endsAt: new Date(examWeek.getTime() + 14 * 24 * 3600 * 1000),
  },
  {
    id: 'demo-calendar-semester-s1',
    departmentId: null,
    name: 'Semestre 1',
    type: 'SEMESTER' as const,
    startsAt: new Date('2026-09-01T00:00:00+01:00'),
    endsAt: new Date('2027-01-31T23:59:59+01:00'),
  },
  {
    id: 'demo-calendar-semester-s2',
    departmentId: null,
    name: 'Semestre 2',
    type: 'SEMESTER' as const,
    startsAt: new Date('2027-02-01T00:00:00+01:00'),
    endsAt: new Date('2027-06-30T23:59:59+01:00'),
  },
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
  // CDC kit: two public holidays within the first six weeks of semester 1.
  {
    id: 'demo-calendar-holiday-1',
    departmentId: null,
    name: 'Jour férié — Commémoration',
    type: 'HOLIDAY' as const,
    startsAt: new Date('2026-09-22T00:00:00+01:00'),
    endsAt: new Date('2026-09-22T23:59:59+01:00'),
  },
  {
    id: 'demo-calendar-holiday-2',
    departmentId: null,
    name: 'Jour férié — Commémoration',
    type: 'HOLIDAY' as const,
    startsAt: new Date('2026-10-06T00:00:00+01:00'),
    endsAt: new Date('2026-10-06T23:59:59+01:00'),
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
  // Remove EMDs created by the Playwright suite before recreating the demo set.
  await db.delete(exam).where(eq(exam.notes, 'TEST_SUITE'));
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

const settingsSeed: {
  departmentId: string;
  tdWeight: number;
  tpWeight: number;
  referenceWorkloadByGrade: Record<string, number>;
  teacherAbsenceGraceMinutes: number;
  preferenceReminderDays: number;
  ramadanSlots: { start: string; end: string }[];
}[] = [
  {
    departmentId: 'demo-dept-info',
    tdWeight: 1.5,
    tpWeight: 2,
    referenceWorkloadByGrade: { 'Maître de conférences': 12, Assistante: 14 },
    teacherAbsenceGraceMinutes: 15,
    preferenceReminderDays: 2,
    ramadanSlots: [
      { start: '09:00', end: '10:30' },
      { start: '10:40', end: '12:10' },
      { start: '13:00', end: '14:30' },
    ],
  },
  {
    departmentId: 'demo-dept-math',
    tdWeight: 1.5,
    tpWeight: 1.5,
    referenceWorkloadByGrade: { 'Maître-assistante': 12 },
    teacherAbsenceGraceMinutes: 15,
    preferenceReminderDays: 2,
    ramadanSlots: [
      { start: '09:00', end: '10:30' },
      { start: '10:40', end: '12:10' },
      { start: '13:00', end: '14:30' },
    ],
  },
];

const campaignSeed = [
  {
    id: 'demo-campaign-info-s1',
    departmentId: 'demo-dept-info',
    semester: 'S1' as const,
    label: 'Vœux pédagogiques — Semestre 1',
    status: 'OPEN' as const,
    createdById: 'demo-chef-info',
  },
  {
    id: 'demo-campaign-math-s1',
    departmentId: 'demo-dept-math',
    semester: 'S1' as const,
    label: 'Vœux pédagogiques — Semestre 1',
    status: 'OPEN' as const,
    createdById: 'demo-chef-math',
  },
];

const needSeed = [
  {
    id: 'demo-need-01',
    campaignId: 'demo-campaign-info-s1',
    courseId: 'demo-course-inf301',
    groupId: 'demo-group-l3a',
    sessionType: 'LECTURE' as const,
    expectedCount: 1,
  },
  {
    id: 'demo-need-02',
    campaignId: 'demo-campaign-info-s1',
    courseId: 'demo-course-inf302',
    groupId: 'demo-group-l3a',
    sessionType: 'TUTORIAL' as const,
    expectedCount: 2,
  },
  {
    id: 'demo-need-03',
    campaignId: 'demo-campaign-info-s1',
    courseId: 'demo-course-inf303',
    groupId: 'demo-group-l3b',
    sessionType: 'PRACTICAL' as const,
    expectedCount: 2,
  },
  {
    id: 'demo-need-04',
    campaignId: 'demo-campaign-math-s1',
    courseId: 'demo-course-mat201',
    groupId: 'demo-group-m1',
    sessionType: 'TUTORIAL' as const,
    expectedCount: 1,
  },
];

const preferenceSeed = [
  {
    id: 'demo-preference-teacher-info',
    campaignId: 'demo-campaign-info-s1',
    teacherId: 'demo-teacher-info',
  },
];

const preferenceChoiceSeed = [
  {
    id: 'demo-choice-01',
    preferenceId: 'demo-preference-teacher-info',
    rank: 1,
    courseId: 'demo-course-inf301',
    specialization: 'Développement Web',
    level: 'Licence 3',
    sessionType: 'LECTURE' as const,
    preferredSlots: ['Lundi 08:00-10:00', 'Mercredi 10:15-12:15'],
    unavailableSlots: ['Vendredi après-midi'],
    remarks: 'Préférence pour les groupes L3 A.',
  },
  {
    id: 'demo-choice-02',
    preferenceId: 'demo-preference-teacher-info',
    rank: 2,
    courseId: 'demo-course-inf303',
    specialization: 'Algorithmique',
    level: 'Licence 3',
    sessionType: 'PRACTICAL' as const,
    preferredSlots: ['Jeudi 08:00-10:00'],
    unavailableSlots: [],
    remarks: null,
  },
  {
    id: 'demo-choice-03',
    preferenceId: 'demo-preference-teacher-info',
    rank: 3,
    courseId: 'demo-course-inf302',
    specialization: 'Bases de données',
    level: 'Licence 3',
    sessionType: 'TUTORIAL' as const,
    preferredSlots: ['Mardi 10:15-12:15'],
    unavailableSlots: ['Lundi matin'],
    remarks: null,
  },
];

const assignmentSeed = [
  {
    id: 'demo-assignment-01',
    campaignId: 'demo-campaign-info-s1',
    teacherId: 'demo-teacher-info',
    courseId: 'demo-course-inf301',
    groupId: 'demo-group-l3a',
    departmentId: 'demo-dept-info',
    sessionType: 'LECTURE' as const,
    origin: 'PREFERENCE' as const,
  },
  {
    id: 'demo-assignment-02',
    campaignId: 'demo-campaign-info-s1',
    teacherId: 'demo-teacher-info',
    courseId: 'demo-course-inf303',
    groupId: 'demo-group-l3b',
    departmentId: 'demo-dept-info',
    sessionType: 'LECTURE' as const,
    origin: 'PREFERENCE' as const,
  },
  {
    id: 'demo-assignment-03',
    campaignId: 'demo-campaign-info-s1',
    teacherId: 'demo-teacher2-info',
    courseId: 'demo-course-inf302',
    groupId: 'demo-group-l3a',
    departmentId: 'demo-dept-info',
    sessionType: 'LECTURE' as const,
    origin: 'PREFERENCE' as const,
  },
  {
    id: 'demo-assignment-04',
    campaignId: 'demo-campaign-info-s1',
    teacherId: 'demo-teacher2-info',
    courseId: 'demo-course-inf303',
    groupId: 'demo-group-l3b',
    departmentId: 'demo-dept-info',
    sessionType: 'TUTORIAL' as const,
    origin: 'DIRECT' as const,
  },
  {
    id: 'demo-assignment-05',
    campaignId: 'demo-campaign-math-s1',
    teacherId: 'demo-teacher-math',
    courseId: 'demo-course-mat201',
    groupId: 'demo-group-m1',
    departmentId: 'demo-dept-math',
    sessionType: 'LECTURE' as const,
    origin: 'PREFERENCE' as const,
  },
  {
    id: 'demo-assignment-06',
    campaignId: 'demo-campaign-math-s1',
    teacherId: 'demo-teacher-cross',
    courseId: 'demo-course-mat201',
    groupId: 'demo-group-m1',
    departmentId: 'demo-dept-math',
    sessionType: 'TUTORIAL' as const,
    origin: 'PREFERENCE' as const,
  },
  {
    // Cross-department assignment: primary department is Mathematics.
    id: 'demo-assignment-07',
    campaignId: 'demo-campaign-info-s1',
    teacherId: 'demo-teacher-cross',
    courseId: 'demo-course-inf303',
    groupId: 'demo-group-l3a',
    departmentId: 'demo-dept-info',
    sessionType: 'TUTORIAL' as const,
    origin: 'DIRECT' as const,
  },
];

const absenceSeed = [
  {
    id: 'demo-teacher-absence-declared',
    sessionId: 'demo-session-cancelled',
    teacherId: 'demo-teacher-info',
    origin: 'DECLARED' as const,
    status: 'CONFIRMED' as const,
    declaredReason: 'Maladie — certificat médical transmis au département.',
    regularizationReason: null,
    declaredAt: at(weekStart, -4, 7, 0),
    detectedAt: null,
    regularizedAt: null,
    decidedById: 'demo-chef-info',
    decidedAt: at(weekStart, -4, 9, 0),
    decisionReason: 'Absence justifiée.',
  },
  {
    id: 'demo-teacher-absence-presumed',
    sessionId: 'demo-session-absence-presumed',
    teacherId: 'demo-teacher2-info',
    origin: 'DETECTED' as const,
    status: 'PRESUMED' as const,
    declaredReason: null,
    regularizationReason: null,
    declaredAt: null,
    detectedAt: at(weekStart, -14, 8, 16),
    regularizedAt: null,
    decidedById: null,
    decidedAt: null,
    decisionReason: null,
  },
];

const invigilatorSeed = [
  {
    id: 'demo-invigilator-01',
    examId: 'demo-exam-inf301',
    teacherId: 'demo-teacher-info',
    roomId: 'demo-room-b12',
  },
  {
    id: 'demo-invigilator-02',
    examId: 'demo-exam-inf301',
    teacherId: 'demo-teacher2-info',
    roomId: 'demo-room-b14',
  },
  {
    id: 'demo-invigilator-03',
    examId: 'demo-exam-inf302',
    teacherId: 'demo-teacher2-info',
    roomId: 'demo-room-a101',
  },
  {
    id: 'demo-invigilator-04',
    examId: 'demo-exam-inf303',
    teacherId: 'demo-teacher-info',
    roomId: 'demo-room-b12',
  },
  {
    id: 'demo-invigilator-05',
    examId: 'demo-exam-mat201',
    teacherId: 'demo-teacher-math',
    roomId: 'demo-room-c201',
  },
  {
    id: 'demo-invigilator-06',
    examId: 'demo-exam-mat201',
    teacherId: 'demo-teacher-cross',
    roomId: 'demo-room-c201',
  },
];

async function seedTeaching(): Promise<void> {
  const now = Date.now();
  const opensAt = new Date(now - 10 * 24 * 3600 * 1000);
  const closesAt = new Date(now + 5 * 24 * 3600 * 1000);

  await db.delete(teacherAbsence).where(
    inArray(
      teacherAbsence.id,
      absenceSeed.map((entry) => entry.id),
    ),
  );
  await db.delete(teachingAssignment).where(
    inArray(
      teachingAssignment.id,
      assignmentSeed.map((entry) => entry.id),
    ),
  );
  await db.delete(teachingPreferenceChoice).where(
    inArray(
      teachingPreferenceChoice.id,
      preferenceChoiceSeed.map((entry) => entry.id),
    ),
  );
  await db.delete(teachingPreference).where(
    inArray(
      teachingPreference.id,
      preferenceSeed.map((entry) => entry.id),
    ),
  );
  await db.delete(teachingNeed).where(
    inArray(
      teachingNeed.id,
      needSeed.map((entry) => entry.id),
    ),
  );
  await db.delete(teachingCampaign).where(
    inArray(
      teachingCampaign.id,
      campaignSeed.map((entry) => entry.id),
    ),
  );
  // Playwright campaign tests are labelled "… de test"; remove them so a
  // reseed before the demo does not leave synthetic campaigns behind.
  await db.delete(teachingCampaign).where(like(teachingCampaign.label, '%de test'));
  await db.delete(departmentSettings).where(
    inArray(
      departmentSettings.departmentId,
      settingsSeed.map((entry) => entry.departmentId),
    ),
  );
  await db.delete(examInvigilator).where(
    inArray(
      examInvigilator.id,
      invigilatorSeed.map((entry) => entry.id),
    ),
  );

  await db.insert(departmentSettings).values(settingsSeed);
  await db.insert(teachingCampaign).values(
    campaignSeed.map((entry) => ({
      ...entry,
      opensAt,
      closesAt,
      // The seeded campaigns are already open: mark the V-01 notification as
      // sent so a fresh seed does not emit a burst of duplicate alerts.
      openedNotifiedAt: opensAt,
      reminderSentAt: null,
    })),
  );
  await db.insert(teachingNeed).values(needSeed);
  await db.insert(teachingPreference).values(
    preferenceSeed.map((entry) => ({
      ...entry,
      submittedAt: new Date(now - 2 * 24 * 3600 * 1000),
      updatedAt: new Date(now - 2 * 24 * 3600 * 1000),
    })),
  );
  await db.insert(teachingPreferenceChoice).values(preferenceChoiceSeed);
  await db.insert(teachingAssignment).values(
    assignmentSeed.map((entry) => ({
      ...entry,
      status: 'VALIDATED' as const,
      createdById: entry.departmentId === 'demo-dept-math' ? 'demo-chef-math' : 'demo-chef-info',
    })),
  );
  await db.insert(teacherAbsence).values(absenceSeed);
  await db.insert(examInvigilator).values(invigilatorSeed);
}

async function seedDebts(): Promise<void> {
  const debtIds = ['demo-debt-01', 'demo-debt-02', 'demo-debt-03'];
  await db.delete(studentDebt).where(inArray(studentDebt.id, debtIds));
  await db.insert(studentDebt).values([
    {
      id: 'demo-debt-01',
      studentId: 'demo-student-2',
      courseId: 'demo-course-inf303',
      groupId: 'demo-group-l3b',
      semester: 'S1',
      status: 'ACTIVE',
    },
    // Two additional indebted students from the kit; these debts do not
    // overlap their home timetable.
    {
      id: 'demo-debt-02',
      studentId: 'demo-student-3',
      courseId: 'demo-course-inf302',
      groupId: 'demo-group-l3b',
      semester: 'S1',
      status: 'ACTIVE',
    },
    {
      id: 'demo-debt-03',
      studentId: 'demo-student-4',
      courseId: 'demo-course-inf302',
      groupId: 'demo-group-l3b',
      semester: 'S1',
      status: 'ACTIVE',
    },
  ]);
  // No session choice yet: the Student must choose in the UI before scanning a
  // conflicting debt session.
  await db.delete(debtSessionChoice).where(inArray(debtSessionChoice.debtId, debtIds));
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

  // A2 — teacher-facing events (M4 table).
  await createNotificationsForUsers(['demo-teacher-info', 'demo-teacher2-info'], {
    type: 'PREFERENCE_CAMPAIGN_OPENED',
    title: 'Campagne de vœux ouverte',
    message: 'La campagne de vœux du semestre 1 est ouverte. Déposez votre fiche avant la clôture.',
    relatedEntityId: 'demo-campaign-info-s1',
  });
  await createNotificationsForUsers(['demo-teacher2-info'], {
    type: 'PREFERENCE_REMINDER',
    title: 'Relance : fiche de vœux non soumise',
    message: 'Votre fiche de vœux du semestre 1 n’a pas encore été déposée.',
    relatedEntityId: 'demo-campaign-info-s1',
  });
  await createNotificationsForUsers(['demo-teacher-info'], {
    type: 'WORKLOAD_ASSIGNED',
    title: 'Charge d’enseignement affectée',
    message: 'Les affectations validées du semestre 1 sont disponibles dans « Enseignement ».',
    relatedEntityId: 'demo-assignment-01',
  });
  await createNotificationsForUsers(['demo-teacher2-info'], {
    type: 'TEACHER_ABSENCE_TO_REGULARIZE',
    title: 'Absence présumée à régulariser',
    message: 'Une absence présumée a été détectée. Régularisez-la depuis « Mes absences ».',
    relatedEntityId: 'demo-teacher-absence-presumed',
  });
  await createNotificationsForUsers(
    ['demo-teacher-info', 'demo-teacher2-info', 'demo-teacher-math', 'demo-teacher-cross'],
    {
      type: 'EXAM_SCHEDULE_PUBLISHED',
      title: 'Planning des examens publié',
      message:
        'Le planning EMD du semestre 1 est publié. Consultez vos surveillances dans « Surveillances EMD ».',
      relatedEntityId: 'demo-exam-inf301',
    },
  );
}

try {
  await db.delete(appNotification);
  await db.delete(absenceAlert);
  await seedAcademicData();
  await resolveDoyenIdentity();
  await seedUsers();
  await seedRoomAttributions();
  await seedKitStudents();
  await seedSessions();
  await seedAttendance();
  await seedAbsenceHistory();
  await seedMaterials();
  await seedGrades();
  await seedCalendar();
  await seedExams();
  await seedTeaching();
  await seedDebts();
  await seedDecision();
  // The seeded absences already exceed INF302's configured threshold, so the
  // demonstration starts with the expected student and department alerts.
  await evaluateAbsenceThreshold('demo-student', 'demo-course-inf302', 'demo-session-02');
  // Kit history: Imane reaches the threshold (pre-warning), Anis exceeds it,
  // Rania stays silent in the uncounted module.
  await evaluateAbsenceThreshold(
    'demo-student-4',
    'demo-course-inf301',
    'demo-session-kit-inf301-td-6',
  );
  await evaluateAbsenceThreshold(
    'demo-student-5',
    'demo-course-inf301',
    'demo-session-kit-inf301-td-6',
  );
  await evaluateAbsenceThreshold(
    'demo-student-6',
    'demo-course-inf304',
    'demo-session-kit-inf304-7',
  );
  await seedNotifications();

  console.log('Demo data seeded.');
  console.log('');
  console.log('Demo accounts:');
  console.log(`  Doyen      : Doyen@gmail.com / ${demoDoyenPassword}`);
  console.log('  Rectorat   : rectorat@demo.test / Rectorat');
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
