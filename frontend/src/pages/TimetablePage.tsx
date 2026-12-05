import { ChevronLeft, ChevronRight, Download, Loader2, Plus, Trash2 } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { ErrorAlert } from '@/components/ui/error-alert';
import { Select } from '@/components/ui/select';
import { RoleBadge } from '@/components/UserBadges';
import RamadanGridEditor from '@/components/timetable/RamadanGridEditor';
import SessionForm from '@/components/timetable/SessionForm';
import { useI18n } from '@/i18n/I18nProvider';
import type { TranslationKey } from '@/i18n/translations';
import { apiDownload, apiRequest } from '@/lib/api';
import { useAppContext } from '@/lib/app-context';
import {
  addDays,
  dateInputValue,
  formatDate,
  formatShortDate,
  formatTime,
  nextTeachingDay,
  startOfWeek,
  weekDays,
} from '@/lib/format';
import {
  isAdminRole,
  type AppUser,
  type CalendarEntry,
  type Course,
  type Department,
  type Room,
  type TimetableFilters,
  type TimetableSession,
} from '@/lib/types';

type ViewMode = 'day' | 'week' | 'semester';

function semesterRange(now: Date = new Date()): { from: Date; to: Date } {
  const year = now.getFullYear();
  // The academic year starts in September; January-July still belongs to the
  // semester opened the previous September.
  const from = now.getMonth() >= 8 ? new Date(year, 8, 1) : new Date(year - 1, 8, 1);
  return { from, to: addDays(from, 200) };
}

function sessionDate(session: TimetableSession): string {
  return dateInputValue(new Date(session.startsAt));
}

function nearestTeachingDay(value: Date): Date {
  const date = new Date(value);
  while (date.getDay() === 5) {
    date.setDate(date.getDate() + 1);
  }
  return date;
}

