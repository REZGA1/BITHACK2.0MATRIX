import { Bell, CalendarDays, Loader2, Percent } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { apiRequest } from '@/lib/api';
import { useAppContext } from '@/lib/app-context';
import { addDays, formatDateTime, formatShortDate, formatTime, startOfWeek } from '@/lib/format';
import {
  SESSION_TYPE_LABELS,
  type AppNotification,
  type ModuleAbsenceRate,
  type OverallAbsenceRate,
  type TimetableSession,
} from '@/lib/types';

type AbsenceRateResponse = {
  modules: ModuleAbsenceRate[];
  overall: OverallAbsenceRate;
};

type NotificationsResponse = {
  notifications: AppNotification[];
  unread: number;
};

export default function StudentDashboardPage() {
  const { me } = useAppContext();
  const [rates, setRates] = useState<AbsenceRateResponse | null>(null);
  const [sessions, setSessions] = useState<TimetableSession[]>([]);
  const [notifications, setNotifications] = useState<NotificationsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    async function load() {
      setLoading(true);
      setError(null);
      try {
        const from = startOfWeek();
        const to = addDays(from, 14);
        const params = new URLSearchParams({ from: from.toISOString(), to: to.toISOString() });
        const [ratesResult, sessionsResult, notificationsResult] = await Promise.all([
          apiRequest<AbsenceRateResponse>('/api/attendance/absence-rate'),
          apiRequest<{ sessions: TimetableSession[] }>(`/api/timetable?${params.toString()}`),
          apiRequest<NotificationsResponse>('/api/notifications/me'),
        ]);
        if (!cancelled) {
          setRates(ratesResult);
          setSessions(sessionsResult.sessions);
          setNotifications(notificationsResult);
        }
      } catch (loadError) {
        if (!cancelled) {
          setError(
            loadError instanceof Error
              ? loadError.message
              : 'Impossible de charger le tableau de bord.',
          );
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    void load();
    return () => {
      cancelled = true;
    };
  }, []);

  const upcoming = [...sessions]
    .filter((session) => new Date(session.startsAt).getTime() >= Date.now())
    .sort((a, b) => a.startsAt.localeCompare(b.startsAt))
    .slice(0, 5);

  if (loading) {
    return (
      <div className="flex justify-center py-16">
        <Loader2 className="animate-spin text-muted-foreground" aria-label="Chargement" />
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-lg font-semibold">Tableau de bord</h2>
        <p className="text-sm text-muted-foreground">
          Bonjour {me.firstName}. Voici votre situation académique.
        </p>
      </div>

      {error ? (
        <div
          role="alert"
          className="rounded-md border border-destructive/50 bg-destructive/10 p-3 text-sm text-destructive"
        >
          {error}
        </div>
      ) : null}

      <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">Matricule</CardTitle>
          </CardHeader>
          <CardContent className="text-xl font-semibold">
            {me.registrationNumber ?? '—'}
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">
              Spécialité / niveau
            </CardTitle>
          </CardHeader>
          <CardContent className="text-sm">
            <p className="font-semibold">{me.specialization ?? '—'}</p>
            <p className="text-muted-foreground">
              {[me.level, me.section ? `Section ${me.section}` : null]
                .filter(Boolean)
                .join(' · ') || '—'}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="flex items-center gap-2 text-sm font-medium text-muted-foreground">
              <Percent size={15} /> Taux d’absence
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-semibold">{rates?.overall.rate ?? 0} %</p>
            <p className="text-xs text-muted-foreground">
              {rates?.overall.absent ?? 0} absence(s) sur {rates?.overall.total ?? 0} séance(s)
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="flex items-center gap-2 text-sm font-medium text-muted-foreground">
              <Bell size={15} /> Notifications
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-semibold">{notifications?.unread ?? 0}</p>
            <Link to="/app/notifications" className="text-xs underline underline-offset-4">
              Voir mes notifications
            </Link>
          </CardContent>
        </Card>
      </section>

      <div className="grid gap-5 lg:grid-cols-2">
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="flex items-center gap-2 font-semibold">
              <CalendarDays size={18} /> Prochaines séances
            </h3>
            <Link
              to="/app/emploi-du-temps"
              className="text-sm underline underline-offset-4 text-muted-foreground"
            >
              Emploi du temps
            </Link>
          </div>
          <div className="space-y-2">
            {upcoming.map((session) => (
              <div key={session.id} className="rounded-lg border bg-card p-3 text-sm">
                <p className="font-medium">
                  {formatShortDate(session.startsAt)} · {formatTime(session.startsAt)} —{' '}
                  {formatTime(session.endsAt)}
                </p>
                <p className="font-medium">
                  {session.courseCode} — {session.courseName}
                </p>
                <p className="text-muted-foreground">
                  {SESSION_TYPE_LABELS[session.sessionType]} · {session.teacherName} · Salle{' '}
                  {session.roomName}
                </p>
              </div>
            ))}
            {upcoming.length === 0 ? (
              <p className="rounded-lg border bg-card p-4 text-sm text-muted-foreground">
                Aucune séance à venir sur les deux prochaines semaines.
              </p>
            ) : null}
          </div>
        </section>

        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="flex items-center gap-2 font-semibold">
              <Percent size={18} /> Absences par module
            </h3>
            <Link
              to="/app/presences"
              className="text-sm underline underline-offset-4 text-muted-foreground"
            >
              Mes absences
            </Link>
          </div>
          <div className="overflow-x-auto rounded-lg border bg-card">
            <table className="min-w-full divide-y text-sm">
              <thead className="bg-muted/40 text-left text-xs uppercase tracking-wide text-muted-foreground">
                <tr>
                  <th className="px-3 py-2">Module</th>
                  <th className="px-3 py-2">Taux</th>
                  <th className="px-3 py-2">Seuil</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {(rates?.modules ?? []).map((row) => (
                  <tr key={row.courseId}>
                    <td className="px-3 py-2">
                      {row.courseCode} — {row.courseName}
                    </td>
                    <td
                      className={`px-3 py-2 font-semibold ${
                        row.rate > row.threshold ? 'text-destructive' : ''
                      }`}
                    >
                      {row.rate} %
                    </td>
                    <td className="px-3 py-2">{row.threshold} %</td>
                  </tr>
                ))}
                {(rates?.modules.length ?? 0) === 0 ? (
                  <tr>
                    <td className="px-3 py-6 text-center text-muted-foreground" colSpan={3}>
                      Aucune absence enregistrée.
                    </td>
                  </tr>
                ) : null}
              </tbody>
            </table>
          </div>
        </section>
      </div>

      <section className="space-y-3">
        <h3 className="font-semibold">Dernières notifications</h3>
        <div className="space-y-2">
          {(notifications?.notifications ?? []).slice(0, 3).map((notification) => (
            <div key={notification.id} className="rounded-lg border bg-card p-3 text-sm">
              <p className="font-medium">{notification.title}</p>
              <p className="text-muted-foreground">{notification.message}</p>
              <p className="mt-1 text-xs text-muted-foreground">
                {formatDateTime(notification.createdAt)}
              </p>
            </div>
          ))}
          {(notifications?.notifications.length ?? 0) === 0 ? (
            <p className="rounded-lg border bg-card p-4 text-sm text-muted-foreground">
              Aucune notification.
            </p>
          ) : null}
        </div>
      </section>
    </div>
  );
}
