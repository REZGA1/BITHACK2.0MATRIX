import { HttpError } from '../../shared/http-error.js';
import { createTextPdf } from '../../shared/pdf.js';
import type { Actor } from '../auth/auth.actor.js';
import { findDepartmentById } from '../departments/departments.repository.js';
import {
  listExamsForManager,
  listInvigilatorsForExams,
  listRoomsForExams,
} from '../exams/exams.repository.js';
import { listSessions } from '../timetable/timetable.repository.js';
import {
  listDepartmentTeachers,
  listTeacherOptions,
  teacherTeachesInDepartment,
} from '../teaching/teaching.repository.js';
import {
  getTeacherTimetableDocument,
  getTeacherWorkloadDocument,
} from '../teacher-documents/teacher-documents.service.js';
import { findUserById } from '../users/users.repository.js';
import type { EditionQuery, EditionTeacherQuery } from './editions.validation.js';

const TYPE_LABEL: Record<string, string> = {
  LECTURE: 'CM',
  TUTORIAL: 'TD',
  PRACTICAL: 'TP',
};

const dateFormat = new Intl.DateTimeFormat('fr-FR', {
  timeZone: 'Africa/Algiers',
  weekday: 'short',
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
});

const timeFormat = new Intl.DateTimeFormat('fr-FR', {
  timeZone: 'Africa/Algiers',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});

const generatedFormat = new Intl.DateTimeFormat('fr-FR', {
  timeZone: 'Africa/Algiers',
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});

function asciiFileName(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9._-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .toLowerCase();
}

function scopeDepartmentId(actor: Actor, query: EditionQuery): string | null {
  if (actor.role === 'STAFF') {
    if (!actor.permissions.includes('timetable.read')) {
      throw new HttpError(403, 'FORBIDDEN', 'You do not have the timetable.read permission');
    }
    if (!actor.departmentId) {
      throw new HttpError(403, 'FORBIDDEN', 'You are not assigned to a department');
    }
    return actor.departmentId;
  }

  if (actor.role === 'CHEF_DE_DEPARTEMENT') {
    if (!actor.departmentId) {
      throw new HttpError(403, 'FORBIDDEN', 'You are not assigned to a department');
    }
    return actor.departmentId;
  }

  if (actor.role === 'DOYEN' || actor.role === 'RECTORAT') {
    return query.departmentId ?? null;
  }

  throw new HttpError(403, 'FORBIDDEN', 'You cannot download this document');
}

async function headerLines(departmentId: string | null): Promise<string[]> {
  const department = departmentId ? await findDepartmentById(departmentId) : undefined;
  return [
    'République Tunisienne',
    'Ministère de l’Enseignement Supérieur et de la Recherche Scientifique',
    department?.faculty ?? 'Établissement universitaire',
    `Département : ${department?.name ?? 'tous les départements'}`,
    '',
  ];
}

function sectionTitle(section: string | null | undefined): string {
  return section ? `Section ${section}` : 'Toutes les sections';
}

function semesterLabel(semester: string | undefined): string {
  return semester ?? 'S1 et S2';
}

// D-01: published timetable of a specialty, grouped by section and group.
export async function getSpecialtyTimetablePdf(actor: Actor, query: EditionQuery) {
  const departmentId = scopeDepartmentId(actor, query);
  const sessions = await listSessions({
    departmentId: departmentId ?? undefined,
    specialization: query.specialization,
    semester: query.semester,
    publishedOnly: true,
  });

  const rows = sessions
    .filter(
      (entry) =>
        entry.status === 'SCHEDULED' && (!query.section || entry.groupSection === query.section),
    )
    .sort(
      (a, b) =>
        a.groupName.localeCompare(b.groupName, 'fr') || a.startsAt.getTime() - b.startsAt.getTime(),
    );

  const lines = [
    ...(await headerLines(departmentId)),
    `EMPLOI DU TEMPS PUBLIÉ — ${query.specialization}`,
    `Section : ${sectionTitle(query.section)} — Semestre : ${semesterLabel(query.semester)}`,
    `Généré le ${generatedFormat.format(new Date())}`,
    '',
  ];

  if (rows.length === 0) {
    lines.push('Aucune séance publiée pour cette spécialité.', '');
  }

  let currentGroup: string | null = null;
  for (const entry of rows) {
    if (entry.groupId !== currentGroup) {
      currentGroup = entry.groupId;
      lines.push(
        '',
        `GROUPE : ${entry.groupName}${entry.groupSection ? ` — section ${entry.groupSection}` : ''}`,
        'Date'.padEnd(14) +
          'Horaire'.padEnd(15) +
          'Matière'.padEnd(34) +
          'Type'.padEnd(6) +
          'Salle'.padEnd(10) +
          'Enseignant',
        '-'.repeat(108),
      );
    }
    lines.push(
      dateFormat.format(entry.startsAt).padEnd(14) +
        `${timeFormat.format(entry.startsAt)}–${timeFormat.format(entry.endsAt)}`.padEnd(15) +
        `${entry.courseCode} ${entry.courseName}`.slice(0, 32).padEnd(34) +
        (TYPE_LABEL[entry.sessionType] ?? entry.sessionType).padEnd(6) +
        entry.roomName.slice(0, 8).padEnd(10) +
        entry.teacherName,
    );
  }

  return {
    body: createTextPdf(lines),
    fileName: `EDT-${asciiFileName(query.specialization)}-${semesterLabel(query.semester)}.pdf`,
  };
}