export default function TimetablePage() {
  const { me } = useAppContext();
  const { t } = useI18n();
  const admin = isAdminRole(me.role);
  const staff = me.role === 'STAFF';
  const [weekStart, setWeekStart] = useState(() => startOfWeek());
  const [dayDate, setDayDate] = useState(() => nearestTeachingDay(new Date()));
  const [view, setView] = useState<ViewMode>('week');
  const [sessions, setSessions] = useState<TimetableSession[]>([]);
  const [calendar, setCalendar] = useState<CalendarEntry[]>([]);
  const [courses, setCourses] = useState<Course[]>([]);
  const [rooms, setRooms] = useState<Room[]>([]);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [users, setUsers] = useState<AppUser[]>([]);
  const [staffFilters, setStaffFilters] = useState<TimetableFilters | null>(null);
  const [groupId, setGroupId] = useState('');
  const [teacherId, setTeacherId] = useState('');
  const [specialization, setSpecialization] = useState('');
  const [roomId, setRoomId] = useState('');
  const [loading, setLoading] = useState(true);
  const [adminLoading, setAdminLoading] = useState(admin);
  const [error, setError] = useState<string | null>(null);
  const [warnings, setWarnings] = useState<string[]>([]);
  const [showForm, setShowForm] = useState(false);
  const [refreshKey, setRefreshKey] = useState(0);
  const [conflicts, setConflicts] = useState<{
    sessions: number;
    conflicts: { code: string; message: string; sessionIds: string[] }[];
    blockingCount: number;
  } | null>(null);
  const [conflictLoading, setConflictLoading] = useState(false);

  useEffect(() => {
    let cancelled = false;

    async function loadSessions() {
      setLoading(true);
      setError(null);
      try {
        const range =
          view === 'day'
            ? { from: dayDate, to: addDays(dayDate, 1) }
            : view === 'week'
              ? { from: weekStart, to: addDays(weekStart, 7) }
              : semesterRange();
        const params = new URLSearchParams({
          from: range.from.toISOString(),
          to: range.to.toISOString(),
        });
        if ((admin || staff) && groupId) {
          params.set('groupId', groupId);
        }
        if ((admin || staff) && teacherId) {
          params.set('teacherId', teacherId);
        }
        if ((admin || staff) && specialization) {
          params.set('specialization', specialization);
        }
        if ((admin || staff) && roomId) {
          params.set('roomId', roomId);
        }

        const result = await apiRequest<{
          sessions: TimetableSession[];
          calendar?: CalendarEntry[];
        }>(`/api/timetable?${params.toString()}`);
        if (!cancelled) {
          setSessions(result.sessions);
          setCalendar(result.calendar ?? []);
        }
      } catch (loadError) {
        if (!cancelled) {
          setError(loadError instanceof Error ? loadError.message : t('timetable.loadError'));
          setSessions([]);
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    void loadSessions();
    return () => {
      cancelled = true;
    };
  }, [
    weekStart,
    dayDate,
    view,
    groupId,
    teacherId,
    specialization,
    roomId,
    admin,
    staff,
    refreshKey,
    t,
  ]);

  useEffect(() => {
    if (!staff) {
      return;
    }

    let cancelled = false;
    async function loadStaffFilters() {
      try {
        const result = await apiRequest<TimetableFilters>('/api/timetable/filters');
        if (!cancelled) {
          setStaffFilters(result);
          setRooms(result.rooms);
        }
      } catch (loadError) {
        if (!cancelled) {
          setError(loadError instanceof Error ? loadError.message : t('timetable.loadError'));
        }
      }
    }

    void loadStaffFilters();
    return () => {
      cancelled = true;
    };
  }, [staff, refreshKey, t]);

  useEffect(() => {
    if (!admin) {
      setAdminLoading(false);
      return;
    }

    let cancelled = false;

    async function loadAdminData() {
      setAdminLoading(true);
      try {
        const [coursesResult, roomsResult, departmentsResult, usersResult] = await Promise.all([
          apiRequest<{ courses: Course[] }>('/api/courses'),
          apiRequest<{ rooms: Room[] }>('/api/rooms'),
          apiRequest<{ departments: Department[] }>('/api/departments'),
          apiRequest<{ users: AppUser[] }>('/api/users'),
        ]);
        if (!cancelled) {
          setCourses(coursesResult.courses);
          setRooms(roomsResult.rooms);
          setDepartments(departmentsResult.departments);
          setUsers(usersResult.users);
        }
      } catch (loadError) {
        if (!cancelled) {
          setError(
            loadError instanceof Error ? loadError.message : t('timetable.planningLoadError'),
          );
        }
      } finally {
        if (!cancelled) {
          setAdminLoading(false);
        }
      }
    }

    void loadAdminData();
    return () => {
      cancelled = true;
    };
  }, [admin, refreshKey, t]);

  const days = useMemo(() => weekDays(weekStart), [weekStart]);
  const groups = useMemo(
    () => (admin ? departments.flatMap((entry) => entry.groups) : (staffFilters?.groups ?? [])),
    [admin, departments, staffFilters],
  );
  const teachers = useMemo(
    () =>
      admin
        ? users
            .filter((entry) => entry.role === 'TEACHER' && entry.status === 'ACTIVE')
            .map((entry) => ({
              id: entry.id,
              name: `${entry.firstName} ${entry.lastName}`.trim() || entry.name,
            }))
        : (staffFilters?.teachers ?? []),
    [admin, users, staffFilters],
  );
  const specializations = useMemo(
    () =>
      [
        ...new Set(
          groups
            .map((entry) => entry.specialization)
            .filter((value): value is string => Boolean(value)),
        ),
      ].sort((a, b) => a.localeCompare(b, 'fr')),
    [groups],
  );

  function refresh() {
    setRefreshKey((value) => value + 1);
  }

  function handleCreated(_session: TimetableSession, createdWarnings?: string[]) {
    setShowForm(false);
    setWarnings(createdWarnings ?? []);
    refresh();
  }

  async function handleIcalExport() {
    setError(null);
    try {
      const blob = await apiDownload('/api/timetable/ical');
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = 'emploi-du-temps.ics';
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      URL.revokeObjectURL(url);
    } catch (exportError) {
      setError(exportError instanceof Error ? exportError.message : t('common.error'));
    }
  }

  async function handleCheckConflicts() {
    setConflictLoading(true);
    setError(null);
    try {
      setConflicts(
        await apiRequest<{
          sessions: number;
          conflicts: { code: string; message: string; sessionIds: string[] }[];
          blockingCount: number;
        }>('/api/timetable/conflicts'),
      );
    } catch (checkError) {
      setConflicts(null);
      setError(
        checkError instanceof Error ? checkError.message : t('timetable.conflictCheckError'),
      );
    } finally {
      setConflictLoading(false);
    }
  }

  async function handleSpecialtyPdf() {
    if (!specialization) {
      setError(t('timetable.specialtyRequired'));
      return;
    }
    setError(null);
    try {
      const params = new URLSearchParams({ specialization });
      const blob = await apiDownload(`/api/editions/timetable.pdf?${params.toString()}`);
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = `emploi-du-temps-${specialization.replace(/[^a-zA-Z0-9]+/g, '-')}.pdf`;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      URL.revokeObjectURL(url);
    } catch (exportError) {
      setError(exportError instanceof Error ? exportError.message : t('common.error'));
    }
  }

  async function handlePublish(session: TimetableSession) {
    setError(null);
    try {
      await apiRequest(`/api/sessions/${session.id}/publish`, { method: 'POST' });
      refresh();
    } catch (publishError) {
      setError(publishError instanceof Error ? publishError.message : t('timetable.publishError'));
    }
  }

  async function handleDelete(session: TimetableSession) {
    if (
      !window.confirm(
        t('timetable.deleteConfirm', { course: session.courseName, group: session.groupName }),
      )
    ) {
      return;
    }
    setError(null);
    try {
      await apiRequest<void>(`/api/sessions/${session.id}`, { method: 'DELETE' });
      refresh();
    } catch (deleteError) {
      setError(deleteError instanceof Error ? deleteError.message : t('timetable.deleteError'));
    }
  }

  const title =
    me.role === 'STUDENT'
      ? t('timetable.titleStudent')
      : me.role === 'TEACHER'
        ? t('timetable.titleTeacher')
        : staff
          ? t('timetable.titleStaff')
          : t('timetable.titleAdmin');
  const subtitle =
    me.role === 'STUDENT'
      ? t('timetable.subtitleStudent')
      : me.role === 'TEACHER'
        ? t('timetable.subtitleTeacher')
        : staff
          ? t('timetable.subtitleStaff')
          : t('timetable.subtitleAdmin');

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-[1.4rem] font-semibold leading-tight tracking-tight">{title}</h1>
          <p className="text-sm text-muted-foreground">
            {me.role === 'STUDENT' ? (me.groupName ?? t('timetable.unassignedGroup')) : subtitle}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-md border p-0.5">
            <button
              type="button"
              onClick={() => setView('day')}
              aria-pressed={view === 'day'}
              className={`rounded px-3 py-1 text-sm font-medium ${
                view === 'day' ? 'bg-primary text-primary-foreground' : 'text-muted-foreground'
              }`}
            >
              {t('timetable.day')}
            </button>
            <button
              type="button"
              onClick={() => setView('week')}
              aria-pressed={view === 'week'}
              className={`rounded px-3 py-1 text-sm font-medium ${
                view === 'week' ? 'bg-primary text-primary-foreground' : 'text-muted-foreground'
              }`}
            >
              {t('timetable.week')}
            </button>
            <button
              type="button"
              onClick={() => setView('semester')}
              aria-pressed={view === 'semester'}
              className={`rounded px-3 py-1 text-sm font-medium ${
                view === 'semester' ? 'bg-primary text-primary-foreground' : 'text-muted-foreground'
              }`}
            >
              {t('timetable.semester')}
            </button>
          </div>
          {view === 'day' ? (
            <>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setDayDate((value) => nextTeachingDay(value, -1))}
                aria-label={t('timetable.previousDay')}
              >
                <ChevronLeft className="rtl-flip" />
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setDayDate(nearestTeachingDay(new Date()))}
              >
                {formatDate(dayDate)}
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setDayDate((value) => nextTeachingDay(value, 1))}
                aria-label={t('timetable.nextDay')}
              >
                <ChevronRight className="rtl-flip" />
              </Button>
            </>
          ) : null}
          {view === 'week' ? (
            <>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setWeekStart(addDays(weekStart, -7))}
              >
                <ChevronLeft className="rtl-flip" /> {t('timetable.previousWeek')}
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setWeekStart(startOfWeek())}
              >
                {t('timetable.thisWeek')}
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setWeekStart(addDays(weekStart, 7))}
              >
                {t('timetable.nextWeek')} <ChevronRight className="rtl-flip" />
              </Button>
            </>
          ) : null}
          {me.role === 'STUDENT' ? (
            <Button type="button" variant="outline" size="sm" onClick={handleIcalExport}>
              <Download /> {t('timetable.exportIcal')}
            </Button>
          ) : null}
          {staff ? (
            <Button type="button" variant="outline" size="sm" onClick={handleSpecialtyPdf}>
              <Download /> {t('timetable.exportPdf')}
            </Button>
          ) : null}
          {admin ? (
            <Button type="button" size="sm" onClick={() => setShowForm((value) => !value)}>
              <Plus /> {t('timetable.newSession')}
            </Button>
          ) : null}
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
        <span className="font-medium text-foreground">
          {view === 'day'
            ? formatDate(dayDate)
            : view === 'week'
              ? `${formatShortDate(weekStart)} — ${formatShortDate(addDays(weekStart, 5))}`
              : t('timetable.semesterView')}
        </span>
        <span>·</span>
        <span>
          {me.role === 'STUDENT'
            ? [
                me.specialization,
                me.level,
                me.section ? t('timetable.section', { section: me.section }) : null,
              ]
                .filter(Boolean)
                .join(' · ') ||
              (me.departmentName ?? t('timetable.unassignedDepartment'))
            : (me.departmentName ?? t('timetable.unassignedDepartment'))}
        </span>
        {admin || staff ? <RoleBadge role={me.role} className="ms-1" /> : null}
      </div>

      <ErrorAlert message={error} />

      {warnings.length > 0 ? (
        <div
          role="status"
          className="rounded-md border border-amber-500/30 bg-amber-500/10 p-3 text-sm text-amber-700 dark:text-amber-300"
        >
          <ul className="list-inside list-disc space-y-1">
            {warnings.map((warning) => (
              <li key={warning}>{warning}</li>
            ))}
          </ul>
        </div>
      ) : null}

      {admin ? (
        <div className="space-y-2 rounded-lg border bg-card p-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-sm font-medium">{t('timetable.conflictReport')}</p>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handleCheckConflicts}
              disabled={conflictLoading}
            >
              {conflictLoading ? <Loader2 className="animate-spin" /> : null}
              {t('timetable.checkConflicts')}
            </Button>
          </div>
          {conflicts ? (
            conflicts.blockingCount === 0 ? (
              <p className="text-sm text-emerald-700 dark:text-emerald-300">
                {t('timetable.conflictNone')} ·{' '}
                {t('timetable.sessionCount', { count: conflicts.sessions })}
              </p>
            ) : (
              <div className="space-y-2">
                <p className="text-sm font-medium text-destructive">
                  {t('timetable.conflictCount', { count: conflicts.blockingCount })} ·{' '}
                  {t('timetable.sessionCount', { count: conflicts.sessions })}
                </p>
                <ul className="list-inside list-disc space-y-1 text-sm text-muted-foreground">
                  {conflicts.conflicts.map((conflict) => (
                    <li key={`${conflict.code}-${conflict.sessionIds.join('-')}`}>
                      {conflict.message}
                    </li>
                  ))}
                </ul>
              </div>
            )
          ) : null}
        </div>
      ) : null}

      {calendar.length > 0 ? (
        <div className="flex flex-wrap gap-2 rounded-lg border bg-card p-3 text-xs">
          {calendar.map((entry) => (
            <span key={entry.id} className="rounded-full border bg-muted/40 px-2.5 py-0.5">
              {t(`timetable.calendar.${entry.type.toLowerCase()}` as TranslationKey)} · {entry.name}
            </span>
          ))}
        </div>
      ) : null}

      {admin || staff ? (
        <div className="flex flex-wrap items-end gap-3 rounded-lg border bg-card p-3">
          <div className="min-w-48 space-y-1">
            <label
              className="text-xs font-medium text-muted-foreground"
              htmlFor="filter-specialization"
            >
              {t('timetable.filterSpecialization')}
            </label>
            <Select
              id="filter-specialization"
              value={specialization}
              onChange={(event) => setSpecialization(event.target.value)}
            >
              <option value="">{t('timetable.allSpecializations')}</option>
              {specializations.map((entry) => (
                <option key={entry} value={entry}>
                  {entry}
                </option>
              ))}
            </Select>
          </div>
          <div className="min-w-48 space-y-1">
            <label className="text-xs font-medium text-muted-foreground" htmlFor="filter-group">
              {t('timetable.filterGroup')}
            </label>
            <Select
              id="filter-group"
              value={groupId}
              onChange={(event) => setGroupId(event.target.value)}
            >
              <option value="">{t('timetable.allGroups')}</option>
              {groups.map((entry) => (
                <option key={entry.id} value={entry.id}>
                  {entry.name}
                </option>
              ))}
            </Select>
          </div>
          <div className="min-w-48 space-y-1">
            <label className="text-xs font-medium text-muted-foreground" htmlFor="filter-teacher">
              {t('timetable.filterTeacher')}
            </label>
            <Select
              id="filter-teacher"
              value={teacherId}
              onChange={(event) => setTeacherId(event.target.value)}
            >
              <option value="">{t('timetable.allTeachers')}</option>
              {teachers.map((entry) => (
                <option key={entry.id} value={entry.id}>
                  {entry.name}
                </option>
              ))}
            </Select>
          </div>
          {staff ? (
            <div className="min-w-48 space-y-1">
              <label className="text-xs font-medium text-muted-foreground" htmlFor="filter-room">
                {t('timetable.filterRoom')}
              </label>
              <Select
                id="filter-room"
                value={roomId}
                onChange={(event) => setRoomId(event.target.value)}
              >
                <option value="">{t('timetable.allRooms')}</option>
                {rooms.map((entry) => (
                  <option key={entry.id} value={entry.id}>
                    {entry.name}
                  </option>
                ))}
              </Select>
            </div>
          ) : null}
        </div>
      ) : null}

      {me.role === 'CHEF_DE_DEPARTEMENT' ? <RamadanGridEditor /> : null}

      {showForm && admin ? (
        <SessionForm
          actor={me}
          departments={departments}
          courses={courses}
          rooms={rooms}
          defaultDate={weekStart}
          onCreated={handleCreated}
          onCancel={() => setShowForm(false)}
        />
      ) : null}

      {loading || adminLoading ? (
        <div className="flex justify-center py-10">
          <Loader2
            className="animate-spin text-muted-foreground"
            aria-label={t('common.loading')}
          />
        </div>
      ) : view !== 'week' ? (
        <div className="overflow-x-auto rounded-lg border bg-card">
          <table className="min-w-full divide-y text-sm">
            <thead className="bg-muted/40 text-start text-xs uppercase tracking-wide text-muted-foreground">
              <tr>
                <th className="px-3 py-3">{t('timetable.date')}</th>
                <th className="px-3 py-3">{t('timetable.time')}</th>
                <th className="px-3 py-3">{t('timetable.module')}</th>
                <th className="px-3 py-3">{t('timetable.type')}</th>
                <th className="px-3 py-3">{t('common.status')}</th>
                <th className="px-3 py-3">{t('timetable.teacher')}</th>
                <th className="px-3 py-3">{t('timetable.room')}</th>
                {admin ? <th className="px-3 py-3">{t('timetable.group')}</th> : null}
                {admin ? <th className="px-3 py-3 text-end">{t('timetable.actions')}</th> : null}
              </tr>
            </thead>
            <tbody className="divide-y">
              {sessions.map((session) => (
                <tr key={session.id}>
                  <td className="px-3 py-2">{formatDate(session.startsAt)}</td>
                  <td className="px-3 py-2">
                    {formatTime(session.startsAt)} — {formatTime(session.endsAt)}
                  </td>
                  <td className="px-3 py-2">
                    {session.courseCode} — {session.courseName}
                  </td>
                  <td className="px-3 py-2">
                    {t(`sessionType.${session.sessionType}` as TranslationKey)}
                  </td>
                  <td className="px-3 py-2 text-xs">
                    {session.status === 'CANCELLED' ? (
                      <span className="inline-flex rounded-full bg-destructive/10 px-2 py-0.5 font-medium text-destructive">
                        {t('timetable.cancelled')}
                      </span>
                    ) : session.teacherAbsencePresumedAt ? (
                      <span className="text-destructive">{t('timetable.teacherAbsent')}</span>
                    ) : session.originalSessionId ? (
                      <span className="text-primary">{t('timetable.makeup')}</span>
                    ) : (
                      <span className="text-muted-foreground">{t('common.published')}</span>
                    )}
                    {session.isDebt ? (
                      <span className="ms-1 text-amber-700 dark:text-amber-300">
                        {t('timetable.debt', { group: session.groupName })}
                      </span>
                    ) : null}
                  </td>
                  <td className="px-3 py-2">
                    {session.teacherName}
                    {session.replacementTeacherName ? (
                      <span className="block text-xs text-muted-foreground">
                        {t('timetable.replacement', { name: session.replacementTeacherName })}
                      </span>
                    ) : null}
                  </td>
                  <td className="px-3 py-2">{session.roomName}</td>
                  {admin ? <td className="px-3 py-2">{session.groupName}</td> : null}
                  {admin ? (
                    <td className="px-3 py-2">
                      <div className="flex justify-end gap-1">
                        {session.isPublished ? (
                          <span className="rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 text-xs font-medium text-emerald-700 dark:text-emerald-300">
                            {t('common.published')}
                          </span>
                        ) : (
                          <>
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              onClick={() => handlePublish(session)}
                            >
                              {t('timetable.publish')}
                            </Button>
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              onClick={() => handleDelete(session)}
                            >
                              <Trash2 />
                            </Button>
                          </>
                        )}
                      </div>
                    </td>
                  ) : null}
                </tr>
              ))}
              {sessions.length === 0 ? (
                <tr>
                  <td
                    className="px-3 py-8 text-center text-muted-foreground"
                    colSpan={admin ? 9 : 7}
                  >
                    {t('timetable.noSemesterSession')}
                  </td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="grid gap-3 md:grid-cols-3 xl:grid-cols-6">
          {days.map((day) => {
            const daySessions = sessions
              .filter((entry) => sessionDate(entry) === dateInputValue(day))
              .sort((a, b) => a.startsAt.localeCompare(b.startsAt));

            return (
              <div key={dateInputValue(day)} className="rounded-lg border bg-card p-2">
                <div className="mb-2 border-b pb-1">
                  <p className="text-sm font-semibold capitalize">{formatShortDate(day)}</p>
                  <p className="text-xs text-muted-foreground">
                    {t('timetable.sessionsCount', { count: daySessions.length })}
                  </p>
                </div>
                <div className="space-y-2">
                  {daySessions.map((session) => (
                    <div
                      key={session.id}
                      className={`space-y-1 rounded-md border p-2 text-xs ${
                        session.status === 'CANCELLED'
                          ? 'border-dashed bg-muted/30 text-muted-foreground'
                          : 'bg-background'
                      }`}
                    >
                      <p className="font-semibold">
                        {formatTime(session.startsAt)} — {formatTime(session.endsAt)}
                      </p>
                      <p className="font-medium">
                        {session.courseCode} · {session.courseName}
                      </p>
                      <p className="text-muted-foreground">
                        {t(`sessionType.${session.sessionType}` as TranslationKey)}
                      </p>
                      <p className="text-muted-foreground">
                        {t('common.room')} {session.roomName}
                      </p>
                      <p className="text-muted-foreground">
                        {me.role === 'TEACHER'
                          ? session.groupName
                          : me.role === 'STUDENT'
                            ? session.teacherName
                            : `${session.groupName} · ${session.teacherName}`}
                      </p>
                      {session.replacementTeacherName ? (
                        <p className="text-muted-foreground">
                          {t('timetable.replacement', { name: session.replacementTeacherName })}
                        </p>
                      ) : null}
                      {session.originalSessionId ? (
                        <p className="font-medium text-primary">{t('timetable.makeup')}</p>
                      ) : null}
                      {session.weekParity !== 'ALL' ? (
                        <p className="text-muted-foreground">
                          {t('timetable.parity', { parity: session.weekParity })}
                        </p>
                      ) : null}
                      {session.subgroup ? (
                        <p className="text-muted-foreground">
                          {t('timetable.subgroup', { subgroup: session.subgroup })}
                        </p>
                      ) : null}
                      {session.isDebt ? (
                        <p className="text-muted-foreground">
                          {t('timetable.debt', { group: session.groupName })}
                          {session.requiresChoice && !session.selected ? (
                            <Link
                              to="/app/dettes"
                              className="ms-1 font-medium text-amber-700 dark:text-amber-300 underline"
                            >
                              {t('timetable.chooseDebtSession')}
                            </Link>
                          ) : null}
                        </p>
                      ) : null}
                      {session.status === 'CANCELLED' ? (
                        <p className="inline-flex rounded-full bg-destructive/10 px-2 py-0.5 font-medium text-destructive">
                          {t('timetable.cancelled')}
                        </p>
                      ) : null}
                      {session.teacherAbsencePresumedAt ? (
                        <p className="font-medium text-destructive">
                          {t('timetable.teacherAbsent')}
                        </p>
                      ) : null}
                      {admin ? (
                        <div className="flex flex-wrap gap-1">
                          {session.isPublished ? (
                            <span className="rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 text-xs font-medium text-emerald-700 dark:text-emerald-300">
                              {t('common.published')}
                            </span>
                          ) : (
                            <>
                              <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                className="h-7 px-2 text-xs"
                                onClick={() => handlePublish(session)}
                              >
                                {t('timetable.publish')}
                              </Button>
                              <Button
                                type="button"
                                variant="ghost"
                                size="sm"
                                className="h-7 px-2 text-xs"
                                onClick={() => handleDelete(session)}
                              >
                                <Trash2 /> {t('timetable.delete')}
                              </Button>
                            </>
                          )}
                        </div>
                      ) : null}
                    </div>
                  ))}
                  {daySessions.length === 0 ? (
                    <p className="text-xs text-muted-foreground">{t('timetable.noSession')}</p>
                  ) : null}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
