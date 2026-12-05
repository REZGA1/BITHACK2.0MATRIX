import { Loader2 } from 'lucide-react';
import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { Button } from '@/components/ui/button';
import { ErrorAlert } from '@/components/ui/error-alert';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select } from '@/components/ui/select';
import { useI18n } from '@/i18n/I18nProvider';
import type { TranslationKey } from '@/i18n/translations';
import { ApiError, apiRequest } from '@/lib/api';
import { dateInputValue, isTeachingDate, toIsoFromLocal } from '@/lib/format';
import { NORMAL_SLOTS, slotFromKey, slotKey, type TimeSlot } from '@/lib/time-grid';
import type { AppUser, Course, Department, Room, TimetableSession } from '@/lib/types';

type SessionFormProps = {
  actor: AppUser;
  departments: Department[];
  courses: Course[];
  rooms: Room[];
  defaultDate: Date;
  onCreated: (session: TimetableSession, warnings?: string[]) => void;
  onCancel: () => void;
};

type EligibleTeacher = {
  id: string;
  name: string;
  firstName: string;
  lastName: string;
  teacherStatus: string | null;
  grade: string | null;
  preferenceRank: number | null;
  preferredSlots: string[];
  unavailableSlots: string[];
};

type SessionProposal = {
  startsAt: string;
  endsAt: string;
  roomId: string;
  roomName: string;
  reason: 'SAME_TRIO' | 'FREE_SLOT';
};

type AvailableRoom = {
  id: string;
  name: string;
  building: string | null;
  capacity: number | null;
  type: string;
};

type AvailableRooms = {
  headcount: number;
  homeCount: number;
  debtCount: number;
  groupBusy: boolean;
  teacherBusy: boolean;
  rooms: AvailableRoom[];
};

function timePart(value: string): string {
  const date = new Date(value);
  return `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`;
}

const SESSION_TYPES = ['LECTURE', 'TUTORIAL', 'PRACTICAL'] as const;
const SEMESTERS = ['S1', 'S2'] as const;
const FRENCH_DAYS = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'];

function normalizeSlotText(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
}

// Mirrors the RG-08 slot matching used by the API so the form can propose the
// teachers who declared the selected day/time as preferred.
function matchesSlot(slot: string, date: string, start: string): boolean {
  if (!date || !start) {
    return false;
  }
  const parsed = new Date(`${date}T${start}:00`);
  if (Number.isNaN(parsed.getTime())) {
    return false;
  }
  const text = normalizeSlotText(slot);
  const day = FRENCH_DAYS[parsed.getDay()];
  return (day ? text.includes(day) : false) || text.includes(start);
}

