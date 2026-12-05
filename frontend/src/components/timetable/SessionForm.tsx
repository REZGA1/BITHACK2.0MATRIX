import { Loader2 } from 'lucide-react';
import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { Button } from '@/components/ui/button';
import { ErrorAlert } from '@/components/ui/error-alert';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select } from '@/components/ui/select';
import { useI18n } from '@/i18n/I18nProvider';
import type { TranslationKey } from '@/i18n/translations';
import { apiRequest } from '@/lib/api';
import { dateInputValue, isTeachingDate, toIsoFromLocal } from '@/lib/format';
import { NORMAL_SLOTS, slotFromKey, slotKey, type TimeSlot } from '@/lib/time-grid';
import type { AppUser, Course, Department, Room, TimetableSession } from '@/lib/types';

type SessionFormProps = {
  actor: AppUser;
  departments: Department[];
  courses: Course[];
  rooms: Room[];
  users: AppUser[];
  defaultDate: Date;
  onCreated: (session: TimetableSession, warnings?: string[]) => void;
  onCancel: () => void;
};

const SESSION_TYPES = ['LECTURE', 'TUTORIAL', 'PRACTICAL'] as const;
const SEMESTERS = ['S1', 'S2'] as const;

export default function SessionForm({
  actor,
  departments,
  courses,
  rooms,
  users,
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

  const selectedDepartment = departments.find((entry) => entry.id === departmentId);
  const availableCourses = useMemo(
    () => courses.filter((entry) => entry.departmentId === departmentId),
    [courses, departmentId],
  );
  const availableTeachers = useMemo(
    () =>
      users.filter(
        (entry) =>
          entry.role === 'TEACHER' &&
          entry.status === 'ACTIVE' &&
          (!departmentId || entry.departmentId === departmentId),
      ),
    [users, departmentId],
  );
  const availableRooms = useMemo(
    () =>
      rooms.filter(
        (entry) => !departmentId || !entry.departmentId || entry.departmentId === departmentId,
      ),
    [rooms, departmentId],
  );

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

    setIsSubmitting(true);
    try {
      const result = await apiRequest<{ session: TimetableSession; warnings?: string[] }>(
        '/api/sessions',
        {
          method: 'POST',
          data: {
            courseId,
            groupId,
            teacherId,
            roomId,
            startsAt: toIsoFromLocal(date, selectedSlot.start),
            endsAt: toIsoFromLocal(date, selectedSlot.end),
            sessionType,
            semester,
          },
        },
      );
      onCreated(result.session, result.warnings);
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : t('sessionForm.submitError'));
    } finally {
      setIsSubmitting(false);
    }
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
            disabled={!departmentId}
            required
          >
            <option value="">{t('sessionForm.chooseTeacher')}</option>
            {availableTeachers.map((entry) => (
              <option key={entry.id} value={entry.id}>
                {entry.firstName} {entry.lastName}
              </option>
            ))}
          </Select>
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
