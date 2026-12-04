import { ChevronLeft, ChevronRight, Loader2, Plus, Trash2 } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Select } from '@/components/ui/select';
import { RoleBadge } from '@/components/UserBadges';
import SessionForm from '@/components/timetable/SessionForm';
import { apiRequest } from '@/lib/api';
import { useAppContext } from '@/lib/app-context';
import {
  addDays,
  dateInputValue,
  formatDate,
  formatShortDate,
  formatTime,
  startOfWeek,
  weekDays,
} from '@/lib/format';
import {
  isAdminRole,
  SESSION_TYPE_LABELS,
  type AppUser,
  type Course,
  type Department,
  type Room,
  type TimetableSession,
} from '@/lib/types';

type ViewMode = 'week' | 'semester';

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

export default function TimetablePage() {
  const { me } = useAppContext();
  const admin = isAdminRole(me.role);
  const [weekStart, setWeekStart] = useState(() => startOfWeek());
  const [view, setView] = useState<ViewMode>('week');
  const [sessions, setSessions] = useState<TimetableSession[]>([]);
  const [courses, setCourses] = useState<Course[]>([]);
  const [rooms, setRooms] = useState<Room[]>([]);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [users, setUsers] = useState<AppUser[]>([]);
  const [groupId, setGroupId] = useState('');
  const [teacherId, setTeacherId] = useState('');
  const [loading, setLoading] = useState(true);
  const [adminLoading, setAdminLoading] = useState(admin);
  const [error, setError] = useState<string | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [refreshKey, setRefreshKey] = useState(0);

  useEffect(() => {
    let cancelled = false;

    async function loadSessions() {
      setLoading(true);
      setError(null);
      try {
        const range =
          view === 'week' ? { from: weekStart, to: addDays(weekStart, 7) } : semesterRange();
        const params = new URLSearchParams({
          from: range.from.toISOString(),
          to: range.to.toISOString(),
        });
        if (admin && groupId) {
          params.set('groupId', groupId);
        }
        if (admin && teacherId) {
          params.set('teacherId', teacherId);
        }

        const result = await apiRequest<{ sessions: TimetableSession[] }>(
          `/api/timetable?${params.toString()}`,
        );
        if (!cancelled) {
          setSessions(result.sessions);
        }
      } catch (loadError) {
        if (!cancelled) {
          setError(
            loadError instanceof Error
              ? loadError.message
              : 'Impossible de charger l’emploi du temps.',
          );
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
  }, [weekStart, view, groupId, teacherId, admin, refreshKey]);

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
            loadError instanceof Error
              ? loadError.message
              : 'Impossible de charger les données de planification.',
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
  }, [admin, refreshKey]);

  const days = useMemo(() => weekDays(weekStart), [weekStart]);
  const groups = useMemo(() => departments.flatMap((entry) => entry.groups), [departments]);
  const teachers = useMemo(
    () => users.filter((entry) => entry.role === 'TEACHER' && entry.status === 'ACTIVE'),
    [users],
  );

  function refresh() {
    setRefreshKey((value) => value + 1);
  }

  function handleCreated() {
    setShowForm(false);
    refresh();
  }

  async function handlePublish(session: TimetableSession) {
    setError(null);
    try {
      await apiRequest(`/api/sessions/${session.id}/publish`, { method: 'POST' });
      refresh();
    } catch (publishError) {
      setError(
        publishError instanceof Error ? publishError.message : 'Impossible de publier la séance.',
      );
    }
  }

  async function handleDelete(session: TimetableSession) {
    if (!window.confirm(`Supprimer la séance ${session.courseName} (${session.groupName}) ?`)) {
      return;
    }
    setError(null);
    try {
      await apiRequest<void>(`/api/sessions/${session.id}`, { method: 'DELETE' });
      refresh();
    } catch (deleteError) {
      setError(
        deleteError instanceof Error ? deleteError.message : 'Impossible de supprimer la séance.',
      );
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold">
            {me.role === 'STUDENT'
              ? 'Emploi du temps de mon groupe'
              : me.role === 'TEACHER'
                ? 'Mon emploi du temps'
                : 'Emploi du temps'}
          </h2>
          <p className="text-sm text-muted-foreground">
            {me.role === 'STUDENT'
              ? (me.groupName ?? 'Groupe non affecté')
              : me.role === 'TEACHER'
                ? 'Vos séances de la semaine.'
                : 'Séances du département, avec détection des conflits à la création.'}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-md border p-0.5">
            <button
              type="button"
              onClick={() => setView('week')}
              className={`rounded px-3 py-1 text-sm font-medium ${
                view === 'week' ? 'bg-primary text-primary-foreground' : 'text-muted-foreground'
              }`}
            >
              Semaine
            </button>
            <button
              type="button"
              onClick={() => setView('semester')}
              className={`rounded px-3 py-1 text-sm font-medium ${
                view === 'semester' ? 'bg-primary text-primary-foreground' : 'text-muted-foreground'
              }`}
            >
              Semestre
            </button>
          </div>
          {view === 'week' ? (
            <>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setWeekStart(addDays(weekStart, -7))}
              >
                <ChevronLeft /> Semaine précédente
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setWeekStart(startOfWeek())}
              >
                Cette semaine
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setWeekStart(addDays(weekStart, 7))}
              >
                Semaine suivante <ChevronRight />
              </Button>
            </>
          ) : null}
          {admin ? (
            <Button type="button" size="sm" onClick={() => setShowForm((value) => !value)}>
              <Plus /> Nouvelle séance
            </Button>
          ) : null}
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
        <span className="font-medium text-foreground">
          {view === 'week'
            ? `${formatShortDate(weekStart)} — ${formatShortDate(addDays(weekStart, 6))}`
            : 'Vue du semestre'}
        </span>
        <span>·</span>
        <span>
          {me.role === 'STUDENT'
            ? [me.specialization, me.level, me.section ? `Section ${me.section}` : null]
                .filter(Boolean)
                .join(' · ') ||
              (me.departmentName ?? 'Département non affecté')
            : (me.departmentName ?? 'Département non affecté')}
        </span>
        {admin ? <RoleBadge role={me.role} className="ml-1" /> : null}
      </div>

      {error ? (
        <div
          role="alert"
          className="rounded-md border border-destructive/50 bg-destructive/10 p-3 text-sm text-destructive"
        >
          {error}
        </div>
      ) : null}

      {admin ? (
        <div className="flex flex-wrap items-end gap-3 rounded-lg border bg-card p-3">
          <div className="min-w-48 space-y-1">
            <label className="text-xs font-medium text-muted-foreground" htmlFor="filter-group">
              Filtrer par groupe
            </label>
            <Select
              id="filter-group"
              value={groupId}
              onChange={(event) => setGroupId(event.target.value)}
            >
              <option value="">Tous les groupes</option>
              {groups.map((entry) => (
                <option key={entry.id} value={entry.id}>
                  {entry.name}
                </option>
              ))}
            </Select>
          </div>
          <div className="min-w-48 space-y-1">
            <label className="text-xs font-medium text-muted-foreground" htmlFor="filter-teacher">
              Filtrer par enseignant
            </label>
            <Select
              id="filter-teacher"
              value={teacherId}
              onChange={(event) => setTeacherId(event.target.value)}
            >
              <option value="">Tous les enseignants</option>
              {teachers.map((entry) => (
                <option key={entry.id} value={entry.id}>
                  {entry.firstName} {entry.lastName}
                </option>
              ))}
            </Select>
          </div>
        </div>
      ) : null}

      {showForm && admin ? (
        <SessionForm
          actor={me}
          departments={departments}
          courses={courses}
          rooms={rooms}
          users={users}
          defaultDate={weekStart}
          onCreated={handleCreated}
          onCancel={() => setShowForm(false)}
        />
      ) : null}

      {loading || adminLoading ? (
        <div className="flex justify-center py-10">
          <Loader2 className="animate-spin text-muted-foreground" aria-label="Chargement" />
        </div>
      ) : view === 'semester' ? (
        <div className="overflow-x-auto rounded-lg border bg-card">
          <table className="min-w-full divide-y text-sm">
            <thead className="bg-muted/40 text-left text-xs uppercase tracking-wide text-muted-foreground">
              <tr>
                <th className="px-3 py-3">Date</th>
                <th className="px-3 py-3">Horaire</th>
                <th className="px-3 py-3">Module</th>
                <th className="px-3 py-3">Type</th>
                <th className="px-3 py-3">Enseignant</th>
                <th className="px-3 py-3">Salle</th>
                {admin ? <th className="px-3 py-3">Groupe</th> : null}
                {admin ? <th className="px-3 py-3 text-right">Actions</th> : null}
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
                  <td className="px-3 py-2">{SESSION_TYPE_LABELS[session.sessionType]}</td>
                  <td className="px-3 py-2">{session.teacherName}</td>
                  <td className="px-3 py-2">{session.roomName}</td>
                  {admin ? <td className="px-3 py-2">{session.groupName}</td> : null}
                  {admin ? (
                    <td className="px-3 py-2">
                      <div className="flex justify-end gap-1">
                        {!session.isPublished ? (
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() => handlePublish(session)}
                          >
                            Publier
                          </Button>
                        ) : null}
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          onClick={() => handleDelete(session)}
                        >
                          <Trash2 />
                        </Button>
                      </div>
                    </td>
                  ) : null}
                </tr>
              ))}
              {sessions.length === 0 ? (
                <tr>
                  <td
                    className="px-3 py-8 text-center text-muted-foreground"
                    colSpan={admin ? 8 : 6}
                  >
                    Aucune séance publiée sur le semestre.
                  </td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="grid gap-3 md:grid-cols-7">
          {days.map((day) => {
            const daySessions = sessions
              .filter((entry) => sessionDate(entry) === dateInputValue(day))
              .sort((a, b) => a.startsAt.localeCompare(b.startsAt));

            return (
              <div key={dateInputValue(day)} className="rounded-lg border bg-card p-2">
                <div className="mb-2 border-b pb-1">
                  <p className="text-sm font-semibold capitalize">{formatShortDate(day)}</p>
                  <p className="text-xs text-muted-foreground">{daySessions.length} séance(s)</p>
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
                        {SESSION_TYPE_LABELS[session.sessionType]}
                      </p>
                      <p className="text-muted-foreground">Salle {session.roomName}</p>
                      <p className="text-muted-foreground">
                        {me.role === 'TEACHER'
                          ? session.groupName
                          : me.role === 'STUDENT'
                            ? session.teacherName
                            : `${session.groupName} · ${session.teacherName}`}
                      </p>
                      {session.status === 'CANCELLED' ? (
                        <p className="font-medium text-destructive">Annulée</p>
                      ) : null}
                      {admin ? (
                        <div className="flex flex-wrap gap-1">
                          {!session.isPublished ? (
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              className="h-7 px-2 text-xs"
                              onClick={() => handlePublish(session)}
                            >
                              Publier
                            </Button>
                          ) : null}
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            className="h-7 px-2 text-xs"
                            onClick={() => handleDelete(session)}
                          >
                            <Trash2 /> Supprimer
                          </Button>
                        </div>
                      ) : null}
                    </div>
                  ))}
                  {daySessions.length === 0 ? (
                    <p className="text-xs text-muted-foreground">Aucune séance.</p>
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
