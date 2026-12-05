import { Download, Loader2, Upload } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useI18n } from '@/i18n/I18nProvider';
import type { TranslationKey } from '@/i18n/translations';
import { apiDownload, apiRequest } from '@/lib/api';
import { formatDateTime } from '@/lib/format';
import type { TimetableSession } from '@/lib/types';

type AbsenceStatus = 'DECLARED' | 'PRESUMED' | 'REGULARIZATION_SUBMITTED' | 'CONFIRMED' | 'LIFTED';

type TimelineStep = {
  action: string;
  status: string;
  actor: string;
  at: string;
  reason: string | null;
};

type Absence = {
  id: string;
  sessionId: string;
  origin: 'DECLARED' | 'DETECTED';
  status: AbsenceStatus;
  declaredReason: string | null;
  regularizationReason: string | null;
  attachmentFileName: string | null;
  attachmentContentType: string | null;
  declaredAt: string | null;
  detectedAt: string | null;
  regularizedAt: string | null;
  decidedAt: string | null;
  decisionReason: string | null;
  sessionStartsAt: string;
  sessionEndsAt: string;
  courseCode: string;
  courseName: string;
  groupName: string;
  departmentName: string;
  timeline: TimelineStep[];
};

const STATUS_KEY: Record<AbsenceStatus, TranslationKey> = {
  DECLARED: 'teacherAbsence.statusDeclared',
  PRESUMED: 'teacherAbsence.statusPresumed',
  REGULARIZATION_SUBMITTED: 'teacherAbsence.statusRegularization',
  CONFIRMED: 'teacherAbsence.statusConfirmed',
  LIFTED: 'teacherAbsence.statusLifted',
};

function Notice({
  children,
  tone = 'error',
}: {
  children: React.ReactNode;
  tone?: 'error' | 'success';
}) {
  return (
    <div
      className={
        tone === 'error'
          ? 'rounded-md border border-destructive/40 bg-destructive/10 p-3 text-sm text-destructive'
          : 'rounded-md border border-emerald-500/30 bg-emerald-500/10 p-3 text-sm text-emerald-700 dark:text-emerald-300'
      }
    >
      {children}
    </div>
  );
}

