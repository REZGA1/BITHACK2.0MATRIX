import { db } from '../../shared/db.js';
import { auditLog } from './audit.schema.js';

type AuditEntry = {
  // Null for system actions (automatic detection, scheduled jobs).
  actorId: string | null;
  targetUserId?: string | null;
  action: string;
  details?: Record<string, unknown>;
};

export async function recordAudit(entry: AuditEntry): Promise<void> {
  await db.insert(auditLog).values({
    actorId: entry.actorId,
    targetUserId: entry.targetUserId ?? null,
    action: entry.action,
    details: entry.details ?? {},
  });
}
