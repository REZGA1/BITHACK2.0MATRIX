import { Check, Download, Loader2, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import DecisionsPanel from '@/components/decisions/DecisionsPanel';
import { Button } from '@/components/ui/button';
import { ErrorAlert } from '@/components/ui/error-alert';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { useI18n } from '@/i18n/I18nProvider';
import type { TranslationKey } from '@/i18n/translations';
import { apiDownload, apiRequest } from '@/lib/api';
import { useAppContext } from '@/lib/app-context';
import { formatDateTime, formatFileSize } from '@/lib/format';
import { type Justification, type JustificationStatus } from '@/lib/types';

type Row = Justification & { deadline?: string };

export default function JustificationsPage() {
  const { me } = useAppContext();
  const { t } = useI18n();
  const isStudent = me.role === 'STUDENT';
  const [justifications, setJustifications] = useState<Row[]>([]);
  const [status, setStatus] = useState<JustificationStatus | ''>('PENDING');
  const [reasons, setReasons] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function load() {
    setLoading(true);
    setError(null);
    try {
      if (isStudent) {
        const result = await apiRequest<{ justifications: Row[] }>('/api/justifications/me');
        setJustifications(result.justifications);
      } else {
        const params = status ? `?status=${status}` : '';
        const result = await apiRequest<{ justifications: Row[] }>(`/api/justifications${params}`);
        setJustifications(result.justifications);
      }
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : t('justifications.loadError'));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [status, isStudent]);

  async function review(item: Justification, nextStatus: 'ACCEPTED' | 'REJECTED') {
    setBusyId(item.id);
    setError(null);
    try {
      await apiRequest<{ justification: Justification }>(`/api/justifications/${item.id}`, {
        method: 'PATCH',
        data: { status: nextStatus, reason: reasons[item.id] || undefined },
      });
      await load();
    } catch (reviewError) {
      setError(
        reviewError instanceof Error ? reviewError.message : t('justifications.reviewError'),
      );
    } finally {
      setBusyId(null);
    }
  }

  async function download(item: Justification) {
    setError(null);
    try {
      const blob = await apiDownload(`/api/justifications/${item.id}/file`);
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = item.fileName;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      URL.revokeObjectURL(url);
    } catch (downloadError) {
      setError(
        downloadError instanceof Error ? downloadError.message : t('justifications.downloadError'),
      );
    }
  }

  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-lg font-semibold">
          {isStudent ? t('justifications.myTitle') : t('justifications.title')}
        </h2>
        <p className="text-sm text-muted-foreground">
          {isStudent ? t('justifications.mySubtitle') : t('justifications.subtitle')}
        </p>
      </div>

      <ErrorAlert message={error} />

      {!isStudent ? (
        <div className="flex items-end gap-3 rounded-lg border bg-card p-3">
          <div className="min-w-48 space-y-1">
            <label className="text-xs font-medium text-muted-foreground" htmlFor="justif-status">
              {t('justifications.status')}
            </label>
            <Select
              id="justif-status"
              value={status}
              onChange={(event) => setStatus(event.target.value as JustificationStatus | '')}
            >
              <option value="">{t('justifications.all')}</option>
              <option value="PENDING">{t('justifications.pending')}</option>
              <option value="ACCEPTED">{t('justifications.accepted')}</option>
              <option value="REJECTED">{t('justifications.rejected')}</option>
            </Select>
          </div>
        </div>
      ) : null}

      {loading ? (
        <div className="flex justify-center py-16">
          <Loader2
            className="animate-spin text-muted-foreground"
            aria-label={t('common.loading')}
          />
        </div>
      ) : (
        <div className="space-y-3">
          {justifications.map((item) => (
            <article key={item.id} className="space-y-3 rounded-lg border bg-card p-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  {!isStudent ? <p className="font-semibold">{item.studentName}</p> : null}
                  <p className="text-sm text-muted-foreground">
                    {item.courseCode} — {item.courseName} ·{' '}
                    {t('attendance.sessionOf', { date: formatDateTime(item.sessionStartsAt) })}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {t('justifications.submittedOn', { date: formatDateTime(item.submittedAt) })} ·{' '}
                    {item.fileName} ({formatFileSize(item.size)})
                  </p>
                  {isStudent && item.deadline ? (
                    <p className="mt-1 text-xs text-muted-foreground">
                      {t('justifications.deadline', { date: formatDateTime(item.deadline) })}
                    </p>
                  ) : null}
                </div>
                <span className="rounded-full border px-2.5 py-0.5 text-xs font-medium">
                  {t(`justificationStatus.${item.status}` as TranslationKey)}
                </span>
              </div>

              {isStudent && item.studentReason ? (
                <p className="rounded-md bg-muted/40 p-2 text-sm">{item.studentReason}</p>
              ) : null}

              {isStudent && item.status !== 'PENDING' ? (
                <div className="rounded-md border bg-muted/20 p-2 text-sm">
                  <p className="font-medium">
                    {t('justifications.decision')} :{' '}
                    {t(`justificationStatus.${item.status}` as TranslationKey)}
                  </p>
                  {item.reason ? <p className="text-muted-foreground">{item.reason}</p> : null}
                  {item.reviewedByName ? (
                    <p className="text-xs text-muted-foreground">
                      {t('justifications.by', { name: item.reviewedByName })}
                    </p>
                  ) : null}
                </div>
              ) : null}

              <Button type="button" variant="outline" size="sm" onClick={() => download(item)}>
                <Download /> {t('justifications.openFile')}
              </Button>

              {!isStudent && item.status === 'PENDING' ? (
                <div className="flex flex-wrap items-end gap-2 border-t pt-3">
                  <div className="min-w-56 flex-1 space-y-1">
                    <label
                      className="text-xs font-medium text-muted-foreground"
                      htmlFor={`reason-${item.id}`}
                    >
                      {t('justifications.reason')}
                    </label>
                    <Input
                      id={`reason-${item.id}`}
                      value={reasons[item.id] ?? ''}
                      onChange={(event) =>
                        setReasons((current) => ({ ...current, [item.id]: event.target.value }))
                      }
                      placeholder={t('justifications.reasonPlaceholder')}
                    />
                  </div>
                  <Button
                    type="button"
                    size="sm"
                    onClick={() => review(item, 'ACCEPTED')}
                    disabled={busyId === item.id}
                  >
                    {busyId === item.id ? <Loader2 className="animate-spin" /> : <Check />}
                    {t('justifications.accept')}
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => review(item, 'REJECTED')}
                    disabled={busyId === item.id}
                  >
                    <X /> {t('justifications.reject')}
                  </Button>
                </div>
              ) : !isStudent && item.reason ? (
                <p className="rounded-md bg-muted/40 p-2 text-sm">
                  {item.reason}
                  {item.reviewedByName
                    ? ` · ${t('justifications.by', { name: item.reviewedByName })}`
                    : ''}
                </p>
              ) : null}
            </article>
          ))}
          {justifications.length === 0 ? (
            <p className="rounded-lg border bg-card p-6 text-center text-sm text-muted-foreground">
              {isStudent ? t('justifications.myNone') : t('justifications.none')}
            </p>
          ) : null}
        </div>
      )}

      {isStudent ? <DecisionsPanel /> : null}
    </div>
  );
}
