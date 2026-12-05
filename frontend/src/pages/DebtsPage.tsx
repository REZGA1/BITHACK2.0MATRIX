import { AlertTriangle, CheckCircle2, Loader2, Scale } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { useI18n } from '@/i18n/I18nProvider';
import { apiRequest } from '@/lib/api';
import { useAppContext } from '@/lib/app-context';
import { formatDateTime, formatTime } from '@/lib/format';
import type { Debt } from '@/lib/types';

export default function DebtsPage() {
  const { me } = useAppContext();
  const { t } = useI18n();
  const [debts, setDebts] = useState<Debt[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  async function load() {
    setLoading(true);
    setError(null);
    try {
      const result = await apiRequest<{ debts: Debt[] }>('/api/debts/me');
      setDebts(result.debts);
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : t('debts.loadError'));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [t]);

  async function choose(debt: Debt, sessionId: string) {
    setBusyId(sessionId);
    setError(null);
    setSuccess(null);
    try {
      await apiRequest(`/api/debts/${debt.id}/choice`, {
        method: 'POST',
        data: { sessionId },
      });
      setSuccess(t('timetable.selected'));
      await load();
    } catch (chooseError) {
      setError(chooseError instanceof Error ? chooseError.message : t('debts.chooseError'));
    } finally {
      setBusyId(null);
    }
  }

  if (me.role !== 'STUDENT') {
    return <p className="rounded-lg border bg-card p-4 text-sm">{t('attendance.restricted')}</p>;
  }

  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-lg font-semibold">{t('debts.title')}</h2>
        <p className="text-sm text-muted-foreground">{t('debts.subtitle')}</p>
      </div>

      {error ? (
        <div
          role="alert"
          className="rounded-md border border-destructive/50 bg-destructive/10 p-3 text-sm text-destructive"
        >
          {error}
        </div>
      ) : null}
      {success ? (
        <div className="flex items-center gap-2 rounded-md border border-emerald-500/30 bg-emerald-500/10 p-3 text-sm text-emerald-700 dark:text-emerald-300">
          <CheckCircle2 size={16} /> {success}
        </div>
      ) : null}

      {loading ? (
        <div className="flex justify-center py-16">
          <Loader2
            className="animate-spin text-muted-foreground"
            aria-label={t('common.loading')}
          />
        </div>
      ) : debts.length === 0 ? (
        <p className="flex items-center justify-center gap-2 rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-6 text-center text-sm font-medium text-emerald-700 dark:text-emerald-300">
          <CheckCircle2 size={16} className="shrink-0" />
          {t('debts.noDebt')}
        </p>
      ) : (
        <div className="space-y-4">
          {debts.map((debt) => (
            <article key={debt.id} className="space-y-3 rounded-lg border bg-card p-4">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <h3 className="flex items-center gap-2 font-semibold">
                    <Scale size={17} /> {debt.courseCode} — {debt.courseName}
                  </h3>
                  <p className="text-sm text-muted-foreground">
                    {t('debts.group')} : {debt.groupName} · {debt.semester}
                  </p>
                </div>
                {debt.hasConflict ? (
                  <span className="flex items-center gap-1 rounded-full border border-amber-500/30 bg-amber-500/10 px-2.5 py-0.5 text-xs font-medium text-amber-700 dark:text-amber-300">
                    <AlertTriangle size={13} /> {t('debts.conflict')}
                  </span>
                ) : null}
              </div>

              <div className="space-y-2">
                {debt.sessions.map((session) => (
                  <div
                    key={session.id}
                    className={`rounded-md border p-3 text-sm ${
                      session.selected ? 'border-emerald-500/30 bg-emerald-500/5' : 'bg-background'
                    }`}
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <p className="font-medium">
                          {formatDateTime(session.startsAt)} — {formatTime(session.endsAt)}
                        </p>
                        <p className="text-muted-foreground">
                          {session.teacherName} · {t('common.room')} {session.roomName}
                        </p>
                        {session.requiresChoice ? (
                          <p className="mt-1 text-xs text-amber-700 dark:text-amber-300">
                            {t('timetable.debtOverlap')}
                            {session.overlaps.length > 0
                              ? ` · ${session.overlaps
                                  .map((entry) =>
                                    t('debts.overlapWith', { course: entry.courseCode }),
                                  )
                                  .join(' · ')}`
                              : ''}
                          </p>
                        ) : null}
                      </div>
                      <div className="flex items-center gap-2">
                        {session.selected ? (
                          <span className="flex items-center gap-1 text-xs font-medium text-emerald-700 dark:text-emerald-300">
                            <CheckCircle2 size={14} /> {t('debts.selected')}
                          </span>
                        ) : (
                          <Button
                            type="button"
                            size="sm"
                            onClick={() => choose(debt, session.id)}
                            disabled={busyId === session.id}
                          >
                            {busyId === session.id ? <Loader2 className="animate-spin" /> : null}
                            {t('debts.choose')}
                          </Button>
                        )}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