export default function SessionForm({
  actor,
  departments,
  courses,
  rooms,
  defaultDate,
  onCreated,
  onCancel,
}: SessionFormProps) {
  const { t } = useI18n();
  const isDoyen = actor.role === 'DOYEN';
  const isChef = actor.role === 'CHEF_DE_DEPARTEMENT';
  const initialDepartment = isDoyen ? '' : (actor.departmentId ?? '');
  const [departmentId, setDepartmentId] = useState(initialDepartment);
  const [courseId, setCourseId] = useState('');
  const [groupId, setGroupId] = useState('');
  const [teacherId, setTeacherId] = useState('');
  const [roomId, setRoomId] = useState('');
  const [date, setDate] = useState(dateInputValue(defaultDate));
  const [slot, setSlot] = useState('08:00-09:30');
  const [slots, setSlots] = useState<TimeSlot[]>(NORMAL_SLOTS);
  const [startTime, setStartTime] = useState('08:00');
  const [endTime, setEndTime] = useState('09:30');
  const [gridBlocked, setGridBlocked] = useState<string | null>(null);
  const [sessionType, setSessionType] = useState<(typeof SESSION_TYPES)[number]>('LECTURE');
  const [semester, setSemester] = useState<(typeof SEMESTERS)[number]>('S1');
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [eligibleTeachers, setEligibleTeachers] = useState<EligibleTeacher[]>([]);
  const [eligibleLoading, setEligibleLoading] = useState(false);
  const [eligibleError, setEligibleError] = useState<string | null>(null);
  const [proposals, setProposals] = useState<SessionProposal[]>([]);
  const [proposalsLoading, setProposalsLoading] = useState(false);
  const [proposalStatus, setProposalStatus] = useState<string | null>(null);
  const [available, setAvailable] = useState<AvailableRooms | null>(null);
  const [availableLoading, setAvailableLoading] = useState(false);

  const selectedDepartment = departments.find((entry) => entry.id === departmentId);
  const availableCourses = useMemo(
    () => courses.filter((entry) => entry.departmentId === departmentId),
    [courses, departmentId],
  );
  const availableRooms = useMemo(
    () =>
      rooms.filter(
        (entry) => !departmentId || !entry.departmentId || entry.departmentId === departmentId,
      ),
    [rooms, departmentId],
  );

  // V-07: only teachers with a validated assignment for this module, type and
  // group are proposed. The list is re-fetched whenever one of them changes.
  useEffect(() => {
    if (!courseId || !groupId) {
      setEligibleTeachers([]);
      setEligibleError(null);
      setEligibleLoading(false);
      return;
    }

    let cancelled = false;
    setEligibleLoading(true);
    setEligibleError(null);
    const params = new URLSearchParams({ courseId, groupId, sessionType });
    apiRequest<{ teachers: EligibleTeacher[] }>(
      `/api/teaching/eligible-teachers?${params.toString()}`,
    )
      .then((result) => {
        if (cancelled) {
          return;
        }
        setEligibleTeachers(result.teachers);
        setTeacherId((current) =>
          result.teachers.some((entry) => entry.id === current)
            ? current
            : (result.teachers[0]?.id ?? ''),
        );
      })
      .catch((loadError) => {
        if (!cancelled) {
          setEligibleTeachers([]);
          setTeacherId('');
          setEligibleError(
            loadError instanceof Error ? loadError.message : t('sessionForm.eligibleError'),
          );
        }
      })
      .finally(() => {
        if (!cancelled) {
          setEligibleLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [courseId, groupId, sessionType, t]);

  const slotStart = isChef ? startTime : (slotFromKey(slot)?.start ?? '');
  const slotEnd = isChef ? endTime : (slotFromKey(slot)?.end ?? '');
  const orderedTeachers = useMemo(() => {
    const preferred = (teacher: EligibleTeacher) =>
      teacher.preferredSlots.some((entry) => matchesSlot(entry, date, slotStart)) ? 0 : 1;
    return [...eligibleTeachers].sort((a, b) => {
      const preferredDelta = preferred(a) - preferred(b);
      if (preferredDelta !== 0) {
        return preferredDelta;
      }
      const rankA = a.preferenceRank ?? Number.MAX_SAFE_INTEGER;
      const rankB = b.preferenceRank ?? Number.MAX_SAFE_INTEGER;
      if (rankA !== rankB) {
        return rankA - rankB;
      }
      return `${a.lastName} ${a.firstName}`.localeCompare(`${b.lastName} ${b.firstName}`, 'fr');
    });
  }, [eligibleTeachers, date, slotStart]);

  // RG-07 / RG-21: live headcount and rooms that fit it for the selected slot.
  useEffect(() => {
    if (!courseId || !groupId || !date || !slotStart || !slotEnd || gridBlocked) {
      setAvailable(null);
      setAvailableLoading(false);
      return;
    }
    let cancelled = false;
    setAvailableLoading(true);
    const params = new URLSearchParams({
      courseId,
      groupId,
      startsAt: toIsoFromLocal(date, slotStart),
      endsAt: toIsoFromLocal(date, slotEnd),
      sessionType,
    });
    if (teacherId) {
      params.set('teacherId', teacherId);
    }
    void apiRequest<AvailableRooms>(`/api/rooms/available?${params.toString()}`)
      .then((result) => {
        if (!cancelled) {
          setAvailable(result);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setAvailable(null);
        }
      })
      .finally(() => {
        if (!cancelled) {
          setAvailableLoading(false);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [courseId, groupId, date, slotStart, slotEnd, sessionType, teacherId, gridBlocked]);

  useEffect(() => {
    if (!departmentId) {
      return;
    }
    let cancelled = false;
    const params = new URLSearchParams({ date });
    params.set('departmentId', departmentId);
    void apiRequest<{
      slots: TimeSlot[];
      blocked: 'NON_TEACHING_DAY' | 'ACADEMIC_CALENDAR_BLOCKED' | null;
      blockedName: string | null;
    }>(`/api/timetable/grid?${params.toString()}`)
      .then((grid) => {
        if (cancelled) {
          return;
        }
        setSlots(grid.slots);
        setGridBlocked(
          grid.blocked === 'NON_TEACHING_DAY'
            ? t('sessionForm.nonTeachingDay')
            : grid.blocked === 'ACADEMIC_CALENDAR_BLOCKED'
              ? t('sessionForm.calendarBlocked', { name: grid.blockedName ?? '' })
              : null,
        );
        setSlot((current) =>
          grid.slots.some((entry) => slotKey(entry) === current)
            ? current
            : grid.slots[0]
              ? slotKey(grid.slots[0])
              : '',
        );
      })
      .catch(() => {
        if (!cancelled) {
          setSlots(NORMAL_SLOTS);
          setGridBlocked(null);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [departmentId, date, t]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);

    if (!departmentId || !courseId || !groupId || !teacherId || !roomId) {
      setError(t('sessionForm.required'));
      return;
    }
    const selectedSlot = isChef ? { start: startTime, end: endTime } : slotFromKey(slot);
    if (!selectedSlot || !selectedSlot.start || !selectedSlot.end) {
      setError(t('sessionForm.slotRequired'));
      return;
    }
    if (selectedSlot.end <= selectedSlot.start) {
      setError(t('sessionForm.invalidTimeRange'));
      return;
    }
    if (!isTeachingDate(date)) {
      setError(t('sessionForm.nonTeachingDay'));
      return;
    }
    if (gridBlocked) {
      setError(gridBlocked);
      return;
    }

    const payload = {
      courseId,
      groupId,
      teacherId,
      roomId,
      startsAt: toIsoFromLocal(date, selectedSlot.start),
      endsAt: toIsoFromLocal(date, selectedSlot.end),
      sessionType,
      semester,
    };

    setIsSubmitting(true);
    setProposals([]);
    setProposalStatus(null);
    try {
      const result = await apiRequest<{ session: TimetableSession; warnings?: string[] }>(
        '/api/sessions',
        {
          method: 'POST',
          data: payload,
        },
      );
      onCreated(result.session, result.warnings);
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : t('sessionForm.submitError'));
      if (
        submitError instanceof ApiError &&
        (submitError.code === 'TIMETABLE_CONFLICT' || submitError.status === 409)
      ) {
        setProposalsLoading(true);
        try {
          const result = await apiRequest<{ proposals: SessionProposal[] }>(
            '/api/sessions/proposals',
            { method: 'POST', data: payload },
          );
          setProposals(result.proposals);
        } catch {
          setProposals([]);
        } finally {
          setProposalsLoading(false);
        }
      }
    } finally {
      setIsSubmitting(false);
    }
  }

  function applyProposal(proposal: SessionProposal) {
    setDate(dateInputValue(new Date(proposal.startsAt)));
    setRoomId(proposal.roomId);
    const start = timePart(proposal.startsAt);
    const end = timePart(proposal.endsAt);
    if (isChef) {
      setStartTime(start);
      setEndTime(end);
    } else {
      setSlot(`${start}-${end}`);
    }
    setError(null);
    setProposals([]);
    setProposalStatus(t('sessionForm.proposalApplied'));
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4 rounded-lg border bg-card p-4">
      <div className="flex items-center justify-between gap-3">
        <h3 className="font-semibold">{t('sessionForm.new')}</h3>
        <Button type="button" variant="ghost" size="sm" onClick={onCancel}>
          {t('sessionForm.cancel')}
        </Button>
      </div>

      <ErrorAlert message={error} />

      {proposalStatus ? (
        <p role="status" className="text-sm text-emerald-700 dark:text-emerald-300">
          {proposalStatus}
        </p>
      ) : null}

      {proposalsLoading ? (
        <p className="flex items-center gap-2 text-sm text-muted-foreground">
          <Loader2 className="h-4 w-4 animate-spin" /> {t('sessionForm.proposals')}
        </p>
      ) : proposals.length > 0 ? (
        <div className="space-y-2 rounded-md border border-amber-500/30 bg-amber-500/10 p-3">
          <p className="text-sm font-medium">{t('sessionForm.proposals')}</p>
          <ul className="space-y-1.5">
            {proposals.map((proposal) => (
              <li
                key={`${proposal.startsAt}-${proposal.roomId}`}
                className="flex flex-wrap items-center justify-between gap-2 text-sm"
              >
                <span>
                  {new Date(proposal.startsAt).toLocaleString('fr-FR', {
                    weekday: 'short',
                    day: '2-digit',
                    month: '2-digit',
                    hour: '2-digit',
                    minute: '2-digit',
                  })}{' '}
                  · {proposal.roomName}
                </span>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => applyProposal(proposal)}
                >
                  {t('sessionForm.applyProposal')}
                </Button>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {gridBlocked ? (
        <p className="rounded-md border border-amber-500/30 bg-amber-500/10 p-3 text-sm text-amber-700 dark:text-amber-300">
          {gridBlocked}
        </p>
      ) : null}

      {isDoyen ? (
        <div className="space-y-1">
          <Label htmlFor="session-department">{t('sessionForm.department')}</Label>
          <Select
            id="session-department"
            value={departmentId}
            onChange={(event) => {
              setDepartmentId(event.target.value);
              setCourseId('');
              setGroupId('');
              setTeacherId('');
              setRoomId('');
            }}
            required
          >
            <option value="">{t('sessionForm.chooseDepartment')}</option>
            {departments.map((entry) => (
              <option key={entry.id} value={entry.id}>
                {entry.name}
              </option>
            ))}
          </Select>
        </div>
      ) : null}

      <div className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-1">
          <Label htmlFor="session-course">{t('sessionForm.course')}</Label>
          <Select
            id="session-course"
            value={courseId}
            onChange={(event) => setCourseId(event.target.value)}
            disabled={!departmentId}
            required
          >
            <option value="">{t('sessionForm.chooseCourse')}</option>
            {availableCourses.map((entry) => (
              <option key={entry.id} value={entry.id}>
                {entry.code} — {entry.name}
              </option>
            ))}
          </Select>
        </div>

        <div className="space-y-1">
          <Label htmlFor="session-group">{t('sessionForm.group')}</Label>
          <Select
            id="session-group"
            value={groupId}
            onChange={(event) => setGroupId(event.target.value)}
            disabled={!departmentId}
            required
          >
            <option value="">{t('sessionForm.chooseGroup')}</option>
            {selectedDepartment?.groups.map((entry) => (
              <option key={entry.id} value={entry.id}>
                {entry.name}
              </option>
            ))}
          </Select>
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-1">
          <Label htmlFor="session-teacher">{t('sessionForm.teacher')}</Label>
          <Select
            id="session-teacher"
            value={teacherId}
            onChange={(event) => setTeacherId(event.target.value)}
            disabled={!departmentId || !courseId || !groupId || eligibleLoading}
            required
          >
            <option value="">{t('sessionForm.chooseTeacher')}</option>
            {orderedTeachers.map((entry) => {
              const preferred = entry.preferredSlots.some((candidate) =>
                matchesSlot(candidate, date, slotStart),
              );
              return (
                <option key={entry.id} value={entry.id}>
                  {entry.firstName} {entry.lastName}
                  {entry.preferenceRank !== null
                    ? ` — ${t('sessionForm.eligibleRank', { rank: entry.preferenceRank })}`
                    : ''}
                  {preferred ? ` · ${t('sessionForm.eligiblePreferred')}` : ''}
                </option>
              );
            })}
          </Select>
          {eligibleLoading ? (
            <p className="text-xs text-muted-foreground">{t('sessionForm.eligibleLoading')}</p>
          ) : null}
          {!eligibleLoading &&
          courseId &&
          groupId &&
          eligibleTeachers.length === 0 &&
          !eligibleError ? (
            <p className="rounded-md border border-amber-500/30 bg-amber-500/10 p-2 text-xs text-amber-700 dark:text-amber-300">
              {t('sessionForm.eligibleEmpty')}
            </p>
          ) : null}
          {eligibleError ? <p className="text-xs text-destructive">{eligibleError}</p> : null}
        </div>

        <div className="space-y-1">
          <Label htmlFor="session-room">{t('sessionForm.room')}</Label>
          <Select
            id="session-room"
            value={roomId}
            onChange={(event) => setRoomId(event.target.value)}
            disabled={!departmentId}
            required
          >
            <option value="">{t('sessionForm.chooseRoom')}</option>
            {availableRooms.map((entry) => (
              <option key={entry.id} value={entry.id}>
                {entry.name}
                {entry.building ? ` — ${entry.building}` : ''}
              </option>
            ))}
          </Select>
        </div>
      </div>

      {availableLoading ? (
        <p className="flex items-center gap-2 text-xs text-muted-foreground">
          <Loader2 className="h-3.5 w-3.5 animate-spin" /> {t('sessionForm.availableRooms')}
        </p>
      ) : available ? (
        <div className="space-y-2 rounded-md border bg-muted/30 p-3">
          <p className="text-sm font-medium">
            {t('sessionForm.headcount', { count: available.headcount })}
            {available.debtCount > 0 ? (
              <span className="ms-2 text-xs font-normal text-amber-700 dark:text-amber-300">
                {t('sessionForm.debtCount', { count: available.debtCount })}
              </span>
            ) : null}
          </p>
          <p className="text-xs text-muted-foreground">{t('sessionForm.capacityHint')}</p>
          {available.groupBusy ? (
            <p className="text-xs text-amber-700 dark:text-amber-300">
              {t('sessionForm.groupBusy')}
            </p>
          ) : null}
          {available.teacherBusy ? (
            <p className="text-xs text-amber-700 dark:text-amber-300">
              {t('sessionForm.teacherBusy')}
            </p>
          ) : null}
          <div className="space-y-1.5">
            <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">
              {t('sessionForm.availableRooms')}
            </p>
            {available.rooms.length === 0 ? (
              <p className="text-xs text-destructive">{t('sessionForm.noAvailableRoom')}</p>
            ) : (
              <div className="flex flex-wrap gap-2">
                {available.rooms.map((room) => (
                  <Button
                    key={room.id}
                    type="button"
                    variant={room.id === roomId ? 'default' : 'outline'}
                    size="sm"
                    onClick={() => setRoomId(room.id)}
                    title={t('sessionForm.pickRoom')}
                  >
                    {room.name}
                    {room.capacity !== null ? ` · ${room.capacity} pl.` : ''}
                  </Button>
                ))}
              </div>
            )}
          </div>
        </div>
      ) : null}

      <div className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-1">
          <Label htmlFor="session-type">{t('sessionForm.type')}</Label>
          <Select
            id="session-type"
            value={sessionType}
            onChange={(event) =>
              setSessionType(event.target.value as (typeof SESSION_TYPES)[number])
            }
          >
            {SESSION_TYPES.map((entry) => (
              <option key={entry} value={entry}>
                {t(`sessionType.${entry}` as TranslationKey)}
              </option>
            ))}
          </Select>
        </div>
        <div className="space-y-1">
          <Label htmlFor="session-semester">{t('sessionForm.semester')}</Label>
          <Select
            id="session-semester"
            value={semester}
            onChange={(event) => setSemester(event.target.value as (typeof SEMESTERS)[number])}
          >
            {SEMESTERS.map((entry) => (
              <option key={entry} value={entry}>
                {t(`semester.${entry}` as TranslationKey)}
              </option>
            ))}
          </Select>
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-1">
          <Label htmlFor="session-date">{t('sessionForm.date')}</Label>
          <Input
            id="session-date"
            type="date"
            value={date}
            onChange={(event) => setDate(event.target.value)}
            required
            aria-invalid={Boolean(gridBlocked)}
          />
        </div>
        <div className="space-y-1">
          <Label htmlFor={isChef ? 'session-start' : 'session-slot'}>
            {isChef ? t('sessionForm.times') : t('sessionForm.slot')}
          </Label>
          {isChef ? (
            <div className="flex items-center gap-2">
              <Input
                id="session-start"
                type="time"
                value={startTime}
                onChange={(event) => setStartTime(event.target.value)}
                aria-label={t('sessionForm.startTime')}
                required
              />
              <span aria-hidden="true">—</span>
              <Input
                id="session-end"
                type="time"
                value={endTime}
                onChange={(event) => setEndTime(event.target.value)}
                aria-label={t('sessionForm.endTime')}
                required
              />
            </div>
          ) : (
            <Select
              id="session-slot"
              value={slot}
              onChange={(event) => setSlot(event.target.value)}
              disabled={slots.length === 0}
              required
            >
              {slots.map((entry) => {
                const key = slotKey(entry);
                return (
                  <option key={key} value={key}>
                    {entry.start} — {entry.end}
                  </option>
                );
              })}
            </Select>
          )}
        </div>
      </div>

      {isChef ? (
        <p className="text-xs text-muted-foreground">{t('sessionForm.chefTimeHint')}</p>
      ) : null}

      <Button type="submit" disabled={isSubmitting || Boolean(gridBlocked)}>
        {isSubmitting ? <Loader2 className="animate-spin" /> : null}
        {t('sessionForm.create')}
      </Button>
      {error ? <p className="text-sm text-destructive">{error}</p> : null}
      <p className="text-xs text-muted-foreground">{t('sessionForm.draftHint')}</p>
    </form>
  );
}
