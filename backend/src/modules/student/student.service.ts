import { HttpError } from '../../shared/http-error.js';
import type { Actor } from '../auth/auth.actor.js';
import { getMyAbsenceRate } from '../attendance/attendance.service.js';
import { getMyExams } from '../exams/exams.service.js';
import { getMyDecisions } from '../decisions/decisions.service.js';
import { getMyNotifications } from '../notifications/notifications.service.js';
import { loadStudentTimetable } from '../timetable/timetable.service.js';

// One aggregated request for the Student dashboard: fewer round-trips and a
// bounded payload for the first screen.
export async function getStudentOverview(actor: Actor) {
  if (actor.role !== 'STUDENT') {
    throw new HttpError(403, 'FORBIDDEN', 'This overview is reserved for students');
  }

  const from = new Date();
  const to = new Date(from.getTime() + 14 * 24 * 3600 * 1000);

  const [rates, timetable, exams, notifications, decisions] = await Promise.all([
    getMyAbsenceRate(actor),
    loadStudentTimetable(actor, {
      from,
      to,
      semester: undefined,
    }),
    getMyExams(actor, {
      from: from.toISOString(),
      to: new Date(from.getTime() + 120 * 24 * 3600 * 1000).toISOString(),
    }),
    getMyNotifications(actor),
    getMyDecisions(actor),
  ]);
  const debts = timetable.debts;

  return {
    rates,
    upcomingSessions: timetable.sessions.slice(0, 5),
    calendar: timetable.calendar,
    upcomingExams: exams.slice(0, 3),
    notifications: {
      unread: notifications.unread,
      latest: notifications.notifications.slice(0, 3),
    },
    decisions: decisions.slice(0, 1),
    debts: debts.map((debt) => ({
      id: debt.id,
      courseCode: debt.courseCode,
      courseName: debt.courseName,
      groupName: debt.groupName,
      hasConflict: debt.hasConflict,
    })),
  };
}
