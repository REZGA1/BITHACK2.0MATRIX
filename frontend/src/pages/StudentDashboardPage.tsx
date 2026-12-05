import {
  Bell,
  CalendarClock,
  CalendarDays,
  Loader2,
  Percent,
  Scale,
  ShieldAlert,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { useI18n } from '@/i18n/I18nProvider';
import type { TranslationKey } from '@/i18n/translations';
import { apiRequest } from '@/lib/api';
import { useAppContext } from '@/lib/app-context';
import { formatDateTime, formatShortDate, formatTime } from '@/lib/format';
import type {
  AppNotification,
  CalendarEntry,
  ExclusionDecision,
  Exam,
  ModuleAbsenceRate,
  OverallAbsenceRate,
  TimetableSession,
} from '@/lib/types';

type Overview = {
  rates: { modules: ModuleAbsenceRate[]; overall: OverallAbsenceRate };
  upcomingSessions: TimetableSession[];
  calendar: CalendarEntry[];
  upcomingExams: Exam[];
  notifications: { unread: number; latest: AppNotification[] };
  decisions: ExclusionDecision[];
  debts: {
    id: string;
    courseCode: string;
    courseName: string;
    groupName: string;
    hasConflict: boolean;
  }[];
};

export default function StudentDashboardPage() {
  const { me } = useAppContext();
  const { t } = useI18n();
  const [data, setData] = useState<Overview | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    async function load() {
      setLoading(true);
      setError(null);
      try {
        const result = await apiRequest<Overview>('/api/student/overview');
        if (!cancelled) {
          setData(result);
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
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (loading) {
    return (
      <div className="space-y-4">
        <div>
          <h2 className="text-lg font-semibold">{t('dashboard.title')}</h2>
          <p className="text-sm text-muted-foreground">
            {t('dashboard.greeting', { name: me.firstName })}
          </p>
        </div>
        <div className="flex justify-center py-16">
          <Loader2
            className="animate-spin text-muted-foreground"
            aria-label={t('common.loading')}
          />
        </div>
      </div>
    );
  }

  const overall = data?.rates.overall;
  const alertModules = (data?.rates.modules ?? []).filter(
    (row) => row.countedAbsences >= row.threshold,
  );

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

      {alertModules.length > 0 ? (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-md border border-amber-500/30 bg-amber-500/10 p-3 text-sm text-amber-700 dark:text-amber-300"
        >
          <ShieldAlert size={18} className="mt-0.5 shrink-0" />
          <div>
            <p className="font-medium">{t('dashboard.exceeded')}</p>
            <p>
              {alertModules
                .map((row) => `${row.courseCode} (${row.countedAbsences}/${row.threshold})`)
                .join(' · ')}
            </p>
          </div>
        </div>
      ) : null}

      {(data?.calendar ?? []).length > 0 ? (
        <section className="flex flex-wrap gap-2 rounded-lg border bg-card p-3 text-sm">
          {data?.calendar.map((entry) => (
            <span
              key={entry.id}
              className="rounded-full border bg-muted/40 px-2.5 py-0.5 text-xs font-medium"
            >
              {t(`timetable.calendar.${entry.type.toLowerCase()}` as TranslationKey)} · {entry.name}
            </span>
          ))}
        </section>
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
              {[
                me.faculty,
                me.level,
                me.section ? t('timetable.section', { section: me.section }) : null,
              ]
                .filter(Boolean)
                .join(' · ') || '—'}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="flex items-center gap-2 text-sm font-medium text-muted-foreground">
              <Percent size={15} /> {t('dashboard.countedAbsences')}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-semibold">{overall?.absent ?? 0}</p>
            <p className="text-xs text-muted-foreground">
              {t('dashboard.absencesOnSessions', {
                absent: overall?.absent ?? 0,
                total: overall?.total ?? 0,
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
            <p className="text-2xl font-semibold">{data?.notifications.unread ?? 0}</p>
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
            {(data?.upcomingSessions ?? []).map((session) => (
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
                  {session.isDebt ? ` · ${t('timetable.debt', { group: session.groupName })}` : ''}
                </p>
              </div>
            ))}
            {(data?.upcomingSessions.length ?? 0) === 0 ? (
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
                  <th className="px-3 py-2">{t('attendance.countedShort')}</th>
                  <th className="px-3 py-2">{t('dashboard.threshold')}</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {(data?.rates.modules ?? []).map((row) => (
                  <tr key={row.courseId}>
                    <td className="px-3 py-2">
                      {row.courseCode} — {row.courseName}
                    </td>
                    <td
                      className={`px-3 py-2 font-semibold ${
                        row.countedAbsences >= row.threshold ? 'text-destructive' : ''
                      }`}
                    >
                      {row.countedAbsences}
                    </td>
                    <td className="px-3 py-2">
                      {t('dashboard.thresholdCount', { count: row.threshold })}
                    </td>
                  </tr>
                ))}
                {(data?.rates.modules.length ?? 0) === 0 ? (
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

      <div className="grid gap-5 lg:grid-cols-2">
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="flex items-center gap-2 font-semibold">
              <CalendarClock size={18} /> {t('dashboard.nextExam')}
            </h3>
            <Link
              to="/app/examens"
              className="text-sm underline underline-offset-4 text-muted-foreground"
            >
              {t('nav.exams')}
            </Link>
          </div>
          <div className="space-y-2">
            {(data?.upcomingExams ?? []).map((exam) => (
              <div key={exam.id} className="rounded-lg border bg-card p-3 text-sm">
                <p className="font-medium">
                  {formatShortDate(exam.startsAt)} · {formatTime(exam.startsAt)} —{' '}
                  {formatTime(exam.endsAt)}
                </p>
                <p className="font-medium">
                  EMD · {exam.courseCode} — {exam.courseName}
                </p>
                <p className="text-muted-foreground">
                  {exam.roomName ?? t('exams.roomTbd')}
                  {exam.isDebt ? ` · ${t('exams.debt')}` : ''}
                </p>
              </div>
            ))}
            {(data?.upcomingExams.length ?? 0) === 0 ? (
              <p className="rounded-lg border bg-card p-4 text-sm text-muted-foreground">
                {t('dashboard.noExam')}
              </p>
            ) : null}
          </div>
        </section>

        <section className="space-y-3">
          <h3 className="flex items-center gap-2 font-semibold">
            <Scale size={18} /> {t('dashboard.debts')}
          </h3>
          <div className="space-y-2">
            {(data?.debts ?? []).map((debt) => (
              <div key={debt.id} className="rounded-lg border bg-card p-3 text-sm">
                <p className="font-medium">
                  {debt.courseCode} — {debt.courseName}
                </p>
                <p className="text-muted-foreground">{debt.groupName}</p>
                {debt.hasConflict ? (
                  <Link
                    to="/app/dettes"
                    className="text-xs font-medium text-amber-700 dark:text-amber-300 underline"
                  >
                    {t('dashboard.debtConflict')}
                  </Link>
                ) : null}
              </div>
            ))}
            {(data?.debts.length ?? 0) === 0 ? (
              <p className="rounded-lg border bg-card p-4 text-sm text-muted-foreground">
                {t('dashboard.noDebt')}
              </p>
            ) : null}
          </div>
          {(data?.decisions ?? []).length > 0 ? (
            <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 p-3 text-sm text-amber-700 dark:text-amber-300">
              <p className="font-medium">{t('dashboard.decision')}</p>
              <Link to="/app/justificatifs" className="text-xs underline underline-offset-4">
                {t('dashboard.viewDecision')}
              </Link>
            </div>
          ) : null}
        </section>
      </div>

      <section className="space-y-3">
        <h3 className="font-semibold">{t('dashboard.latestNotifications')}</h3>
        <div className="space-y-2">
          {(data?.notifications.latest ?? []).map((notification) => {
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
          {(data?.notifications.latest.length ?? 0) === 0 ? (
            <p className="rounded-lg border bg-card p-4 text-sm text-muted-foreground">
              {t('dashboard.noNotifications')}
            </p>
          ) : null}
        </div>
      </section>
    </div>
  );
}
