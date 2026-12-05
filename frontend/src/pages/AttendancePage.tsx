import { CheckCircle2, Download, Loader2, QrCode, WifiOff } from 'lucide-react';
import QRCode from 'qrcode';
import { useEffect, useMemo, useState } from 'react';
import { Button } from '@/components/ui/button';
import { ErrorAlert } from '@/components/ui/error-alert';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { useI18n } from '@/i18n/I18nProvider';
import type { TranslationKey } from '@/i18n/translations';
import { ApiError, apiDownload, apiRequest } from '@/lib/api';
import { useAppContext } from '@/lib/app-context';
import { addDays, formatDate, formatDateTime, formatTime, startOfWeek } from '@/lib/format';
import {
  type AttendanceStat,
  type AttendanceStatus,
  type Course,
  type Department,
  type MyAttendance,
  type SessionSheet,
  type TimetableSession,
} from '@/lib/types';

const STATUS_OPTIONS: AttendanceStatus[] = ['PRESENT', 'ABSENT', 'LATE', 'EXCUSED'];

const OFFLINE_QUEUE_KEY = 'teacher-attendance-offline-queue';

type OfflineSheet = {
  sessionId: string;
  records: { studentId: string; status: AttendanceStatus; recordedAt: string }[];
};

function readOfflineQueue(): OfflineSheet[] {
  try {
    const parsed = JSON.parse(window.localStorage.getItem(OFFLINE_QUEUE_KEY) ?? '[]');
    return Array.isArray(parsed) ? (parsed as OfflineSheet[]) : [];
  } catch {
    return [];
  }
}

function writeOfflineQueue(queue: OfflineSheet[]): void {
  window.localStorage.setItem(OFFLINE_QUEUE_KEY, JSON.stringify(queue));
}

function SuccessNotice({ message }: { message: string | null }) {
  if (!message) {
    return null;
  }
  return (
    <div className="flex items-center gap-2 rounded-md border border-emerald-500/30 bg-emerald-500/10 p-3 text-sm text-emerald-700 dark:text-emerald-300">
      <CheckCircle2 size={16} />
      {message}
    </div>
  );
}

function Loading() {
  const { t } = useI18n();
  return (
    <div className="flex justify-center py-10">
      <Loader2 className="animate-spin text-muted-foreground" aria-label={t('common.loading')} />
    </div>
  );
}

