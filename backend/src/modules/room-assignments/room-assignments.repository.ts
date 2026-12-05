import { and, asc, desc, eq, ne, type SQL } from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';
import { db } from '../../shared/db.js';
import { user } from '../auth/auth.schema.js';
import { department } from '../departments/departments.schema.js';
import { room } from '../timetable/timetable.schema.js';
import { roomAssignmentRequest, type RoomAssignmentStatus } from './room-assignments.schema.js';

export type RoomAssignmentRequestRow = {
  id: string;
  roomId: string;
  roomName: string;
  roomBuilding: string | null;
  roomCapacity: number | null;
  roomType: string;
  currentRoomDepartmentId: string | null;
  currentRoomDepartmentName: string | null;
  departmentId: string;
  departmentName: string;
  requestedById: string;
  requestedByName: string;
  reason: string;
  status: RoomAssignmentStatus;
  decidedById: string | null;
  decidedByName: string | null;
  decidedAt: Date | null;
  decisionReason: string | null;
  createdAt: Date;
  updatedAt: Date;
};

const decider = alias(user, 'room_assignment_decider');
const currentDepartment = alias(department, 'room_assignment_current_department');

const selection = {
  id: roomAssignmentRequest.id,
  roomId: roomAssignmentRequest.roomId,
  roomName: room.name,
  roomBuilding: room.building,
  roomCapacity: room.capacity,
  roomType: room.type,
  currentRoomDepartmentId: room.departmentId,
  currentRoomDepartmentName: currentDepartment.name,
  departmentId: roomAssignmentRequest.departmentId,
  departmentName: department.name,
  requestedById: roomAssignmentRequest.requestedById,
  requestedByName: user.name,
  reason: roomAssignmentRequest.reason,
  status: roomAssignmentRequest.status,
  decidedById: roomAssignmentRequest.decidedById,
  decidedByName: decider.name,
  decidedAt: roomAssignmentRequest.decidedAt,
  decisionReason: roomAssignmentRequest.decisionReason,
  createdAt: roomAssignmentRequest.createdAt,
  updatedAt: roomAssignmentRequest.updatedAt,
};

function baseQuery() {
  return db
    .select(selection)
    .from(roomAssignmentRequest)
    .innerJoin(room, eq(roomAssignmentRequest.roomId, room.id))
    .innerJoin(department, eq(roomAssignmentRequest.departmentId, department.id))
    .leftJoin(currentDepartment, eq(room.departmentId, currentDepartment.id))
    .innerJoin(user, eq(roomAssignmentRequest.requestedById, user.id))
    .leftJoin(decider, eq(roomAssignmentRequest.decidedById, decider.id));
}

export async function listRoomAssignmentRequests(input: {
  departmentId?: string;
  status?: RoomAssignmentStatus;
}): Promise<RoomAssignmentRequestRow[]> {
  const conditions: SQL[] = [];
  if (input.departmentId) {
    conditions.push(eq(roomAssignmentRequest.departmentId, input.departmentId));
  }
  if (input.status) {
    conditions.push(eq(roomAssignmentRequest.status, input.status));
  }
  return baseQuery()
    .where(conditions.length > 0 ? and(...conditions) : undefined)
    .orderBy(desc(roomAssignmentRequest.createdAt));
}

export async function findRoomAssignmentRequest(
  id: string,
): Promise<RoomAssignmentRequestRow | undefined> {
  const rows = await baseQuery().where(eq(roomAssignmentRequest.id, id)).limit(1);
  return rows[0];
}

export async function findPendingRequestForRoom(roomId: string): Promise<string | undefined> {
  const rows = await db
    .select({ id: roomAssignmentRequest.id })
    .from(roomAssignmentRequest)
    .where(
      and(eq(roomAssignmentRequest.roomId, roomId), eq(roomAssignmentRequest.status, 'PENDING')),
    )
    .limit(1);
  return rows[0]?.id;
}

export async function createRoomAssignmentRequestRecord(input: {
  roomId: string;
  departmentId: string;
  requestedById: string;
  reason: string;
}) {
  const rows = await db
    .insert(roomAssignmentRequest)
    .values({
      roomId: input.roomId,
      departmentId: input.departmentId,
      requestedById: input.requestedById,
      reason: input.reason,
      status: 'PENDING',
    })
    .returning({ id: roomAssignmentRequest.id });
  return rows[0]!.id;
}

export async function decideRoomAssignmentRequestRecord(
  id: string,
  input: {
    status: RoomAssignmentStatus;
    decidedById: string;
    decisionReason: string | null;
  },
) {
  await db
    .update(roomAssignmentRequest)
    .set({
      status: input.status,
      decidedById: input.decidedById,
      decisionReason: input.decisionReason,
      decidedAt: new Date(),
      updatedAt: new Date(),
    })
    .where(eq(roomAssignmentRequest.id, id));
}

// Once a room is approved for a department, other pending requests for the
// same room become obsolete.
export async function rejectOtherPendingRequests(roomId: string, exceptId: string) {
  await db
    .update(roomAssignmentRequest)
    .set({
      status: 'REJECTED',
      decisionReason: 'Salle attribuée à un autre département.',
      decidedAt: new Date(),
      updatedAt: new Date(),
    })
    .where(
      and(
        eq(roomAssignmentRequest.roomId, roomId),
        eq(roomAssignmentRequest.status, 'PENDING'),
        ne(roomAssignmentRequest.id, exceptId),
      ),
    );
}

export async function listDoyens(): Promise<string[]> {
  const rows = await db
    .select({ id: user.id })
    .from(user)
    .where(and(eq(user.role, 'DOYEN'), eq(user.status, 'ACTIVE')));
  return rows.map((row) => row.id);
}

export async function listActiveChefsForDepartment(departmentId: string): Promise<string[]> {
  const rows = await db
    .select({ id: user.id })
    .from(user)
    .where(
      and(
        eq(user.departmentId, departmentId),
        eq(user.role, 'CHEF_DE_DEPARTEMENT'),
        eq(user.status, 'ACTIVE'),
      ),
    )
    .orderBy(asc(user.name));
  return rows.map((row) => row.id);
}