// D-03/D-05 selector: the Chef sees the department teachers (including a
// cross-department teacher with a validated assignment there); N2/N3 see all.
export async function getEditionTeachers(actor: Actor) {
  if (actor.role === 'CHEF_DE_DEPARTEMENT') {
    if (!actor.departmentId) {
      throw new HttpError(403, 'FORBIDDEN', 'You are not assigned to a department');
    }
    const teachers = await listDepartmentTeachers(actor.departmentId);
    return teachers
      .map((teacher) => ({
        id: teacher.id,
        name: teacher.name,
        grade: teacher.grade,
        teacherStatus: teacher.teacherStatus,
      }))
      .sort((a, b) => a.name.localeCompare(b.name, 'fr'));
  }
  if (actor.role === 'DOYEN' || actor.role === 'RECTORAT') {
    return listTeacherOptions();
  }
  throw new HttpError(403, 'FORBIDDEN', 'You cannot list edition teachers');
}

// D-03/D-05: the Chef may print a teacher of their own department (including a
// cross-department teacher with a validated assignment there). N2/N3 see all.
async function assertTeacherEditionAccess(actor: Actor, teacherId: string): Promise<void> {
  if (actor.role === 'DOYEN' || actor.role === 'RECTORAT') {
    return;
  }
  if (actor.role !== 'CHEF_DE_DEPARTEMENT') {
    throw new HttpError(403, 'FORBIDDEN', 'You cannot download this document');
  }
  if (!actor.departmentId) {
    throw new HttpError(403, 'FORBIDDEN', 'You are not assigned to a department');
  }
  const teacher = await findUserById(teacherId);
  if (!teacher || teacher.role !== 'TEACHER') {
    throw new HttpError(404, 'TEACHER_NOT_FOUND', 'Teacher not found');
  }
  if (
    teacher.departmentId !== actor.departmentId &&
    !(await teacherTeachesInDepartment(teacherId, actor.departmentId))
  ) {
    throw new HttpError(403, 'FORBIDDEN', 'This teacher is not in your department');
  }
}

export async function getTeacherTimetablePdfForManager(actor: Actor, query: EditionTeacherQuery) {
  await assertTeacherEditionAccess(actor, query.teacherId);
  return getTeacherTimetableDocument(query.teacherId);
}

export async function getTeacherWorkloadPdfForManager(actor: Actor, query: EditionTeacherQuery) {
  await assertTeacherEditionAccess(actor, query.teacherId);
  return getTeacherWorkloadDocument(query.teacherId);
}

// D-02: published EMD planning of a specialty with rooms and invigilators.
export async function getSpecialtyEmdPdf(actor: Actor, query: EditionQuery) {
  const departmentId = scopeDepartmentId(actor, query);
  const exams = await listExamsForManager({
    departmentId,
    semester: query.semester,
  });
  const filtered = exams
    .filter(
      (entry) =>
        entry.isPublished &&
        entry.groupSpecialization === query.specialization &&
        (!query.section || entry.groupSection === query.section),
    )
    .sort(
      (a, b) =>
        a.groupName.localeCompare(b.groupName, 'fr') || a.startsAt.getTime() - b.startsAt.getTime(),
    );

  const examIds = filtered.map((entry) => entry.id);
  const [rooms, invigilators] = await Promise.all([
    listRoomsForExams(examIds),
    listInvigilatorsForExams(examIds),
  ]);
  const roomsByExam = new Map<string, typeof rooms>();
  for (const entry of rooms) {
    const list = roomsByExam.get(entry.examId) ?? [];
    list.push(entry);
    roomsByExam.set(entry.examId, list);
  }
  const invigilatorsByExam = new Map<string, typeof invigilators>();
  for (const entry of invigilators) {
    const list = invigilatorsByExam.get(entry.examId) ?? [];
    list.push(entry);
    invigilatorsByExam.set(entry.examId, list);
  }

  const lines = [
    ...(await headerLines(departmentId)),
    `PLANNING DES EMD PUBLIÉS — ${query.specialization}`,
    `Section : ${sectionTitle(query.section)} — Semestre : ${semesterLabel(query.semester)}`,
    `Généré le ${generatedFormat.format(new Date())}`,
    '',
  ];

  if (filtered.length === 0) {
    lines.push('Aucun EMD publié pour cette spécialité.', '');
  }

  let currentGroup: string | null = null;
  for (const entry of filtered) {
    if (entry.groupId !== currentGroup) {
      currentGroup = entry.groupId;
      lines.push(
        '',
        `GROUPE : ${entry.groupName}${entry.groupSection ? ` — section ${entry.groupSection}` : ''}`,
        '-'.repeat(108),
      );
    }
    const examRooms = roomsByExam.get(entry.id) ?? [];
    const examInvigilators = invigilatorsByExam.get(entry.id) ?? [];
    const roomLabel =
      examRooms
        .map((room) => `${room.roomName}${room.section ? ` (${room.section})` : ''}`)
        .join(', ') || 'salle à confirmer';
    const invigilatorLabel =
      examInvigilators.map((invigilator) => invigilator.teacherName).join(', ') || 'non désigné';

    lines.push(
      `${entry.courseCode} — ${entry.courseName}${entry.status === 'CANCELLED' ? ' (annulé)' : ''}`,
      `  Date : ${dateFormat.format(entry.startsAt)} ${timeFormat.format(entry.startsAt)}–${timeFormat.format(entry.endsAt)}`,
      `  Salle(s) : ${roomLabel}`,
      `  Section/groupe : ${entry.groupSection ?? '—'} / ${entry.groupName}`,
      `  Surveillant(s) : ${invigilatorLabel}`,
      '',
    );
  }

  return {
    body: createTextPdf(lines),
    fileName: `EMD-${asciiFileName(query.specialization)}-${semesterLabel(query.semester)}.pdf`,
  };
}