function StudentAttendance() {
  const { t } = useI18n();
  const [data, setData] = useState<MyAttendance | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [files, setFiles] = useState<Record<string, File | null>>({});
  const [reasons, setReasons] = useState<Record<string, string>>({});
  const [uploadingId, setUploadingId] = useState<string | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);

  useEffect(() => {
    let cancelled = false;

    async function load() {
      setLoading(true);
      setError(null);
      try {
        const result = await apiRequest<MyAttendance>('/api/attendance/me');
        if (!cancelled) {
          setData(result);
        }
      } catch (loadError) {
        if (!cancelled) {
          setError(loadError instanceof Error ? loadError.message : t('attendance.loadError'));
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
  }, [refreshKey, t]);

  async function submitJustification(attendanceId: string) {
    const file = files[attendanceId];
    if (!file) {
      return;
    }
    setUploadingId(attendanceId);
    setError(null);
    setSuccess(null);
    try {
      const result = await apiRequest<{ message: string }>(
        `/api/absences/${attendanceId}/justification`,
        {
          method: 'POST',
          data: file,
          headers: { 'Content-Type': file.type || 'application/octet-stream' },
          params: { fileName: file.name, reason: reasons[attendanceId] || undefined },
        },
      );
      setSuccess(result.message ?? t('attendance.successJustification'));
      setFiles((current) => ({ ...current, [attendanceId]: null }));
      setReasons((current) => ({ ...current, [attendanceId]: '' }));
      setRefreshKey((value) => value + 1);
    } catch (uploadError) {
      setError(uploadError instanceof Error ? uploadError.message : t('attendance.uploadError'));
    } finally {
      setUploadingId(null);
    }
  }

  if (loading) {
    return <Loading />;
  }

  const alerts = data?.alerts ?? [];
  const exceeded = new Set(
    alerts.filter((entry) => entry.level === 'EXCEEDED').map((entry) => entry.courseId),
  );
  const warned = new Set(
    alerts.filter((entry) => entry.level === 'WARNING').map((entry) => entry.courseId),
  );

  return (
    <div className="space-y-6">
      <ErrorAlert message={error} />
      <SuccessNotice message={success} />

      {exceeded.size > 0 ? (
        <div className="rounded-md border border-destructive/40 bg-destructive/10 p-3 text-sm text-destructive">
          <p className="font-medium">{t('attendance.exceeded')}</p>
          <p>
            {(data?.absenceRates ?? [])
              .filter((row) => exceeded.has(row.courseId))
              .map((row) => `${row.courseCode} (${row.countedAbsences}/${row.threshold})`)
              .join(' · ')}
          </p>
        </div>
      ) : warned.size > 0 ? (
        <div className="rounded-md border border-amber-500/30 bg-amber-500/10 p-3 text-sm text-amber-700 dark:text-amber-300">
          <p className="font-medium">{t('attendance.warning')}</p>
          <p>
            {(data?.absenceRates ?? [])
              .filter((row) => warned.has(row.courseId))
              .map((row) => `${row.courseCode} (${row.countedAbsences}/${row.threshold})`)
              .join(' · ')}
          </p>
        </div>
      ) : null}

      <section className="grid gap-3 sm:grid-cols-3">
        <div className="rounded-lg border bg-card p-4">
          <p className="text-xs uppercase tracking-wide text-muted-foreground">
            {t('attendance.counted')}
          </p>
          <p className="mt-1 text-2xl font-semibold">{data?.overallAbsenceRate.absent ?? 0}</p>
          <p className="text-xs text-muted-foreground">
            {t('dashboard.absencesOnSessions', {
              absent: data?.overallAbsenceRate.absent ?? 0,
              total: data?.overallAbsenceRate.total ?? 0,
            })}
          </p>
        </div>
        <div className="rounded-lg border bg-card p-4">
          <p className="text-xs uppercase tracking-wide text-muted-foreground">
            {t('attendance.justifiedAbsences')}
          </p>
          <p className="mt-1 text-2xl font-semibold">{data?.overallAbsenceRate.justified ?? 0}</p>
          <p className="text-xs text-muted-foreground">{t('attendance.acceptedByDepartment')}</p>
        </div>
        <div className="rounded-lg border bg-card p-4">
          <p className="text-xs uppercase tracking-wide text-muted-foreground">
            {t('attendance.toJustify')}
          </p>
          <p className="mt-1 text-2xl font-semibold">
            {
              (data?.absences ?? []).filter(
                (row) => !row.justificationStatus || row.justificationStatus === 'REJECTED',
              ).length
            }
          </p>
          <p className="text-xs text-muted-foreground">{t('attendance.toJustifyHint')}</p>
        </div>
      </section>

      <section className="space-y-3">
        <h3 className="font-semibold">{t('attendance.byModule')}</h3>
        <div className="overflow-x-auto rounded-lg border bg-card">
          <table className="min-w-full divide-y text-sm">
            <thead className="bg-muted/40 text-start text-xs uppercase tracking-wide text-muted-foreground">
              <tr>
                <th className="px-4 py-3">{t('common.module')}</th>
                <th className="px-4 py-3">{t('attendance.sessions')}</th>
                <th className="px-4 py-3">{t('attendance.counted')}</th>
                <th className="px-4 py-3">{t('attendance.justified')}</th>
                <th className="px-4 py-3">{t('attendance.rate')}</th>
                <th className="px-4 py-3">{t('attendance.threshold')}</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {(data?.absenceRates ?? []).map((row) => (
                <tr key={row.courseId}>
                  <td className="px-4 py-3 font-medium">
                    {row.courseCode} — {row.courseName}
                    <span className="block text-xs font-normal text-muted-foreground">
                      {row.countAbsences
                        ? t('attendance.countedShort')
                        : t('attendance.notCounted')}
                    </span>
                  </td>
                  <td className="px-4 py-3">{row.countedTotal}</td>
                  <td
                    className={`px-4 py-3 font-semibold ${
                      row.countedAbsences >= row.threshold ? 'text-destructive' : ''
                    }`}
                  >
                    {row.countedAbsences}
                  </td>
                  <td className="px-4 py-3">{row.justified}</td>
                  <td className="px-4 py-3">{row.rate} %</td>
                  <td className="px-4 py-3">
                    {t('attendance.thresholdCount', { count: row.threshold })}
                  </td>
                </tr>
              ))}
              {(data?.absenceRates.length ?? 0) === 0 ? (
                <tr>
                  <td className="px-4 py-6 text-center text-muted-foreground" colSpan={6}>
                    {t('attendance.noAbsence')}
                  </td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </div>
        <p className="text-xs text-muted-foreground">{t('attendance.formula')}</p>
      </section>

      <section className="space-y-3">
        <h3 className="font-semibold">{t('attendance.myAbsences')}</h3>
        <div className="space-y-3">
          {(data?.absences ?? []).map((row) => {
            const deadlinePassed = new Date(row.justificationDeadline).getTime() < Date.now();
            const canSubmit =
              (!row.justificationStatus || row.justificationStatus === 'REJECTED') &&
              !deadlinePassed;
            const pending = row.justificationStatus === 'PENDING';
            const accepted = row.justificationStatus === 'ACCEPTED';
            return (
              <article key={row.attendanceId} className="space-y-3 rounded-lg border bg-card p-4">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <p className="font-medium">
                      {row.courseCode} — {row.courseName}
                    </p>
                    <p className="text-sm text-muted-foreground">
                      {formatDateTime(row.startsAt)} ·{' '}
                      {t(`sessionType.${row.sessionType}` as TranslationKey)}
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2 text-xs">
                    <span
                      className={
                        accepted
                          ? 'rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 text-emerald-700 dark:text-emerald-300'
                          : 'rounded-full border border-red-500/30 bg-red-500/10 px-2 py-0.5 text-red-600 dark:text-red-400'
                      }
                    >
                      {accepted ? t('attendanceStatus.EXCUSED') : t('attendance.absent')}
                    </span>
                    <span className="rounded-full border bg-muted/40 px-2 py-0.5">
                      {pending
                        ? t('attendance.pendingJustification')
                        : row.justificationStatus
                          ? t(`justificationStatus.${row.justificationStatus}` as TranslationKey)
                          : t('attendance.notJustified')}
                    </span>
                    {row.counted ? (
                      <span className="rounded-full border border-amber-500/30 bg-amber-500/10 px-2 py-0.5 text-amber-700 dark:text-amber-300">
                        {t('attendance.countedShort')}
                      </span>
                    ) : null}
                  </div>
                </div>

                <p className="text-xs text-muted-foreground">
                  {deadlinePassed ? (
                    <span className="font-medium text-destructive">
                      {t('attendance.deadlinePassed')}
                    </span>
                  ) : (
                    t('attendance.deadline', {
                      date: formatDateTime(row.justificationDeadline),
                    })
                  )}
                </p>

                {row.justificationSubmittedAt ? (
                  <p className="text-xs text-muted-foreground">
                    {t('attendance.submittedOn', {
                      date: formatDateTime(row.justificationSubmittedAt),
                    })}
                  </p>
                ) : null}

                {row.justificationStatus === 'REJECTED' && row.justificationReason ? (
                  <p className="rounded-md bg-destructive/5 p-2 text-sm text-destructive">
                    {t('attendance.rejectedReason', { reason: row.justificationReason })}
                  </p>
                ) : null}

                {canSubmit ? (
                  <div className="space-y-2 border-t pt-3">
                    <div className="space-y-1">
                      <label
                        className="text-xs font-medium text-muted-foreground"
                        htmlFor={`reason-${row.attendanceId}`}
                      >
                        {t('attendance.reason')}
                      </label>
                      <Input
                        id={`reason-${row.attendanceId}`}
                        value={reasons[row.attendanceId] ?? ''}
                        onChange={(event) =>
                          setReasons((current) => ({
                            ...current,
                            [row.attendanceId]: event.target.value,
                          }))
                        }
                        placeholder={t('attendance.reasonPlaceholder')}
                      />
                    </div>
                    <div className="flex flex-wrap items-end gap-2">
                      <div className="space-y-1">
                        <label
                          className="text-xs font-medium text-muted-foreground"
                          htmlFor={`justification-${row.attendanceId}`}
                        >
                          {t('attendance.justificationFile')}
                        </label>
                        <input
                          id={`justification-${row.attendanceId}`}
                          type="file"
                          accept="application/pdf,image/jpeg,image/png,image/webp"
                          className="block w-full text-sm"
                          onChange={(event) =>
                            setFiles((current) => ({
                              ...current,
                              [row.attendanceId]: event.target.files?.[0] ?? null,
                            }))
                          }
                        />
                      </div>
                      <Button
                        type="button"
                        size="sm"
                        onClick={() => submitJustification(row.attendanceId)}
                        disabled={!files[row.attendanceId] || uploadingId === row.attendanceId}
                      >
                        {uploadingId === row.attendanceId ? (
                          <Loader2 className="animate-spin" />
                        ) : null}
                        {t('attendance.submit')}
                      </Button>
                    </div>
                  </div>
                ) : null}
              </article>
            );
          })}
          {(data?.absences.length ?? 0) === 0 ? (
            <p className="rounded-lg border bg-card p-6 text-center text-sm text-muted-foreground">
              {t('attendance.noAbsence')}
            </p>
          ) : null}
        </div>
      </section>
    </div>
  );
}

function TeacherAttendance() {
  const { t } = useI18n();
  const [sessions, setSessions] = useState<TimetableSession[]>([]);
  const [selected, setSelected] = useState<SessionSheet | null>(null);
  const [statuses, setStatuses] = useState<Record<string, AttendanceStatus>>({});
  const [loading, setLoading] = useState(true);
  const [sheetLoading, setSheetLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [reason, setReason] = useState('');
  const [pendingSync, setPendingSync] = useState(() => readOfflineQueue().length);
  const [syncing, setSyncing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [qr, setQr] = useState<{
    session: TimetableSession;
    dataUrl: string;
    expiresAt: string;
    closesAt: string;
  } | null>(null);
  const qrSessionId = qr?.session.id;

  useEffect(() => {
    let cancelled = false;

    async function load() {
      setLoading(true);
      setError(null);
      try {
        const from = addDays(startOfWeek(), -28);
        const to = addDays(startOfWeek(), 7);
        const params = new URLSearchParams({
          from: from.toISOString(),
          to: to.toISOString(),
        });
        const result = await apiRequest<{ sessions: TimetableSession[] }>(
          `/api/timetable?${params.toString()}`,
        );
        if (!cancelled) {
          setSessions(result.sessions);
        }
      } catch (loadError) {
        if (!cancelled) {
          setError(loadError instanceof Error ? loadError.message : t('timetable.loadError'));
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

  const groupByDate = useMemo(() => {
    const groups = new Map<string, TimetableSession[]>();
    for (const session of sessions) {
      const key = formatDate(session.startsAt);
      const list = groups.get(key) ?? [];
      list.push(session);
      groups.set(key, list);
    }
    return [...groups.entries()];
  }, [sessions]);

  async function openSheet(session: TimetableSession) {
    setSheetLoading(true);
    setError(null);
    setSuccess(null);
    try {
      const sheet = await apiRequest<SessionSheet>(`/api/sessions/${session.id}/attendance`);
      setSelected(sheet);
      const nextStatuses: Record<string, AttendanceStatus> = {};
      for (const student of sheet.students) {
        const record = sheet.records.find((entry) => entry.studentId === student.id);
        nextStatuses[student.id] = record?.status ?? 'PRESENT';
      }
      setStatuses(nextStatuses);
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : t('attendance.openError'));
    } finally {
      setSheetLoading(false);
    }
  }

  async function refreshQr(session: TimetableSession, silent = false) {
    if (!silent) {
      setError(null);
      setSuccess(null);
    }
    try {
      const result = await apiRequest<{
        token: string;
        expiresAt: string;
        attendanceClosesAt: string;
      }>(`/api/sessions/${session.id}/attendance/qr`, { method: 'POST' });
      const dataUrl = await QRCode.toDataURL(result.token, { width: 280, margin: 1 });
      setQr({
        session,
        dataUrl,
        expiresAt: result.expiresAt,
        closesAt: result.attendanceClosesAt,
      });
    } catch (qrError) {
      if (!silent) {
        setError(qrError instanceof Error ? qrError.message : 'QR');
      }
    }
  }

  async function generateQr(session: TimetableSession) {
    await refreshQr(session);
  }

  async function closeAttendance(session: TimetableSession) {
    setError(null);
    try {
      await apiRequest(`/api/sessions/${session.id}/attendance/close`, { method: 'POST' });
      setQr(null);
      setSuccess(t('attendance.closedSheet'));
    } catch (closeError) {
      setError(closeError instanceof Error ? closeError.message : t('attendance.saveError'));
    }
  }

  useEffect(() => {
    if (!qrSessionId) {
      return;
    }
    const timer = window.setInterval(() => {
      const session = qr?.session;
      if (session) {
        void refreshQr(session, true);
      }
    }, 15_000);
    return () => window.clearInterval(timer);
    // The interval follows the selected session id, not the rotating token.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [qrSessionId]);

  async function saveSheet() {
    if (!selected) {
      return;
    }
    setSaving(true);
    setError(null);
    setSuccess(null);
    const records = selected.students.map((student) => ({
      studentId: student.id,
      status: statuses[student.id] ?? 'PRESENT',
    }));
    try {
      const updated = await apiRequest<SessionSheet>(
        `/api/sessions/${selected.session.id}/attendance`,
        { method: 'PUT', data: { records, reason: reason.trim() || undefined } },
      );
      setSelected(updated);
      setReason('');
      setSuccess(t('attendance.savedSheet'));
    } catch (saveError) {
      // P-08: when the network is unavailable, keep the sheet locally. The
      // replay endpoint only inserts missing records, so syncing twice is safe.
      if (saveError instanceof ApiError && saveError.status === 0) {
        const queue = readOfflineQueue().filter((entry) => entry.sessionId !== selected.session.id);
        queue.push({
          sessionId: selected.session.id,
          records: records.map((record) => ({
            ...record,
            recordedAt: new Date().toISOString(),
          })),
        });
        writeOfflineQueue(queue);
        setPendingSync(queue.length);
        setSuccess(t('attendance.savedOffline'));
      } else {
        setError(saveError instanceof Error ? saveError.message : t('attendance.saveError'));
      }
    } finally {
      setSaving(false);
    }
  }

  async function syncOfflineSheets() {
    const queue = readOfflineQueue();
    if (queue.length === 0) {
      setPendingSync(0);
      return;
    }
    setSyncing(true);
    setError(null);
    setSuccess(null);
    const remaining: OfflineSheet[] = [];
    let synced = 0;
    for (const sheet of queue) {
      try {
        await apiRequest(`/api/sessions/${sheet.sessionId}/attendance/sync`, {
          method: 'POST',
          data: { records: sheet.records },
        });
        synced += 1;
      } catch {
        remaining.push(sheet);
      }
    }
    writeOfflineQueue(remaining);
    setPendingSync(remaining.length);
    if (synced > 0) {
      setSuccess(t('attendance.syncedOffline', { count: synced }));
    }
    if (remaining.length > 0) {
      setError(t('attendance.syncError'));
    }
    setSyncing(false);
  }

  async function downloadSheet(session: TimetableSession) {
    setError(null);
    try {
      const blob = await apiDownload(`/api/sessions/${session.id}/attendance/pdf`);
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = `feuille-presence-${session.courseCode}-${session.id.slice(0, 8)}.pdf`;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      URL.revokeObjectURL(url);
    } catch (downloadError) {
      setError(downloadError instanceof Error ? downloadError.message : t('common.error'));
    }
  }

  if (loading) {
    return <Loading />;
  }

  return (
    <div className="space-y-4">
      <ErrorAlert message={error} />
      <SuccessNotice message={success} />

      {pendingSync > 0 ? (
        <div className="flex flex-wrap items-center gap-3 rounded-md border border-amber-500/30 bg-amber-500/10 p-3 text-sm text-amber-700 dark:text-amber-300">
          <WifiOff size={16} />
          <span>{t('attendance.pendingOffline', { count: pendingSync })}</span>
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => void syncOfflineSheets()}
            disabled={syncing}
          >
            {syncing ? <Loader2 className="animate-spin" /> : null}
            {t('attendance.syncNow')}
          </Button>
        </div>
      ) : null}

      {qr ? (
        <section className="flex flex-wrap items-center gap-4 rounded-lg border bg-card p-4">
          <img src={qr.dataUrl} alt={t('attendance.qrAlt')} className="h-40 w-40 sm:h-48 sm:w-48" />
          <div className="space-y-1 text-sm">
            <p className="font-semibold">
              {qr.session.courseCode} — {qr.session.courseName}
            </p>
            <p className="text-muted-foreground">
              {qr.session.groupName} ·{' '}
              {t('attendance.qrValidUntil', { time: formatTime(qr.expiresAt) })}
            </p>
            <p className="text-xs text-muted-foreground">
              {t('attendance.attendanceClosesAt', { time: formatTime(qr.closesAt) })}
            </p>
            <p className="max-w-sm text-xs text-muted-foreground">{t('attendance.qrHint')}</p>
            <div className="flex flex-wrap gap-2">
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => closeAttendance(qr.session)}
              >
                {t('attendance.closeAttendance')}
              </Button>
              <Button type="button" size="sm" variant="ghost" onClick={() => setQr(null)}>
                {t('attendance.closeQr')}
              </Button>
            </div>
          </div>
        </section>
      ) : null}

      <div className="grid gap-4 lg:grid-cols-[1fr_1.4fr]">
        <section className="space-y-3">
          <h3 className="font-semibold">{t('attendance.teacherSessions')}</h3>
          {groupByDate.map(([date, daySessions]) => (
            <div key={date} className="space-y-2">
              <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                {date}
              </p>
              {daySessions.map((session) => {
                const canEdit =
                  session.status !== 'CANCELLED' &&
                  new Date(session.startsAt).getTime() <= Date.now();
                return (
                  <div key={session.id} className="rounded-lg border bg-card p-3 text-sm">
                    <p className="font-medium">
                      {formatTime(session.startsAt)} — {formatTime(session.endsAt)} ·{' '}
                      {session.courseCode}
                    </p>
                    <p className="text-muted-foreground">
                      {session.courseName} · {session.groupName} · {t('common.room')}{' '}
                      {session.roomName}
                    </p>
                    <div className="mt-2 flex flex-wrap gap-2">
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => openSheet(session)}
                        disabled={!canEdit || sheetLoading}
                      >
                        {sheetLoading && selected?.session.id === session.id
                          ? t('attendance.opening')
                          : canEdit
                            ? t('attendance.openSheet')
                            : t('attendance.futureSession')}
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => generateQr(session)}
                        disabled={!canEdit}
                      >
                        <QrCode /> {t('attendance.qr')}
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        onClick={() => void downloadSheet(session)}
                      >
                        <Download /> {t('attendance.printSheet')}
                      </Button>
                    </div>
                  </div>
                );
              })}
            </div>
          ))}
          {sessions.length === 0 ? (
            <p className="text-sm text-muted-foreground">{t('timetable.noSession')}</p>
          ) : null}
        </section>

        <section className="space-y-3 rounded-lg border bg-card p-4">
          <h3 className="font-semibold">{t('attendance.sheet')}</h3>
          {!selected ? (
            <p className="text-sm text-muted-foreground">{t('attendance.chooseSession')}</p>
          ) : (
            <>
              <div className="rounded-md bg-muted/40 p-3 text-sm">
                <p className="font-medium">
                  {selected.session.courseCode} — {selected.session.courseName}
                </p>
                <p className="text-muted-foreground">
                  {formatDateTime(selected.session.startsAt)} · {selected.session.groupName} ·{' '}
                  {t('common.room')} {selected.session.roomName}
                </p>
              </div>
              <div className="overflow-x-auto">
                <table className="min-w-full divide-y text-sm">
                  <thead className="bg-muted/40 text-start text-xs uppercase tracking-wide text-muted-foreground">
                    <tr>
                      <th className="px-3 py-2">{t('attendance.student')}</th>
                      <th className="px-3 py-2">{t('attendance.status')}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y">
                    {selected.students.map((student) => (
                      <tr key={student.id}>
                        <td className="px-3 py-2">
                          {student.firstName} {student.lastName}
                        </td>
                        <td className="px-3 py-2">
                          <Select
                            value={statuses[student.id] ?? 'PRESENT'}
                            onChange={(event) =>
                              setStatuses((current) => ({
                                ...current,
                                [student.id]: event.target.value as AttendanceStatus,
                              }))
                            }
                            aria-label={`${t('attendance.status')} — ${student.firstName} ${student.lastName}`}
                          >
                            {STATUS_OPTIONS.map((status) => (
                              <option key={status} value={status}>
                                {t(`attendanceStatus.${status}` as TranslationKey)}
                              </option>
                            ))}
                          </Select>
                        </td>
                      </tr>
                    ))}
                    {selected.students.length === 0 ? (
                      <tr>
                        <td className="px-3 py-6 text-center text-muted-foreground" colSpan={2}>
                          {t('attendance.noStudents')}
                        </td>
                      </tr>
                    ) : null}
                  </tbody>
                </table>
              </div>
              <div className="space-y-1">
                <label
                  className="text-xs font-medium text-muted-foreground"
                  htmlFor="correction-reason"
                >
                  {t('attendance.correctionReason')}
                </label>
                <Input
                  id="correction-reason"
                  value={reason}
                  onChange={(event) => setReason(event.target.value)}
                  placeholder={t('attendance.correctionReasonPlaceholder')}
                />
                <p className="text-xs text-muted-foreground">{t('attendance.correctionHint')}</p>
              </div>
              <Button
                type="button"
                onClick={saveSheet}
                disabled={saving || selected.students.length === 0}
              >
                {saving ? <Loader2 className="animate-spin" /> : null}
                {t('attendance.saveSheet')}
              </Button>
            </>
          )}
        </section>
      </div>
    </div>
  );
}

function StaffAttendance() {
  const { t } = useI18n();
  const [stats, setStats] = useState<AttendanceStat[]>([]);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [courses, setCourses] = useState<Course[]>([]);
  const [groupId, setGroupId] = useState('');
  const [courseId, setCourseId] = useState('');
  const [from, setFrom] = useState(addDays(startOfWeek(), -28).toISOString().slice(0, 10));
  const [to, setTo] = useState(new Date().toISOString().slice(0, 10));
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    async function loadOptions() {
      try {
        const [departmentsResult, coursesResult] = await Promise.all([
          apiRequest<{ departments: Department[] }>('/api/departments'),
          apiRequest<{ courses: Course[] }>('/api/courses'),
        ]);
        if (!cancelled) {
          setDepartments(departmentsResult.departments);
          setCourses(coursesResult.courses);
        }
      } catch {
        // The statistics request below will surface the actual error.
      }
    }

    void loadOptions();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    let cancelled = false;

    async function loadStats() {
      setLoading(true);
      setError(null);
      try {
        const params = new URLSearchParams();
        if (groupId) {
          params.set('groupId', groupId);
        }
        if (courseId) {
          params.set('courseId', courseId);
        }
        if (from) {
          params.set('from', new Date(`${from}T00:00:00`).toISOString());
        }
        if (to) {
          params.set('to', new Date(`${to}T23:59:59`).toISOString());
        }
        const result = await apiRequest<{ stats: AttendanceStat[] }>(
          `/api/attendance/stats?${params.toString()}`,
        );
        if (!cancelled) {
          setStats(result.stats);
        }
      } catch (loadError) {
        if (!cancelled) {
          setError(loadError instanceof Error ? loadError.message : t('attendance.loadError'));
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    void loadStats();
    return () => {
      cancelled = true;
    };
  }, [groupId, courseId, from, to, t]);

  const groups = departments.flatMap((entry) => entry.groups);

  return (
    <div className="space-y-4">
      <ErrorAlert message={error} />
      <div className="flex flex-wrap items-end gap-3 rounded-lg border bg-card p-3">
        <div className="min-w-48 space-y-1">
          <label className="text-xs font-medium text-muted-foreground" htmlFor="stats-group">
            {t('attendance.statsGroup')}
          </label>
          <Select
            id="stats-group"
            value={groupId}
            onChange={(event) => setGroupId(event.target.value)}
          >
            <option value="">{t('attendance.all')}</option>
            {groups.map((entry) => (
              <option key={entry.id} value={entry.id}>
                {entry.name}
              </option>
            ))}
          </Select>
        </div>
        <div className="min-w-48 space-y-1">
          <label className="text-xs font-medium text-muted-foreground" htmlFor="stats-course">
            {t('attendance.statsCourse')}
          </label>
          <Select
            id="stats-course"
            value={courseId}
            onChange={(event) => setCourseId(event.target.value)}
          >
            <option value="">{t('attendance.all')}</option>
            {courses.map((entry) => (
              <option key={entry.id} value={entry.id}>
                {entry.code} — {entry.name}
              </option>
            ))}
          </Select>
        </div>
        <div className="space-y-1">
          <label className="text-xs font-medium text-muted-foreground" htmlFor="stats-from">
            {t('attendance.statsFrom')}
          </label>
          <Input
            id="stats-from"
            type="date"
            value={from}
            onChange={(event) => setFrom(event.target.value)}
          />
        </div>
        <div className="space-y-1">
          <label className="text-xs font-medium text-muted-foreground" htmlFor="stats-to">
            {t('attendance.statsTo')}
          </label>
          <Input
            id="stats-to"
            type="date"
            value={to}
            onChange={(event) => setTo(event.target.value)}
          />
        </div>
      </div>

      {loading ? (
        <Loading />
      ) : (
        <div className="overflow-x-auto rounded-lg border bg-card">
          <table className="min-w-full divide-y text-sm">
            <thead className="bg-muted/40 text-start text-xs uppercase tracking-wide text-muted-foreground">
              <tr>
                <th className="px-4 py-3">{t('attendance.student')}</th>
                <th className="px-4 py-3">{t('common.group')}</th>
                <th className="px-4 py-3">{t('common.course')}</th>
                <th className="px-4 py-3">{t('common.total')}</th>
                <th className="px-4 py-3">{t('common.present')}</th>
                <th className="px-4 py-3">{t('common.late')}</th>
                <th className="px-4 py-3">{t('common.absent')}</th>
                <th className="px-4 py-3">{t('common.excused')}</th>
                <th className="px-4 py-3">{t('common.rate')}</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {stats.map((row) => (
                <tr key={`${row.studentId}-${row.courseCode}`}>
                  <td className="px-4 py-3 font-medium">{row.studentName}</td>
                  <td className="px-4 py-3">{row.groupName}</td>
                  <td className="px-4 py-3">
                    {row.courseCode} — {row.courseName}
                  </td>
                  <td className="px-4 py-3">{row.total}</td>
                  <td className="px-4 py-3">{row.present}</td>
                  <td className="px-4 py-3">{row.late}</td>
                  <td className="px-4 py-3">{row.absent}</td>
                  <td className="px-4 py-3">{row.excused}</td>
                  <td className="px-4 py-3 font-semibold">{row.rate} %</td>
                </tr>
              ))}
              {stats.length === 0 ? (
                <tr>
                  <td className="px-4 py-6 text-center text-muted-foreground" colSpan={9}>
                    {t('attendance.noData')}
                  </td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

export default function AttendancePage() {
  const { me } = useAppContext();
  const { t } = useI18n();

  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-lg font-semibold">
          {me.role === 'STUDENT'
            ? t('attendance.titleStudent')
            : me.role === 'TEACHER'
              ? t('attendance.titleTeacher')
              : t('attendance.titleAdmin')}
        </h2>
        <p className="text-sm text-muted-foreground">
          {me.role === 'STUDENT'
            ? t('attendance.subtitleStudent')
            : me.role === 'TEACHER'
              ? t('attendance.subtitleTeacher')
              : t('attendance.subtitleAdmin')}
        </p>
      </div>

      {me.role === 'STUDENT' ? <StudentAttendance /> : null}
      {me.role === 'TEACHER' ? <TeacherAttendance /> : null}
      {me.role === 'CHEF_DE_DEPARTEMENT' || me.role === 'DOYEN' ? <StaffAttendance /> : null}
      {me.role === 'STAFF' ? (
        <p className="rounded-lg border bg-card p-4 text-sm text-muted-foreground">
          {t('attendance.restricted')}
        </p>
      ) : null}
    </div>
  );
}
