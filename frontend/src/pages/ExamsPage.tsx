import { CalendarClock, Loader2, MapPin } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { useI18n } from '@/i18n/I18nProvider';
import { apiRequest } from '@/lib/api';
import { useAppContext } from '@/lib/app-context';
import { formatDate, formatTime } from '@/lib/format';
import type { Exam } from '@/lib/types';

export default function ExamsPage() {
  const { me } = useAppContext();
  const { t } = useI18n();
  const [exams, setExams] = useState<Exam[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      setLoading(true);
      setError(null);
      try {
        const result = await apiRequest<{ exams: Exam[] }>('/api/exams/me');
        if (!cancelled) {
          setExams(result.exams);
        }
      } catch (loadError) {
        if (!cancelled) {
          setError(loadError instanceof Error ? loadError.message : t('exams.loadError'));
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
  }, [t]);

  const groups = useMemo(() => {
    const map = new Map<string, Exam[]>();
    for (const exam of exams) {
      const key = formatDate(exam.startsAt);
      const list = map.get(key) ?? [];
      list.push(exam);
      map.set(key, list);
    }
    return [...map.entries()];
  }, [exams]);

  if (me.role !== 'STUDENT') {
    return <p className="rounded-lg border bg-card p-4 text-sm">{t('attendance.restricted')}</p>;
  }

  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-lg font-semibold">{t('exams.title')}</h2>
        <p className="text-sm text-muted-foreground">{t('exams.subtitle')}</p>
      </div>

      {error ? (
        <div
          role="alert"
          className="rounded-md border border-destructive/50 bg-destructive/10 p-3 text-sm text-destructive"
        >
          {error}
        </div>
      ) : null}

      {loading ? (
        <div className="flex justify-center py-16">
          <Loader2
            className="animate-spin text-muted-foreground"
            aria-label={t('common.loading')}
          />
        </div>
      ) : groups.length === 0 ? (
        <p className="rounded-lg border bg-card p-6 text-center text-sm text-muted-foreground">
          {t('exams.noExam')}
        </p>
      ) : (
        <div className="space-y-5">
          {groups.map(([date, dayExams]) => (
            <section key={date} className="space-y-2">
              <h3 className="flex items-center gap-2 font-semibold">
                <CalendarClock size={17} /> {date}
              </h3>
              <div className="grid gap-3 md:grid-cols-2">
                {dayExams.map((exam) => (
                  <article
                    key={exam.id}
                    className={`space-y-2 rounded-lg border bg-card p-4 ${
                      exam.status === 'CANCELLED' ? 'border-dashed opacity-75' : ''
                    }`}
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <p className="font-semibold">
                          {exam.courseCode} — {exam.courseName}
                        </p>
                        <p className="text-sm text-muted-foreground">
                          {formatTime(exam.startsAt)} — {formatTime(exam.endsAt)}
                        </p>
                      </div>
                      <div className="flex flex-wrap gap-1 text-xs">
                        {exam.isDebt ? (
                          <span className="rounded-full border bg-muted/40 px-2 py-0.5">
                            {t('exams.debt')}
                          </span>
                        ) : null}
                        {exam.status === 'CANCELLED' ? (
                          <span className="rounded-full border border-destructive/40 bg-destructive/10 px-2 py-0.5 text-destructive">
                            {t('exams.cancelled')}
                          </span>
                        ) : null}
                      </div>
                    </div>

                    <p className="flex items-center gap-2 text-sm">
                      <MapPin size={15} className="text-muted-foreground" />
                      {exam.roomName ? (
                        <>
                          <span className="font-medium">{exam.roomName}</span>
                          {exam.roomBuilding ? (
                            <span className="text-muted-foreground">· {exam.roomBuilding}</span>
                          ) : null}
                        </>
                      ) : (
                        <span className="text-muted-foreground">{t('exams.roomTbd')}</span>
                      )}
                    </p>

                    <p className="text-xs text-muted-foreground">
                      {exam.groupName}
                      {exam.groupSection
                        ? ` · ${t('exams.section', { section: exam.groupSection })}`
                        : ''}
                    </p>

                    {exam.rooms.length > 1 ? (
                      <details className="rounded-md bg-muted/30 p-2 text-xs">
                        <summary className="cursor-pointer font-medium">
                          {t('exams.room')} ({exam.rooms.length})
                        </summary>
                        <ul className="mt-2 space-y-1">
                          {exam.rooms.map((room) => (
                            <li key={room.roomId}>
                              {room.roomName}
                              {room.section ? ` · ${room.section}` : ''}
                              {room.subgroup ? ` · ${room.subgroup}` : ''}
                            </li>
                          ))}
                        </ul>
                      </details>
                    ) : null}
                  </article>
                ))}
              </div>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}
