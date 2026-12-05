import { HttpError } from '../../shared/http-error.js';
import { createTextPdf } from '../../shared/pdf.js';
import type { Actor } from '../auth/auth.actor.js';
import { findDepartmentById } from '../departments/departments.repository.js';
import { getWorkloadForTeacher } from '../teaching/teaching.service.js';
import { findUserById } from '../users/users.repository.js';
import { listSessions } from '../timetable/timetable.repository.js';

const TYPE_LABEL: Record<string, string> = {
  LECTURE: 'CM',
  TUTORIAL: 'TD',
  PRACTICAL: 'TP',
};

function formatDate(date: Date): string {
  return date.toLocaleString('fr-FR', {
    weekday: 'short',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

type TeacherProfile = NonNullable<Awaited<ReturnType<typeof findUserById>>>;

async function headerLines(
  profile: TeacherProfile,
): Promise<{ lines: string[]; departmentName: string }> {
  const department = profile.departmentId
    ? await findDepartmentById(profile.departmentId)
    : undefined;
  return {
    departmentName: department?.name ?? 'Département non renseigné',
    lines: [
      'République Tunisienne',
      'Ministère de l’Enseignement Supérieur et de la Recherche Scientifique',
      department?.faculty ?? 'Établissement universitaire',
      `Département : ${department?.name ?? 'non renseigné'}`,
      '',
      `${profile.firstName} ${profile.lastName}`,
      `Grade : ${profile.grade ?? 'non renseigné'} — Statut : ${profile.teacherStatus === 'VACATAIRE' ? 'Vacataire' : 'Permanent'}`,
      '',
    ],
  };
}

async function loadTeacher(teacherId: string): Promise<TeacherProfile> {
  const profile = await findUserById(teacherId);
  if (!profile || profile.role !== 'TEACHER') {
    throw new HttpError(404, 'TEACHER_NOT_FOUND', 'Teacher not found');
  }
  return profile;
}

// D-03: official teacher timetable, limited to the teacher's own published
// sessions. Shared by the teacher self-service and the N1/N2/N3 edition.
export async function getTeacherTimetableDocument(teacherId: string) {
  const profile = await loadTeacher(teacherId);
  const header = await headerLines(profile);
  const from = new Date(Date.now() - 30 * 24 * 3600 * 1000);
  const to = new Date(Date.now() + 120 * 24 * 3600 * 1000);
  const sessions = await listSessions({
    teacherId,
    from,
    to,
    publishedOnly: true,
  });

  const lines = [
    ...header.lines,
    'EMPLOI DU TEMPS ENSEIGNANT',
    '',
    'Matière'.padEnd(32) + 'Type'.padEnd(7) + 'Groupe'.padEnd(16) + 'Salle'.padEnd(12) + 'Horaire',
    '-'.repeat(96),
  ];

  for (const session of sessions) {
    lines.push(
      `${session.courseCode} ${session.courseName}`.slice(0, 30).padEnd(32) +
        (TYPE_LABEL[session.sessionType] ?? session.sessionType).padEnd(7) +
        session.groupName.slice(0, 14).padEnd(16) +
        session.roomName.slice(0, 10).padEnd(12) +
        formatDate(session.startsAt),
    );
  }

  if (sessions.length === 0) {
    lines.push('Aucune séance publiée sur la période.');
  }
  lines.push('', `Total : ${sessions.length} séance(s) publiée(s).`);

  return {
    body: createTextPdf(lines),
    fileName: `emploi-du-temps-${teacherId.slice(0, 8)}.pdf`,
  };
}

// D-05: weekly workload detail. Uses exactly the same RG-15 computation as the
// Teacher screen, including "non configuré" when N1 has not set a weight.
export async function getTeacherWorkloadDocument(teacherId: string) {
  const profile = await loadTeacher(teacherId);
  const header = await headerLines(profile);
  const workload = await getWorkloadForTeacher(teacherId);

  const lines = [
    ...header.lines,
    'VOLUME HORAIRE HEBDOMADAIRE',
    '',
    `Formule : ${workload.formula}`,
    '',
    'Département'.padEnd(28) + 'CM'.padEnd(5) + 'TD'.padEnd(5) + 'TP'.padEnd(5) + 'Heures',
    '-'.repeat(60),
  ];

  for (const entry of workload.departments) {
    lines.push(
      entry.departmentName.slice(0, 26).padEnd(28) +
        String(entry.counts.lecture).padEnd(5) +
        String(entry.counts.tutorial).padEnd(5) +
        String(entry.counts.practical).padEnd(5) +
        (entry.hours === null ? 'non configuré' : `${entry.hours} h`),
    );
  }

  lines.push(
    '',
    `Total CM/TD/TP : ${workload.counts.lecture} / ${workload.counts.tutorial} / ${workload.counts.practical}`,
    `Total hebdomadaire : ${workload.totalHours === null ? 'non configuré (pondérations N1 manquantes)' : `${workload.totalHours} h`}`,
    `Référence (RG-18) : ${workload.referenceHours === null ? 'non configurée' : `${workload.referenceHours} h`}`,
    `Écart : ${workload.difference === null ? 'non calculable' : `${workload.difference > 0 ? '+' : ''}${workload.difference} h`}`,
    `Statut : ${workload.status === 'UNKNOWN' ? 'indéterminé' : workload.status === 'OVERLOAD' ? 'surcharge' : workload.status === 'UNDERLOAD' ? 'sous-charge' : 'équilibré'}`,
  );

  return {
    body: createTextPdf(lines),
    fileName: `charge-${teacherId.slice(0, 8)}.pdf`,
  };
}

export async function getTeacherTimetablePdf(actor: Actor) {
  if (actor.role !== 'TEACHER') {
    throw new HttpError(403, 'FORBIDDEN', 'Only a teacher can download this document');
  }
  return getTeacherTimetableDocument(actor.id);
}

export async function getTeacherWorkloadPdf(actor: Actor) {
  if (actor.role !== 'TEACHER') {
    throw new HttpError(403, 'FORBIDDEN', 'Only a teacher can download this document');
  }
  return getTeacherWorkloadDocument(actor.id);
}