export default function TeacherAbsencesPage() {
  const { t } = useI18n();
  const [absences, setAbsences] = useState<Absence[]>([]);
  const [sessions, setSessions] = useState<TimetableSession[]>([]);
  const [selected, setSelected] = useState<string[]>([]);
  const [reason, setReason] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [regularizing, setRegularizing] = useState<string | null>(null);
  const [regularizeReason, setRegularizeReason] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const from = new Date();
      const to = new Date(Date.now() + 30 * 24 * 3600 * 1000);
      const params = new URLSearchParams({ from: from.toISOString(), to: to.toISOString() });
      const [absencesResult, sessionsResult] = await Promise.all([
        apiRequest<{ absences: Absence[] }>('/api/teacher-absences/me'),
        apiRequest<{ sessions: TimetableSession[] }>(`/api/timetable?${params.toString()}`),
      ]);
      setAbsences(absencesResult.absences);
      setSessions(
        sessionsResult.sessions.filter(
          (session) =>
            session.status !== 'CANCELLED' && new Date(session.startsAt).getTime() > Date.now(),
        ),
      );
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : t('teacherAbsence.loadError'));
    } finally {
      setLoading(false);
    }
  }, [t]);

  useEffect(() => {
    void load();
  }, [load]);

  function toggleSession(sessionId: string) {
    setSelected((current) =>
      current.includes(sessionId)
        ? current.filter((entry) => entry !== sessionId)
        : [...current, sessionId],
    );
  }

  async function declareAbsence() {
    setSaving(true);
    setError(null);
    setSuccess(null);
    try {
      if (selected.length === 0 || reason.trim().length < 3) {
        throw new Error(t('teacherAbsence.declarationIncomplete'));
      }
      await apiRequest('/api/teacher-absences', {
        method: 'POST',
        data: { sessionIds: selected, reason: reason.trim() },
      });
      setSelected([]);
      setReason('');
      setSuccess(t('teacherAbsence.declarationSaved'));
      await load();
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : t('teacherAbsence.saveError'));
    } finally {
      setSaving(false);
    }
  }

  async function regularize(absenceId: string) {
    setSaving(true);
    setError(null);
    setSuccess(null);
    try {
      if (regularizeReason.trim().length < 3) {
        throw new Error(t('teacherAbsence.regularizationIncomplete'));
      }
      await apiRequest(`/api/teacher-absences/${absenceId}/regularize`, {
        method: 'POST',
        data: { reason: regularizeReason.trim() },
      });
      setRegularizing(null);
      setRegularizeReason('');
      setSuccess(t('teacherAbsence.regularizationSaved'));
      await load();
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : t('teacherAbsence.saveError'));
    } finally {
      setSaving(false);
    }
  }

  async function uploadAttachment(absenceId: string, file: File | null) {
    if (!file) {
      return;
    }
    setSaving(true);
    setError(null);
    setSuccess(null);
    try {
      const params = new URLSearchParams({ fileName: file.name });
      await apiRequest(`/api/teacher-absences/${absenceId}/attachment?${params.toString()}`, {
        method: 'POST',
        data: file,
        headers: { 'Content-Type': file.type || 'application/octet-stream' },
      });
      setSuccess(t('teacherAbsence.attachmentSaved'));
      await load();
    } catch (uploadError) {
      setError(
        uploadError instanceof Error ? uploadError.message : t('teacherAbsence.uploadError'),
      );
    } finally {
      setSaving(false);
    }
  }

  async function downloadAttachment(absence: Absence) {
    setError(null);
    try {
      const blob = await apiDownload(`/api/teacher-absences/${absence.id}/attachment`);
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = absence.attachmentFileName ?? 'piece-jointe';
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      URL.revokeObjectURL(url);
    } catch (downloadError) {
      setError(downloadError instanceof Error ? downloadError.message : t('common.error'));
    }
  }

  if (loading) {
    return (
      <div className="flex min-h-[30vh] items-center justify-center">
        <Loader2 className="animate-spin text-muted-foreground" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <header className="space-y-1">
        <h1 className="text-2xl font-bold">{t('teacherAbsence.title')}</h1>
        <p className="text-sm text-muted-foreground">{t('teacherAbsence.subtitle')}</p>
      </header>

      {error ? <Notice>{error}</Notice> : null}
      {success ? <Notice tone="success">{success}</Notice> : null}

      <Card>
        <CardHeader>
          <CardTitle className="text-base">{t('teacherAbsence.declare')}</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <p className="text-xs text-muted-foreground">{t('teacherAbsence.declareHint')}</p>
          {sessions.length === 0 ? (
            <p className="text-sm text-muted-foreground">{t('teacherAbsence.noUpcoming')}</p>
          ) : (
            <div className="max-h-64 space-y-2 overflow-y-auto rounded-md border p-2">
              {sessions.map((session) => (
                <label
                  key={session.id}
                  className="flex cursor-pointer items-start gap-2 rounded-md p-2 text-sm hover:bg-muted/50"
                >
                  <input
                    type="checkbox"
                    className="mt-1"
                    checked={selected.includes(session.id)}
                    onChange={() => toggleSession(session.id)}
                  />
                  <span>
                    <span className="font-medium">
                      {session.courseCode} — {session.courseName}
                    </span>
                    <span className="block text-xs text-muted-foreground">
                      {formatDateTime(session.startsAt)} · {session.groupName} · {session.roomName}
                    </span>
                  </span>
                </label>
              ))}
            </div>
          )}
          <div className="space-y-1">
            <Label htmlFor="absence-reason">{t('teacherAbsence.reason')}</Label>
            <Input
              id="absence-reason"
              value={reason}
              onChange={(event) => setReason(event.target.value)}
              placeholder={t('teacherAbsence.reasonPlaceholder')}
            />
          </div>
          <Button
            type="button"
            onClick={() => void declareAbsence()}
            disabled={saving || selected.length === 0}
          >
            {saving ? <Loader2 className="animate-spin" /> : null}
            {t('teacherAbsence.declareAction')}
          </Button>
        </CardContent>
      </Card>

      <section className="space-y-3">
        <h2 className="text-lg font-semibold">{t('teacherAbsence.history')}</h2>
        {absences.length === 0 ? (
          <p className="rounded-lg border bg-card p-4 text-sm text-muted-foreground">
            {t('teacherAbsence.noAbsence')}
          </p>
        ) : (
          <div className="space-y-3">
            {absences.map((absence) => (
              <Card key={absence.id}>
                <CardHeader className="space-y-1">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <CardTitle className="text-base">
                      {absence.courseCode} — {absence.courseName}
                    </CardTitle>
                    <span className="rounded-full border px-2 py-0.5 text-xs font-medium">
                      {t(STATUS_KEY[absence.status])}
                    </span>
                  </div>
                  <p className="text-xs text-muted-foreground">
                    {formatDateTime(absence.sessionStartsAt)} · {absence.groupName} ·{' '}
                    {absence.departmentName}
                  </p>
                </CardHeader>
                <CardContent className="space-y-3 text-sm">
                  {absence.declaredReason ? (
                    <p>
                      <span className="font-medium">{t('teacherAbsence.declaredReason')} :</span>{' '}
                      {absence.declaredReason}
                    </p>
                  ) : null}
                  {absence.regularizationReason ? (
                    <p>
                      <span className="font-medium">
                        {t('teacherAbsence.regularizationReason')} :
                      </span>{' '}
                      {absence.regularizationReason}
                    </p>
                  ) : null}
                  {absence.decisionReason ? (
                    <p>
                      <span className="font-medium">{t('teacherAbsence.decisionReason')} :</span>{' '}
                      {absence.decisionReason}
                    </p>
                  ) : null}

                  <ol className="space-y-1 border-s ps-3 text-xs">
                    {absence.timeline.map((step, index) => (
                      <li key={`${absence.id}-${index}`}>
                        <span className="font-medium">{step.action}</span> · {step.actor} ·{' '}
                        {formatDateTime(step.at)}
                        {step.reason ? ` — ${step.reason}` : ''}
                      </li>
                    ))}
                  </ol>

                  <div className="flex flex-wrap gap-2">
                    {absence.origin === 'DETECTED' &&
                    ['PRESUMED', 'REGULARIZATION_SUBMITTED'].includes(absence.status) ? (
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => {
                          setRegularizing(absence.id);
                          setRegularizeReason('');
                        }}
                      >
                        {t('teacherAbsence.regularize')}
                      </Button>
                    ) : null}
                    {absence.attachmentFileName ? (
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        onClick={() => void downloadAttachment(absence)}
                      >
                        <Download /> {absence.attachmentFileName}
                      </Button>
                    ) : null}
                    <label className="inline-flex cursor-pointer items-center gap-2 rounded-md border px-3 py-2 text-xs hover:bg-accent">
                      <Upload className="size-4" />
                      {t('teacherAbsence.attach')}
                      <input
                        type="file"
                        className="hidden"
                        accept="application/pdf,image/jpeg,image/png,image/webp"
                        onChange={(event) => {
                          void uploadAttachment(absence.id, event.target.files?.[0] ?? null);
                          event.target.value = '';
                        }}
                      />
                    </label>
                  </div>

                  {regularizing === absence.id ? (
                    <div className="space-y-2 rounded-md border bg-muted/30 p-3">
                      <Label htmlFor={`regularize-${absence.id}`}>
                        {t('teacherAbsence.regularizationReason')}
                      </Label>
                      <Input
                        id={`regularize-${absence.id}`}
                        value={regularizeReason}
                        onChange={(event) => setRegularizeReason(event.target.value)}
                        placeholder={t('teacherAbsence.reasonPlaceholder')}
                      />
                      <div className="flex gap-2">
                        <Button
                          type="button"
                          size="sm"
                          onClick={() => void regularize(absence.id)}
                          disabled={saving}
                        >
                          {t('common.save')}
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          onClick={() => setRegularizing(null)}
                        >
                          {t('common.cancel')}
                        </Button>
                      </div>
                    </div>
                  ) : null}
                </CardContent>
              </Card>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
