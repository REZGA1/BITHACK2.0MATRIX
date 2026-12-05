import { isUniqueViolation, uniqueViolationConstraint } from '../../shared/db-errors.js';
import { HttpError } from '../../shared/http-error.js';
import { recordAudit } from '../audit/audit.repository.js';
import type { Actor } from '../auth/auth.actor.js';
import { createNotificationsForUsers } from '../notifications/notifications.repository.js';
import { findRoomById, updateRoomAttributionRecord } from '../timetable/timetable.repository.js';
import {
  createRoomAssignmentRequestRecord,
  decideRoomAssignmentRequestRecord,
  findPendingRequestForRoom,
  findRoomAssignmentRequest,
  listActiveChefsForDepartment,
  listDoyens,
  listRoomAssignmentRequests,
  rejectOtherPendingRequests,
} from './room-assignments.repository.js';
import type {
  CreateRoomAssignmentRequestInput,
  DecideRoomAssignmentRequestInput,
  ListRoomAssignmentRequestsQuery,
} from './room-assignments.validation.js';

function requireChefDepartment(actor: Actor): string {
  if (actor.role !== 'CHEF_DE_DEPARTEMENT' || !actor.departmentId) {
    throw new HttpError(403, 'FORBIDDEN', 'Only the Chef de département can request a room');
  }
  return actor.departmentId;
}

// C-02: the Chef proposes a room for their department. The room is unchanged
// until the Doyen approves.
export async function requestRoomAssignment(actor: Actor, input: CreateRoomAssignmentRequestInput) {
  const departmentId = requireChefDepartment(actor);
  const room = await findRoomById(input.roomId);
  if (!room) {
    throw new HttpError(404, 'ROOM_NOT_FOUND', 'Salle introuvable.');
  }
  if (room.departmentId === departmentId) {
    throw new HttpError(
      409,
      'ROOM_ALREADY_ASSIGNED',
      'Cette salle est déjà attribuée à votre département.',
    );
  }
  if (await findPendingRequestForRoom(input.roomId)) {
    throw new HttpError(
      409,
      'ROOM_REQUEST_PENDING',
      'Une demande est déjà en attente pour cette salle.',
    );
  }

  let requestId: string;
  try {
    requestId = await createRoomAssignmentRequestRecord({
      roomId: room.id,
      departmentId,
      requestedById: actor.id,
      reason: input.reason,
    });
  } catch (error) {
    if (
      isUniqueViolation(error) &&
      uniqueViolationConstraint(error) === 'room_assignment_request_pending_idx'
    ) {
      throw new HttpError(
        409,
        'ROOM_REQUEST_PENDING',
        'Une demande est déjà en attente pour cette salle.',
      );
    }
    throw error;
  }

  const doyens = await listDoyens();
  await createNotificationsForUsers(doyens, {
    type: 'ROOM_ASSIGNMENT_REQUESTED',
    title: 'Demande d’attribution de salle',
    message: `${room.name} est demandée pour le département (motif : ${input.reason}).`,
    relatedEntityId: requestId,
  });
  await recordAudit({
    actorId: actor.id,
    action: 'ROOM_ASSIGNMENT_REQUESTED',
    details: {
      requestId,
      roomId: room.id,
      roomName: room.name,
      departmentId,
      currentDepartmentId: room.departmentId,
      reason: input.reason,
    },
  });

  return findRoomAssignmentRequest(requestId);
}

export async function getRoomAssignmentRequests(
  actor: Actor,
  query: ListRoomAssignmentRequestsQuery,
) {
  if (actor.role === 'CHEF_DE_DEPARTEMENT') {
    const departmentId = requireChefDepartment(actor);
    return listRoomAssignmentRequests({ departmentId, status: query.status });
  }
  if (actor.role === 'DOYEN') {
    return listRoomAssignmentRequests({ status: query.status });
  }
  throw new HttpError(403, 'FORBIDDEN', 'You cannot read room assignment requests');
}

export async function decideRoomAssignmentRequest(
  actor: Actor,
  requestId: string,
  input: DecideRoomAssignmentRequestInput,
) {
  if (actor.role !== 'DOYEN') {
    throw new HttpError(403, 'FORBIDDEN', 'Only the Doyen can approve a room assignment');
  }

  const request = await findRoomAssignmentRequest(requestId);
  if (!request) {
    throw new HttpError(404, 'ROOM_REQUEST_NOT_FOUND', 'Demande introuvable.');
  }
  if (request.status !== 'PENDING') {
    throw new HttpError(409, 'ROOM_REQUEST_DECIDED', 'Cette demande a déjà été traitée.');
  }

  if (input.decision === 'APPROVED') {
    await updateRoomAttributionRecord(request.roomId, {
      departmentId: request.departmentId,
      attributedById: actor.id,
      attributedAt: new Date(),
    });
    await rejectOtherPendingRequests(request.roomId, request.id);
  }

  await decideRoomAssignmentRequestRecord(request.id, {
    status: input.decision,
    decidedById: actor.id,
    decisionReason: input.reason?.trim() || null,
  });

  await createNotificationsForUsers(
    [request.requestedById, ...(await listActiveChefsForDepartment(request.departmentId))],
    {
      type: input.decision === 'APPROVED' ? 'ROOM_ASSIGNMENT_APPROVED' : 'ROOM_ASSIGNMENT_REJECTED',
      title:
        input.decision === 'APPROVED'
          ? 'Attribution de salle approuvée'
          : 'Attribution de salle refusée',
      message:
        input.decision === 'APPROVED'
          ? `${request.roomName} est désormais attribuée à votre département.`
          : `${request.roomName} n’a pas été attribuée : ${input.reason ?? 'motif non précisé'}.`,
      relatedEntityId: request.id,
    },
  );

  await recordAudit({
    actorId: actor.id,
    action: input.decision === 'APPROVED' ? 'ROOM_ASSIGNMENT_APPROVED' : 'ROOM_ASSIGNMENT_REJECTED',
    details: {
      requestId: request.id,
      roomId: request.roomId,
      roomName: request.roomName,
      departmentId: request.departmentId,
      before: { departmentId: request.currentRoomDepartmentId },
      after:
        input.decision === 'APPROVED'
          ? { departmentId: request.departmentId }
          : { departmentId: request.currentRoomDepartmentId },
      reason: input.reason ?? request.reason,
    },
  });

  return findRoomAssignmentRequest(request.id);
}
