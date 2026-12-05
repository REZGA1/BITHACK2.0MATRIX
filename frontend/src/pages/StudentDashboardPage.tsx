import { Bell, CalendarClock, CalendarDays, Loader2, Scale, ShieldAlert } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { EmptyState, PageHeader, SectionHeader, Stat, StatGrid } from '@/components/ui/page';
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
    <div className="space-y-8">
      <PageHeader
        title={t('dashboard.title')}
        description={t('dashboard.greeting', { name: me.firstName })}
      />

      {error ? (
        <div
          role="alert"
          className="rounded-lg border border-destructive/25 bg-destructive/[0.06] px-4 py-3 text-sm text-destructive"
        >
          {error}
        </div>
      ) : null}

      {alertModules.length > 0 ? (
        <div
          role="alert"
          className="flex items-start gap-3 rounded-lg border border-amber-600/20 bg-amber-500/[0.06] px-4 py-3 text-sm text-amber-800 dark:text-amber-200"
        >
          <ShieldAlert size={18} className="mt-0.5 shrink-0" aria-hidden="true" />
          <div>
            <p className="font-medium">{t('dashboard.exceeded')}</p>
            <p className="mt-0.5 text-xs leading-relaxed">
              {alertModules
                .map((row) => `${row.courseCode} (${row.countedAbsences}/${row.threshold})`)
                .join(' · ')}
            </p>
          </div>
        </div>
      ) : null}

      {(data?.calendar ?? []).length > 0 ? (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-y border-border/70 py-3 text-xs">
          <span className="inline-flex items-center gap-1.5 font-medium text-foreground">
            <CalendarDays size={14} className="text-muted-foreground" aria-hidden="true" />
            {t('calendar.title')}
          </span>
          {data?.calendar.map((entry) => (
            <span key={entry.id} className="text-muted-foreground">
              {t(`timetable.calendar.${entry.type.toLowerCase()}` as TranslationKey)} · {entry.name}
            </span>
          ))}
        </div>
      ) : null}

      <StatGrid>
        <Stat label={t('dashboard.registration')} value={me.registrationNumber ?? '—'} />
        <Stat
          label={t('dashboard.specializationLevel')}
          value={me.specialization ?? '—'}
          hint={[
            me.faculty,
            me.level,
            me.section ? t('timetable.section', { section: me.section }) : null,
          ]
            .filter(Boolean)
            .join(' · ')}
        />
        <Stat
          label={t('dashboard.countedAbsences')}
          value={overall?.absent ?? 0}
          hint={t('dashboard.absencesOnSessions', {
            absent: overall?.absent ?? 0,
            total: overall?.total ?? 0,
          })}
          tone={alertModules.length > 0 ? 'warning' : 'default'}
        />
        <Stat
          label={t('dashboard.notifications')}
          value={data?.notifications.unread ?? 0}
          hint={
            <Link to="/app/notifications" className="font-medium text-primary hover:underline">
              {t('dashboard.viewNotifications')}
            </Link>
          }
        />
      </StatGrid>

      <div className="grid gap-8 lg:grid-cols-[minmax(0,1.55fr)_minmax(0,1fr)] lg:gap-10">
        <div className="space-y-8">
          <section className="space-y-3">
            <SectionHeader
              title={t('dashboard.upcoming')}
              action={
                <Link
                  to="/app/emploi-du-temps"
                  className="text-xs font-medium text-primary hover:underline"
                >
                  {t('dashboard.timetable')}
                </Link>
              }
            />
            {(data?.upcomingSessions ?? []).length === 0 ? (
              <EmptyState icon={<CalendarDays size={22} />} title={t('dashboard.noUpcoming')} />
            ) : (
              <div className="divide-y divide-border rounded-xl border bg-card">
                {data?.upcomingSessions.map((session) => (
                  <div
                    key={session.id}
                    className="flex flex-col gap-1.5 px-4 py-3.5 sm:flex-row sm:items-baseline sm:justify-between sm:gap-6"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-medium">
                        {session.courseCode} — {session.courseName}
                      </p>
                      <p className="mt-0.5 text-xs text-muted-foreground">
                        {t(`sessionType.${session.sessionType}` as TranslationKey)} ·{' '}
                        {session.teacherName} · {session.roomName}
                        {session.isDebt
                          ? ` · ${t('timetable.debt', { group: session.groupName })}`
                          : ''}
                      </p>
                    </div>
                    <p className="shrink-0 text-xs font-medium tabular-nums text-muted-foreground">
                      {formatShortDate(session.startsAt)} · {formatTime(session.startsAt)}–
                      {formatTime(session.endsAt)}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className="space-y-3">
            <SectionHeader
              title={t('dashboard.byModule')}
              action={
                <Link
                  to="/app/presences"
                  className="text-xs font-medium text-primary hover:underline"
                >
                  {t('dashboard.myAbsences')}
                </Link>
              }
            />
            <div className="table-shell">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>{t('dashboard.module')}</th>
                    <th className="w-28 text-end">{t('attendance.countedShort')}</th>
                    <th className="w-24 text-end">{t('dashboard.threshold')}</th>
                  </tr>
                </thead>
                <tbody>
                  {(data?.rates.modules ?? []).map((row) => (
                    <tr key={row.courseId}>
                      <td>
                        <span className="font-medium">{row.courseCode}</span>
                        <span className="text-muted-foreground"> · {row.courseName}</span>
                      </td>
                      <td
                        className={`text-end font-semibold tabular-nums ${
                          row.countedAbsences >= row.threshold ? 'text-destructive' : ''
                        }`}
                      >
                        {row.countedAbsences}
                      </td>
                      <td className="text-end text-muted-foreground tabular-nums">
                        {row.threshold}
                      </td>
                    </tr>
                  ))}
                  {(data?.rates.modules.length ?? 0) === 0 ? (
                    <tr>
                      <td colSpan={3} className="py-8 text-center text-muted-foreground">
                        {t('dashboard.noAbsence')}
                      </td>
                    </tr>
                  ) : null}
                </tbody>
              </table>
            </div>
          </section>

          <section className="space-y-3">
            <SectionHeader title={t('dashboard.latestNotifications')} />
            {(data?.notifications.latest ?? []).length === 0 ? (
              <EmptyState icon={<Bell size={22} />} title={t('dashboard.noNotifications')} />
            ) : (
              <div className="divide-y divide-border rounded-xl border bg-card">
                {data?.notifications.latest.map((notification) => {
                  const titleKey = `notification.${notification.type}` as TranslationKey;
                  const translatedTitle = t(titleKey);
                  const title = translatedTitle === titleKey ? notification.title : translatedTitle;
                  return (
                    <div key={notification.id} className="flex gap-3 px-4 py-3.5">
                      <span
                        className={`mt-1.5 size-1.5 shrink-0 rounded-full ${
                          notification.readAt ? 'bg-border' : 'bg-primary'
                        }`}
                        aria-hidden="true"
                      />
                      <div className="min-w-0">
                        <p className="text-sm font-medium">{title}</p>
                        <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">
                          {notification.message}
                        </p>
                        <p className="mt-1 text-[11px] text-muted-foreground">
                          {formatDateTime(notification.createdAt)}
                        </p>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>

        <aside className="space-y-8">
          <section className="space-y-3">
            <SectionHeader
              title={t('dashboard.nextExam')}
              action={
                <Link
                  to="/app/examens"
                  className="text-xs font-medium text-primary hover:underline"
                >
                  {t('nav.exams')}
                </Link>
              }
            />
            {(data?.upcomingExams ?? []).length === 0 ? (
              <EmptyState icon={<CalendarClock size={22} />} title={t('dashboard.noExam')} />
            ) : (
              <div className="divide-y divide-border rounded-xl border bg-card">
                {data?.upcomingExams.map((exam) => (
                  <div key={exam.id} className="px-4 py-3.5">
                    <p className="text-xs font-medium tabular-nums text-muted-foreground">
                      {formatShortDate(exam.startsAt)} · {formatTime(exam.startsAt)}–
                      {formatTime(exam.endsAt)}
                    </p>
                    <p className="mt-1 text-sm font-medium">
                      {exam.courseCode} — {exam.courseName}
                    </p>
                    <p className="mt-0.5 text-xs text-muted-foreground">
                      {exam.roomName ?? t('exams.roomTbd')}
                      {exam.isDebt ? ` · ${t('exams.debt')}` : ''}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className="space-y-3">
            <SectionHeader title={t('dashboard.debts')} />
            {(data?.debts ?? []).length === 0 ? (
              <EmptyState icon={<Scale size={22} />} title={t('dashboard.noDebt')} />
            ) : (
              <div className="divide-y divide-border rounded-xl border bg-card">
                {data?.debts.map((debt) => (
                  <div key={debt.id} className="px-4 py-3.5">
                    <p className="text-sm font-medium">
                      {debt.courseCode} — {debt.courseName}
                    </p>
                    <p className="mt-0.5 text-xs text-muted-foreground">{debt.groupName}</p>
                    {debt.hasConflict ? (
                      <Link
                        to="/app/dettes"
                        className="mt-1 inline-block text-xs font-medium text-amber-700 underline underline-offset-4 dark:text-amber-300"
                      >
                        {t('dashboard.debtConflict')}
                      </Link>
                    ) : null}
                  </div>
                ))}
              </div>
            )}
            {(data?.decisions ?? []).length > 0 ? (
              <div className="rounded-lg border border-amber-600/20 bg-amber-500/[0.06] px-4 py-3 text-sm text-amber-800 dark:text-amber-200">
                <p className="font-medium">{t('dashboard.decision')}</p>
                <Link
                  to="/app/justificatifs"
                  className="mt-1 inline-block text-xs underline underline-offset-4"
                >
                  {t('dashboard.viewDecision')}
                </Link>
              </div>
            ) : null}
          </section>
        </aside>
      </div>
    </div>
  );
}
