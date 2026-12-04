import { and, desc, eq } from 'drizzle-orm';
import { db } from '../../shared/db.js';
import { user } from '../auth/auth.schema.js';
import { department } from '../departments/departments.schema.js';
import { exclusionDecision } from './decisions.schema.js';

export type DecisionRow = {
  id: string;
  studentId: string;
  studentName: string;
  departmentId: string;
  departmentName: string;
  status: 'PROPOSED' | 'CONFIRMED' | 'REJECTED';
  reason: string | null;
  decisionNumber: string;
  verificationCode: string;
  issuedAt: Date | null;
  documentObjectKey: string;
  fileName: string;
  contentType: string;
  size: number;
  createdAt: Date;
};

const decisionSelection = {
  id: exclusionDecision.id,
  studentId: exclusionDecision.studentId,
  studentName: user.name,
  departmentId: exclusionDecision.departmentId,
  departmentName: department.name,
  status: exclusionDecision.status,
  reason: exclusionDecision.reason,
  decisionNumber: exclusionDecision.decisionNumber,
  verificationCode: exclusionDecision.verificationCode,
  issuedAt: exclusionDecision.issuedAt,
  documentObjectKey: exclusionDecision.documentObjectKey,
  fileName: exclusionDecision.fileName,
  contentType: exclusionDecision.contentType,
  size: exclusionDecision.size,
  createdAt: exclusionDecision.createdAt,
};

function decisionQuery() {
  return db
    .select(decisionSelection)
    .from(exclusionDecision)
    .innerJoin(user, eq(exclusionDecision.studentId, user.id))
    .innerJoin(department, eq(exclusionDecision.departmentId, department.id));
}

export async function listDecisionsForStudent(studentId: string): Promise<DecisionRow[]> {
  return decisionQuery()
    .where(eq(exclusionDecision.studentId, studentId))
    .orderBy(desc(exclusionDecision.createdAt));
}

export async function findDecisionById(id: string): Promise<DecisionRow | undefined> {
  const rows = await decisionQuery().where(eq(exclusionDecision.id, id)).limit(1);
  return rows[0];
}

export async function findDecisionByVerificationCode(
  code: string,
): Promise<DecisionRow | undefined> {
  const rows = await decisionQuery().where(eq(exclusionDecision.verificationCode, code)).limit(1);
  return rows[0];
}

export async function listDecisionsForDepartment(departmentId: string): Promise<DecisionRow[]> {
  return decisionQuery()
    .where(and(eq(exclusionDecision.departmentId, departmentId)))
    .orderBy(desc(exclusionDecision.createdAt));
}
