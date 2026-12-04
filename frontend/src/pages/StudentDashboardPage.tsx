import { Bell, CalendarDays, Loader2, Percent } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { useI18n } from '@/i18n/I18nProvider';
import type { TranslationKey } from '@/i18n/translations';
import { apiRequest } from '@/lib/api';
import { useAppContext } from '@/lib/app-context';
import { addDays, formatDateTime, formatShortDate, formatTime, startOfWeek } from '@/lib/format';
import {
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
  const { t } = useI18n();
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
          setError(loadError instanceof Error ? loadError.message : t('dashboard.loadError'));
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
    // The dashboard reloads when the language changes only because the error
    // fallback is translated; data itself is language-independent.
  }, [t]);

  const upcoming = [...sessions]
    .filter((session) => new Date(session.startsAt).getTime() >= Date.now())
    .sort((a, b) => a.startsAt.localeCompare(b.startsAt))
    .slice(0, 5);

  if (loading) {
    return (
      <div className="flex justify-center py-16">
        <Loader2 className="animate-spin text-muted-foreground" aria-label={t('common.loading')} />
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-lg font-semibold">{t('dashboard.title')}</h2>
        <p className="text-sm text-muted-foreground">
          {t('dashboard.greeting', { name: me.firstName })}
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
            <CardTitle className="text-sm font-medium text-muted-foreground">
              {t('dashboard.registration')}
            </CardTitle>
          </CardHeader>
          <CardContent className="text-xl font-semibold">
            {me.registrationNumber ?? '—'}
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">
              {t('dashboard.specializationLevel')}
            </CardTitle>
          </CardHeader>
          <CardContent className="text-sm">
            <p className="font-semibold">{me.specialization ?? '—'}</p>
            <p className="text-muted-foreground">
              {[me.level, me.section ? t('timetable.section', { section: me.section }) : null]
                .filter(Boolean)
                .join(' · ') || '—'}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="flex items-center gap-2 text-sm font-medium text-muted-foreground">
              <Percent size={15} /> {t('dashboard.absenceRate')}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-semibold">{rates?.overall.rate ?? 0} %</p>
            <p className="text-xs text-muted-foreground">
              {t('dashboard.absencesOnSessions', {
                absent: rates?.overall.absent ?? 0,
                total: rates?.overall.total ?? 0,
              })}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="flex items-center gap-2 text-sm font-medium text-muted-foreground">
              <Bell size={15} /> {t('dashboard.notifications')}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-semibold">{notifications?.unread ?? 0}</p>
            <Link to="/app/notifications" className="text-xs underline underline-offset-4">
              {t('dashboard.viewNotifications')}
            </Link>
          </CardContent>
        </Card>
      </section>

      <div className="grid gap-5 lg:grid-cols-2">
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="flex items-center gap-2 font-semibold">
              <CalendarDays size={18} /> {t('dashboard.upcoming')}
            </h3>
            <Link
              to="/app/emploi-du-temps"
              className="text-sm underline underline-offset-4 text-muted-foreground"
            >
              {t('dashboard.timetable')}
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
                  {t(`sessionType.${session.sessionType}` as TranslationKey)} ·{' '}
                  {session.teacherName} · {t('dashboard.room')} {session.roomName}
                </p>
              </div>
            ))}
            {upcoming.length === 0 ? (
              <p className="rounded-lg border bg-card p-4 text-sm text-muted-foreground">
                {t('dashboard.noUpcoming')}
              </p>
            ) : null}
          </div>
        </section>

        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="flex items-center gap-2 font-semibold">
              <Percent size={18} /> {t('dashboard.byModule')}
            </h3>
            <Link
              to="/app/presences"
              className="text-sm underline underline-offset-4 text-muted-foreground"
            >
              {t('dashboard.myAbsences')}
            </Link>
          </div>
          <div className="overflow-x-auto rounded-lg border bg-card">
            <table className="min-w-full divide-y text-sm">
              <thead className="bg-muted/40 text-start text-xs uppercase tracking-wide text-muted-foreground">
                <tr>
                  <th className="px-3 py-2">{t('dashboard.module')}</th>
                  <th className="px-3 py-2">{t('dashboard.rate')}</th>
                  <th className="px-3 py-2">{t('dashboard.threshold')}</th>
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
                      {t('dashboard.noAbsence')}
                    </td>
                  </tr>
                ) : null}
              </tbody>
            </table>
          </div>
        </section>
      </div>

      <section className="space-y-3">
        <h3 className="font-semibold">{t('dashboard.latestNotifications')}</h3>
        <div className="space-y-2">
          {(notifications?.notifications ?? []).slice(0, 3).map((notification) => {
            const titleKey = `notification.${notification.type}` as TranslationKey;
            const translatedTitle = t(titleKey);
            const title = translatedTitle === titleKey ? notification.title : translatedTitle;
            return (
              <div key={notification.id} className="rounded-lg border bg-card p-3 text-sm">
                <p className="font-medium">{title}</p>
                <p className="text-muted-foreground">{notification.message}</p>
                <p className="mt-1 text-xs text-muted-foreground">
                  {formatDateTime(notification.createdAt)}
                </p>
              </div>
            );
          })}
          {(notifications?.notifications.length ?? 0) === 0 ? (
            <p className="rounded-lg border bg-card p-4 text-sm text-muted-foreground">
              {t('dashboard.noNotifications')}
            </p>
          ) : null}
        </div>
      </section>
    </div>
  );
}
