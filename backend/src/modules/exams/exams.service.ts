import { HttpError } from '../../shared/http-error.js';
import type { Actor } from '../auth/auth.actor.js';
import { findGroupById } from '../departments/departments.repository.js';
import {
  listPublishedExamsForStudent,
  listRoomsForExams,
  type ExamRoomRow,
} from './exams.repository.js';
import type { ListExamsQuery } from './exams.validation.js';

function pickRoom(
  rooms: ExamRoomRow[],
  section: string | null,
  subgroup: string | null,
): ExamRoomRow | null {
  if (rooms.length === 0) {
    return null;
  }

  const scored = rooms
    .map((entry) => {
      let score = 0;
      if (entry.section && section && entry.section === section) {
        score += 2;
      } else if (entry.section) {
        score -= 2;
      }
      if (entry.subgroup && subgroup && entry.subgroup === subgroup) {
        score += 4;
      } else if (entry.subgroup) {
        score -= 4;
      }
      return { entry, score };
    })
    .sort((a, b) => b.score - a.score);

  return scored[0]?.entry ?? null;
}

export async function getMyExams(actor: Actor, query: ListExamsQuery) {
  if (actor.role !== 'STUDENT') {
    throw new HttpError(403, 'FORBIDDEN', 'Only students can read their examination schedule');
  }
  if (!actor.groupId) {
    throw new HttpError(409, 'NO_GROUP_ASSIGNED', 'Votre groupe académique n’est pas renseigné.');
  }

  const group = await findGroupById(actor.groupId);
  const exams = await listPublishedExamsForStudent({
    studentId: actor.id,
    groupId: actor.groupId,
    from: query.from ? new Date(query.from) : undefined,
    to: query.to ? new Date(query.to) : undefined,
    semester: query.semester,
  });

  const rooms = await listRoomsForExams(exams.map((entry) => entry.id));
  const roomsByExam = new Map<string, ExamRoomRow[]>();
  for (const entry of rooms) {
    const list = roomsByExam.get(entry.examId) ?? [];
    list.push(entry);
    roomsByExam.set(entry.examId, list);
  }

  return exams.map((entry) => {
    const availableRooms = roomsByExam.get(entry.id) ?? [];
    const assigned = pickRoom(
      availableRooms,
      entry.groupSection ?? group?.section ?? null,
      actor.subgroup,
    );
    return {
      ...entry,
      isDebt: entry.groupId !== actor.groupId,
      roomId: assigned?.roomId ?? null,
      roomName: assigned?.roomName ?? null,
      roomBuilding: assigned?.roomBuilding ?? null,
      rooms: availableRooms.map((roomEntry) => ({
        roomId: roomEntry.roomId,
        roomName: roomEntry.roomName,
        building: roomEntry.roomBuilding,
        section: roomEntry.section,
        subgroup: roomEntry.subgroup,
      })),
    };
  });
}
