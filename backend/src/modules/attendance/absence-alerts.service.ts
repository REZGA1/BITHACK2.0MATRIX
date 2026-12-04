import {
  createNotificationsForUsers,
  listChefsForDepartment,
} from '../notifications/notifications.repository.js';
import {
  clearAbsenceAlert,
  createAbsenceAlertRecord,
  getAbsenceRateForCourse,
  getStudentContext,
  hasAbsenceAlert,
} from './attendance.repository.js';

// Evaluates the module's configured threshold. An alert is emitted only once
// per student/module crossing, even if later sessions keep the rate above it.
export async function evaluateAbsenceThreshold(
  studentId: string,
  courseId: string,
  sessionId?: string | null,
): Promise<void> {
  const rate = await getAbsenceRateForCourse(studentId, courseId);
  if (!rate || rate.total === 0) {
    return;
  }
  if (rate.rate <= rate.threshold) {
    // The student is back under the threshold (for example after an accepted
    // justification). Clear the marker so a later re-crossing alerts again.
    await clearAbsenceAlert(studentId, courseId);
    return;
  }

  if (await hasAbsenceAlert(studentId, courseId)) {
    return;
  }

  const created = await createAbsenceAlertRecord({
    studentId,
    courseId,
    sessionId: sessionId ?? null,
    threshold: rate.threshold,
    rate: rate.rate,
  });
  if (!created) {
    return;
  }

  const student = await getStudentContext(studentId);
  const message = `Votre taux d'absence en ${rate.courseCode} — ${rate.courseName} atteint ${rate.rate} %, au-delà du seuil de ${rate.threshold} %.`;

  await createNotificationsForUsers([studentId], {
    type: 'ABSENCE_THRESHOLD',
    title: "Seuil d'absence dépassé",
    message,
    relatedEntityId: courseId,
  });

  if (student?.departmentId) {
    const chefIds = await listChefsForDepartment(student.departmentId);
    await createNotificationsForUsers(chefIds, {
      type: 'ABSENCE_THRESHOLD',
      title: "Seuil d'absence dépassé",
      message: `${student.name} (${student.groupName ?? 'groupe non affecté'}) dépasse le seuil d'absence de ${rate.courseCode} — ${rate.courseName} : ${rate.rate} % pour un seuil de ${rate.threshold} %.`,
      relatedEntityId: courseId,
    });
  }
}
