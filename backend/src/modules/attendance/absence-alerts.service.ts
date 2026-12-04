import {
  createNotificationsForUsers,
  listChefsForDepartment,
} from '../notifications/notifications.repository.js';
import {
  clearAbsenceAlertLevel,
  clearAbsenceAlerts,
  createAbsenceAlertRecord,
  getAbsenceRateForCourse,
  getStudentContext,
  hasAbsenceAlert,
} from './attendance.repository.js';

// RG-13: the threshold is a number of counted unjustified absences.
// - at the threshold: pre-warning to the Student;
// - above the threshold: alert to the Student and the Chef;
// - back below the threshold: markers are cleared so a later crossing re-arms.
export async function evaluateAbsenceThreshold(
  studentId: string,
  courseId: string,
  sessionId?: string | null,
): Promise<void> {
  const rate = await getAbsenceRateForCourse(studentId, courseId);
  if (!rate) {
    return;
  }

  if (!rate.countAbsences || rate.countedAbsences < rate.threshold) {
    await clearAbsenceAlerts(studentId, courseId);
    return;
  }

  if (rate.countedAbsences === rate.threshold) {
    // The student may have come back down from an exceeded state.
    await clearAbsenceAlertLevel(studentId, courseId, 'EXCEEDED');
    await notifyWarning(studentId, rate, sessionId);
    return;
  }

  await notifyWarning(studentId, rate, sessionId);
  await notifyExceeded(studentId, rate, sessionId);
}

async function notifyWarning(
  studentId: string,
  rate: NonNullable<Awaited<ReturnType<typeof getAbsenceRateForCourse>>>,
  sessionId?: string | null,
): Promise<void> {
  if (await hasAbsenceAlert(studentId, rate.courseId, 'WARNING')) {
    return;
  }
  const created = await createAbsenceAlertRecord({
    studentId,
    courseId: rate.courseId,
    sessionId: sessionId ?? null,
    threshold: rate.threshold,
    rate: rate.rate,
    level: 'WARNING',
  });
  if (!created) {
    return;
  }

  await createNotificationsForUsers([studentId], {
    type: 'ABSENCE_THRESHOLD_WARNING',
    title: 'Pré-avertissement d’absence',
    message: `Vous atteignez ${rate.countedAbsences} absence(s) comptée(s) en ${rate.courseCode} — ${rate.courseName}, soit le seuil de ${rate.threshold}. Une absence supplémentaire déclenchera une alerte.`,
    relatedEntityId: rate.courseId,
  });
}

async function notifyExceeded(
  studentId: string,
  rate: NonNullable<Awaited<ReturnType<typeof getAbsenceRateForCourse>>>,
  sessionId?: string | null,
): Promise<void> {
  if (await hasAbsenceAlert(studentId, rate.courseId, 'EXCEEDED')) {
    return;
  }
  const created = await createAbsenceAlertRecord({
    studentId,
    courseId: rate.courseId,
    sessionId: sessionId ?? null,
    threshold: rate.threshold,
    rate: rate.rate,
    level: 'EXCEEDED',
  });
  if (!created) {
    return;
  }

  const student = await getStudentContext(studentId);
  await createNotificationsForUsers([studentId], {
    type: 'ABSENCE_THRESHOLD_EXCEEDED',
    title: 'Seuil d’absence dépassé',
    message: `Votre nombre d’absences comptées en ${rate.courseCode} — ${rate.courseName} dépasse le seuil de ${rate.threshold} (${rate.countedAbsences} absences).`,
    relatedEntityId: rate.courseId,
  });

  if (student?.departmentId) {
    const chefIds = await listChefsForDepartment(student.departmentId);
    await createNotificationsForUsers(chefIds, {
      type: 'ABSENCE_THRESHOLD_EXCEEDED',
      title: 'Seuil d’absence dépassé',
      message: `${student.name} (${student.groupName ?? 'groupe non affecté'}) dépasse le seuil de ${rate.courseCode} — ${rate.courseName} : ${rate.countedAbsences} absences comptées pour un seuil de ${rate.threshold}.`,
      relatedEntityId: rate.courseId,
    });
  }
}
