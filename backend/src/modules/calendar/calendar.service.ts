import { HttpError } from '../../shared/http-error.js';
import { recordAudit } from '../audit/audit.repository.js';
import type { Actor } from '../auth/auth.actor.js';
import {
  createCalendarEntryRecord,
  deleteCalendarEntryRecord,
  findCalendarEntryById,
  listAllCalendarEntries,
  updateCalendarEntryRecord,
} from './calendar.repository.js';
import type { CalendarEntryPayload } from './calendar.validation.js';

function assertRectorat(actor: Actor): void {
  if (actor.role !== 'RECTORAT') {
    throw new HttpError(
      403,
      'FORBIDDEN',
      'Seul le rectorat peut gérer le calendrier universitaire.',
    );
  }
}

function toRecord(payload: CalendarEntryPayload) {
  return {
    name: payload.name,
    type: payload.type,
    startsAt: new Date(payload.startsAt),
    endsAt: new Date(payload.endsAt),
  };
}

export async function listUniversityCalendar(actor: Actor) {
  assertRectorat(actor);
  return listAllCalendarEntries();
}

export async function createUniversityCalendarEntry(actor: Actor, payload: CalendarEntryPayload) {
  assertRectorat(actor);
  const created = await createCalendarEntryRecord(toRecord(payload));
  if (!created) {
    throw new HttpError(500, 'CALENDAR_CREATE_FAILED', 'Impossible de créer l’entrée.');
  }
  await recordAudit({
    actorId: actor.id,
    action: 'CALENDAR_ENTRY_CREATED',
    details: { entryId: created.id, type: created.type, name: created.name },
  });
  return created;
}

export async function updateUniversityCalendarEntry(
  actor: Actor,
  id: string,
  payload: CalendarEntryPayload,
) {
  assertRectorat(actor);
  const existing = await findCalendarEntryById(id);
  if (!existing) {
    throw new HttpError(404, 'CALENDAR_ENTRY_NOT_FOUND', 'Entrée de calendrier introuvable.');
  }
  const updated = await updateCalendarEntryRecord(id, toRecord(payload));
  if (!updated) {
    throw new HttpError(404, 'CALENDAR_ENTRY_NOT_FOUND', 'Entrée de calendrier introuvable.');
  }
  await recordAudit({
    actorId: actor.id,
    action: 'CALENDAR_ENTRY_UPDATED',
    details: { entryId: id, type: updated.type, name: updated.name },
  });
  return updated;
}

export async function deleteUniversityCalendarEntry(actor: Actor, id: string) {
  assertRectorat(actor);
  const deleted = await deleteCalendarEntryRecord(id);
  if (!deleted) {
    throw new HttpError(404, 'CALENDAR_ENTRY_NOT_FOUND', 'Entrée de calendrier introuvable.');
  }
  await recordAudit({
    actorId: actor.id,
    action: 'CALENDAR_ENTRY_DELETED',
    details: { entryId: id },
  });
}
