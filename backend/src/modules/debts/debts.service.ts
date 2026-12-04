import { HttpError } from '../../shared/http-error.js';
import type { Actor } from '../auth/auth.actor.js';
import type { Semester } from '../auth/auth.constants.js';
import { listStudentSessions, type TimetableSession } from '../timetable/timetable.repository.js';
import {
  findActiveDebtForCourseGroup,
  findDebtById,
  listDebtSessionChoices,
  listDebtsForStudent,
  setDebtSessionChoice,
  type DebtRow,
} from './debts.repository.js';

export type DebtSession = TimetableSession & {
  selected: boolean;
  requiresChoice: boolean;
  overlaps: { sessionId: string; courseCode: string; startsAt: Date; endsAt: Date }[];
};

export type DebtWithSessions = DebtRow & {
  sessions: DebtSession[];
  hasConflict: boolean;
};

function overlaps(a: TimetableSession, b: TimetableSession): boolean {
  return a.startsAt.getTime() < b.endsAt.getTime() && a.endsAt.getTime() > b.startsAt.getTime();
}

function sameDebt(session: TimetableSession, debt: DebtRow): boolean {
  return session.courseId === debt.courseId && session.groupId === debt.groupId;
}

async function getStudentSessions(actor: Actor, semester?: Semester): Promise<TimetableSession[]> {
  if (!actor.groupId) {
    return [];
  }
  return listStudentSessions({
    studentId: actor.id,
    groupId: actor.groupId,
    semester,
    subgroup: actor.subgroup,
  });
}

export async function getMyDebts(actor: Actor, semester?: Semester): Promise<DebtWithSessions[]> {
  if (actor.role !== 'STUDENT') {
    throw new HttpError(403, 'FORBIDDEN', 'Only students have academic debts');
  }
  if (!actor.groupId) {
    return [];
  }

  const [debts, allSessions] = await Promise.all([
    listDebtsForStudent(actor.id, semester),
    getStudentSessions(actor, semester),
  ]);

  const result: DebtWithSessions[] = [];

  for (const debt of debts) {
    const choices = new Set(await listDebtSessionChoices(debt.id));
    const debtSessions = allSessions.filter(
      (session) => sameDebt(session, debt) && session.status !== 'CANCELLED',
    );

    const enriched: DebtSession[] = debtSessions.map((session) => {
      const conflicts = allSessions.filter(
        (other) => other.id !== session.id && overlaps(session, other),
      );
      return {
        ...session,
        requiresChoice: conflicts.length > 0,
        selected: conflicts.length === 0 || choices.has(session.id),
        overlaps: conflicts.map((other) => ({
          sessionId: other.id,
          courseCode: other.courseCode,
          startsAt: other.startsAt,
          endsAt: other.endsAt,
        })),
      };
    });

    result.push({
      ...debt,
      sessions: enriched,
      hasConflict: enriched.some((session) => session.requiresChoice),
    });
  }

  return result;
}

export async function chooseDebtSession(
  actor: Actor,
  debtId: string,
  sessionId: string,
): Promise<DebtWithSessions> {
  if (actor.role !== 'STUDENT') {
    throw new HttpError(403, 'FORBIDDEN', 'Only the concerned student can choose a session');
  }

  const debt = await findDebtById(debtId);
  if (!debt || debt.studentId !== actor.id) {
    throw new HttpError(404, 'DEBT_NOT_FOUND', 'Academic debt not found');
  }
  if (debt.status !== 'ACTIVE') {
    throw new HttpError(409, 'DEBT_CLOSED', 'This academic debt is closed');
  }

  const sessions = await listStudentSessions({
    studentId: actor.id,
    groupId: actor.groupId ?? '',
    semester: debt.semester,
    subgroup: actor.subgroup,
  });
  const target = sessions.find((session) => session.id === sessionId);
  if (!target || !sameDebt(target, debt)) {
    throw new HttpError(
      400,
      'INVALID_DEBT_SESSION',
      'This session does not belong to the selected academic debt',
    );
  }
  if (target.status === 'CANCELLED') {
    throw new HttpError(409, 'SESSION_CANCELLED', 'This session has been cancelled');
  }

  await setDebtSessionChoice(debt.id, sessionId);

  const debts = await getMyDebts(actor, debt.semester);
  const updated = debts.find((entry) => entry.id === debt.id);
  if (!updated) {
    throw new HttpError(404, 'DEBT_NOT_FOUND', 'Academic debt not found');
  }
  return updated;
}

// Used by QR check-in. Returns a precise reason when the student may not
// register for a debt-group session.
export async function evaluateDebtEligibility(
  actor: Actor,
  session: Pick<TimetableSession, 'id' | 'courseId' | 'groupId' | 'status'>,
): Promise<
  { allowed: true; debtId: string | null } | { allowed: false; code: string; message: string }
> {
  if (actor.role !== 'STUDENT') {
    return { allowed: false, code: 'FORBIDDEN', message: 'Seuls les étudiants peuvent pointer.' };
  }
  if (!actor.groupId) {
    return {
      allowed: false,
      code: 'NO_GROUP_ASSIGNED',
      message: 'Votre groupe académique n’est pas encore renseigné.',
    };
  }
  if (session.groupId === actor.groupId) {
    return { allowed: true, debtId: null };
  }

  const debt = await findActiveDebtForCourseGroup(actor.id, session.courseId, session.groupId);
  if (!debt) {
    return {
      allowed: false,
      code: 'NOT_ENROLLED',
      message: 'Vous n’êtes pas inscrit à cette séance.',
    };
  }

  const allSessions = await getStudentSessions(actor, debt.semester);
  const target = allSessions.find((entry) => entry.id === session.id);
  if (!target) {
    return {
      allowed: false,
      code: 'NOT_ENROLLED',
      message: 'Vous n’êtes pas inscrit à cette séance.',
    };
  }

  const conflicts = allSessions.filter(
    (other) => other.id !== target.id && overlaps(target, other),
  );
  if (conflicts.length === 0) {
    return { allowed: true, debtId: debt.id };
  }

  const choices = new Set(await listDebtSessionChoices(debt.id));
  if (choices.has(target.id)) {
    return { allowed: true, debtId: debt.id };
  }

  return {
    allowed: false,
    code: 'DEBT_SESSION_REQUIRED',
    message:
      'Cette séance de dette chevauche une autre séance. Choisissez la séance que vous suivez avant de pointer.',
  };
}
