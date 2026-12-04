import { CheckCircle2, Loader2, QrCode } from 'lucide-react';
import QRCode from 'qrcode';
import { useEffect, useMemo, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { apiRequest } from '@/lib/api';
import { useAppContext } from '@/lib/app-context';
import { addDays, formatDate, formatDateTime, formatTime, startOfWeek } from '@/lib/format';
import {
  ATTENDANCE_LABELS,
  JUSTIFICATION_STATUS_LABELS,
  type AttendanceStat,
  type AttendanceStatus,
  type Course,
  type Department,
  type MyAttendance,
  type SessionSheet,
  type TimetableSession,
} from '@/lib/types';

const STATUS_OPTIONS: AttendanceStatus[] = ['PRESENT', 'ABSENT', 'LATE', 'EXCUSED'];

function ErrorNotice({ message }: { message: string | null }) {
  if (!message) {
    return null;
  }
  return (
    <div
      role="alert"
      className="rounded-md border border-destructive/50 bg-destructive/10 p-3 text-sm text-destructive"
    >
      {message}
    </div>
  );
}

function SuccessNotice({ message }: { message: string | null }) {
  if (!message) {
    return null;
  }
  return (
    <div className="flex items-center gap-2 rounded-md border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">
      <CheckCircle2 size={16} />
      {message}
    </div>
  );
}

function Loading() {
  return (
    <div className="flex justify-center py-10">
      <Loader2 className="animate-spin text-muted-foreground" aria-label="Chargement" />
    </div>
  );
}

function StudentAttendance() {
  const [data, setData] = useState<MyAttendance | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [files, setFiles] = useState<Record<string, File | null>>({});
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
          setError(
            loadError instanceof Error ? loadError.message : 'Impossible de charger vos absences.',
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
  }, [refreshKey]);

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
          params: { fileName: file.name },
        },
      );
      setSuccess(result.message);
      setFiles((current) => ({ ...current, [attendanceId]: null }));
      setRefreshKey((value) => value + 1);
    } catch (uploadError) {
      setError(
        uploadError instanceof Error
          ? uploadError.message
          : 'Impossible d’envoyer le justificatif.',
      );
    } finally {
      setUploadingId(null);
    }
  }

  if (loading) {
    return <Loading />;
  }

  return (
    <div className="space-y-6">
      <ErrorNotice message={error} />
      <SuccessNotice message={success} />

      <section className="grid gap-3 sm:grid-cols-3">
        <div className="rounded-lg border bg-card p-4">
          <p className="text-xs uppercase tracking-wide text-muted-foreground">
            Taux d’absence global
          </p>
          <p className="mt-1 text-2xl font-semibold">{data?.overallAbsenceRate.rate ?? 0} %</p>
          <p className="text-xs text-muted-foreground">
            {data?.overallAbsenceRate.absent ?? 0} absence(s) sur{' '}
            {data?.overallAbsenceRate.total ?? 0} séance(s)
          </p>
        </div>
        <div className="rounded-lg border bg-card p-4">
          <p className="text-xs uppercase tracking-wide text-muted-foreground">
            Absences justifiées
          </p>
          <p className="mt-1 text-2xl font-semibold">{data?.overallAbsenceRate.justified ?? 0}</p>
          <p className="text-xs text-muted-foreground">Acceptées par le département</p>
        </div>
        <div className="rounded-lg border bg-card p-4">
          <p className="text-xs uppercase tracking-wide text-muted-foreground">
            Absences à justifier
          </p>
          <p className="mt-1 text-2xl font-semibold">
            {
              (data?.absences ?? []).filter(
                (row) => !row.justificationStatus || row.justificationStatus === 'REJECTED',
              ).length
            }
          </p>
          <p className="text-xs text-muted-foreground">Sans justificatif en attente ou accepté</p>
        </div>
      </section>

      <section className="space-y-3">
        <h3 className="font-semibold">Taux d’absence par module</h3>
        <div className="overflow-x-auto rounded-lg border bg-card">
          <table className="min-w-full divide-y text-sm">
            <thead className="bg-muted/40 text-left text-xs uppercase tracking-wide text-muted-foreground">
              <tr>
                <th className="px-4 py-3">Module</th>
                <th className="px-4 py-3">Séances</th>
                <th className="px-4 py-3">Absences</th>
                <th className="px-4 py-3">Justifiées</th>
                <th className="px-4 py-3">Taux</th>
                <th className="px-4 py-3">Seuil</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {(data?.absenceRates ?? []).map((row) => (
                <tr key={row.courseId}>
                  <td className="px-4 py-3 font-medium">
                    {row.courseCode} — {row.courseName}
                  </td>
                  <td className="px-4 py-3">{row.total}</td>
                  <td className="px-4 py-3">{row.absent}</td>
                  <td className="px-4 py-3">{row.justified}</td>
                  <td
                    className={`px-4 py-3 font-semibold ${
                      row.rate > row.threshold ? 'text-destructive' : ''
                    }`}
                  >
                    {row.rate} %
                  </td>
                  <td className="px-4 py-3">{row.threshold} %</td>
                </tr>
              ))}
              {(data?.absenceRates.length ?? 0) === 0 ? (
                <tr>
                  <td className="px-4 py-6 text-center text-muted-foreground" colSpan={6}>
                    Aucune absence enregistrée.
                  </td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </div>
        <p className="text-xs text-muted-foreground">
          Le taux d’absence correspond aux absences non justifiées divisées par les séances
          enregistrées. Un justificatif accepté est exclu du taux ; un justificatif en attente ou
          refusé reste compté.
        </p>
      </section>

      <section className="space-y-3">
        <h3 className="font-semibold">Mes absences et justificatifs</h3>
        <div className="space-y-3">
          {(data?.absences ?? []).map((row) => {
            const canSubmit = !row.justificationStatus || row.justificationStatus === 'REJECTED';
            const pending = row.justificationStatus === 'PENDING';
            return (
              <article key={row.attendanceId} className="space-y-3 rounded-lg border bg-card p-4">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <p className="font-medium">
                      {row.courseCode} — {row.courseName}
                    </p>
                    <p className="text-sm text-muted-foreground">
                      {formatDateTime(row.startsAt)} · {row.sessionType}
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2 text-xs">
                    <span className="rounded-full border border-red-200 bg-red-50 px-2 py-0.5 text-red-700">
                      Absent
                    </span>
                    <span className="rounded-full border bg-muted/40 px-2 py-0.5">
                      {pending
                        ? 'Justificatif en attente'
                        : row.justificationStatus
                          ? JUSTIFICATION_STATUS_LABELS[row.justificationStatus]
                          : 'Non justifiée'}
                    </span>
                  </div>
                </div>

                {row.justificationSubmittedAt ? (
                  <p className="text-xs text-muted-foreground">
                    Déposé le {formatDateTime(row.justificationSubmittedAt)}
                  </p>
                ) : null}

                {row.justificationStatus === 'REJECTED' && row.justificationReason ? (
                  <p className="rounded-md bg-destructive/5 p-2 text-sm text-destructive">
                    Motif du refus : {row.justificationReason}
                  </p>
                ) : null}

                {canSubmit ? (
                  <div className="flex flex-wrap items-end gap-2 border-t pt-3">
                    <div className="space-y-1">
                      <label
                        className="text-xs font-medium text-muted-foreground"
                        htmlFor={`justification-${row.attendanceId}`}
                      >
                        Justificatif (PDF ou photo)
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
                      Déposer
                    </Button>
                  </div>
                ) : null}
              </article>
            );
          })}
          {(data?.absences.length ?? 0) === 0 ? (
            <p className="rounded-lg border bg-card p-6 text-center text-sm text-muted-foreground">
              Aucune absence enregistrée.
            </p>
          ) : null}
        </div>
      </section>
    </div>
  );
}

function TeacherAttendance() {
  const [sessions, setSessions] = useState<TimetableSession[]>([]);
  const [selected, setSelected] = useState<SessionSheet | null>(null);
  const [statuses, setStatuses] = useState<Record<string, AttendanceStatus>>({});
  const [loading, setLoading] = useState(true);
  const [sheetLoading, setSheetLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [qr, setQr] = useState<{
    session: TimetableSession;
    dataUrl: string;
    expiresAt: string;
  } | null>(null);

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
          setError(
            loadError instanceof Error ? loadError.message : 'Impossible de charger vos séances.',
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
      setError(loadError instanceof Error ? loadError.message : 'Impossible d’ouvrir la feuille.');
    } finally {
      setSheetLoading(false);
    }
  }

  async function generateQr(session: TimetableSession) {
    setError(null);
    setSuccess(null);
    try {
      const result = await apiRequest<{ token: string; expiresAt: string }>(
        `/api/sessions/${session.id}/attendance/qr`,
        { method: 'POST' },
      );
      const dataUrl = await QRCode.toDataURL(result.token, { width: 280, margin: 1 });
      setQr({ session, dataUrl, expiresAt: result.expiresAt });
    } catch (qrError) {
      setError(qrError instanceof Error ? qrError.message : 'Impossible de générer le QR code.');
    }
  }

  async function saveSheet() {
    if (!selected) {
      return;
    }
    setSaving(true);
    setError(null);
    setSuccess(null);
    try {
      const records = selected.students.map((student) => ({
        studentId: student.id,
        status: statuses[student.id] ?? 'PRESENT',
      }));
      const updated = await apiRequest<SessionSheet>(
        `/api/sessions/${selected.session.id}/attendance`,
        { method: 'PUT', data: { records } },
      );
      setSelected(updated);
      setSuccess('Feuille de présence enregistrée.');
    } catch (saveError) {
      setError(
        saveError instanceof Error ? saveError.message : 'Impossible d’enregistrer la feuille.',
      );
    } finally {
      setSaving(false);
    }
  }

  if (loading) {
    return <Loading />;
  }

  return (
    <div className="space-y-4">
      <ErrorNotice message={error} />
      <SuccessNotice message={success} />

      {qr ? (
        <section className="flex flex-wrap items-center gap-4 rounded-lg border bg-card p-4">
          <img src={qr.dataUrl} alt="QR code de présence" className="h-48 w-48" />
          <div className="space-y-1 text-sm">
            <p className="font-semibold">
              {qr.session.courseCode} — {qr.session.courseName}
            </p>
            <p className="text-muted-foreground">
              {qr.session.groupName} · valable jusqu’à {formatTime(qr.expiresAt)}
            </p>
            <p className="max-w-sm text-xs text-muted-foreground">
              Les étudiants scannent ce code depuis « Pointage QR ». Le code expire après deux
              minutes.
            </p>
            <Button type="button" size="sm" variant="outline" onClick={() => setQr(null)}>
              Fermer
            </Button>
          </div>
        </section>
      ) : null}

      <div className="grid gap-4 lg:grid-cols-[1fr_1.4fr]">
        <section className="space-y-3">
          <h3 className="font-semibold">Mes séances</h3>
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
                      {session.courseName} · {session.groupName} · Salle {session.roomName}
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
                          ? 'Ouverture…'
                          : canEdit
                            ? 'Saisir la feuille'
                            : 'Séance à venir'}
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => generateQr(session)}
                        disabled={!canEdit}
                      >
                        <QrCode /> QR de présence
                      </Button>
                    </div>
                  </div>
                );
              })}
            </div>
          ))}
          {sessions.length === 0 ? (
            <p className="text-sm text-muted-foreground">Aucune séance sur la période.</p>
          ) : null}
        </section>

        <section className="space-y-3 rounded-lg border bg-card p-4">
          <h3 className="font-semibold">Feuille de présence</h3>
          {!selected ? (
            <p className="text-sm text-muted-foreground">
              Choisissez une séance pour saisir les présences.
            </p>
          ) : (
            <>
              <div className="rounded-md bg-muted/40 p-3 text-sm">
                <p className="font-medium">
                  {selected.session.courseCode} — {selected.session.courseName}
                </p>
                <p className="text-muted-foreground">
                  {formatDateTime(selected.session.startsAt)} · {selected.session.groupName} · Salle{' '}
                  {selected.session.roomName}
                </p>
              </div>
              <div className="overflow-x-auto">
                <table className="min-w-full divide-y text-sm">
                  <thead className="bg-muted/40 text-left text-xs uppercase tracking-wide text-muted-foreground">
                    <tr>
                      <th className="px-3 py-2">Étudiant</th>
                      <th className="px-3 py-2">Statut</th>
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
                            aria-label={`Statut de ${student.firstName} ${student.lastName}`}
                          >
                            {STATUS_OPTIONS.map((status) => (
                              <option key={status} value={status}>
                                {ATTENDANCE_LABELS[status]}
                              </option>
                            ))}
                          </Select>
                        </td>
                      </tr>
                    ))}
                    {selected.students.length === 0 ? (
                      <tr>
                        <td className="px-3 py-6 text-center text-muted-foreground" colSpan={2}>
                          Aucun étudiant affecté à ce groupe.
                        </td>
                      </tr>
                    ) : null}
                  </tbody>
                </table>
              </div>
              <Button
                type="button"
                onClick={saveSheet}
                disabled={saving || selected.students.length === 0}
              >
                {saving ? <Loader2 className="animate-spin" /> : null}
                Enregistrer la feuille
              </Button>
            </>
          )}
        </section>
      </div>
    </div>
  );
}

function StaffAttendance() {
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
          setError(
            loadError instanceof Error
              ? loadError.message
              : 'Impossible de charger les statistiques.',
          );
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
  }, [groupId, courseId, from, to]);

  const groups = departments.flatMap((entry) => entry.groups);

  return (
    <div className="space-y-4">
      <ErrorNotice message={error} />
      <div className="flex flex-wrap items-end gap-3 rounded-lg border bg-card p-3">
        <div className="min-w-48 space-y-1">
          <label className="text-xs font-medium text-muted-foreground" htmlFor="stats-group">
            Groupe
          </label>
          <Select
            id="stats-group"
            value={groupId}
            onChange={(event) => setGroupId(event.target.value)}
          >
            <option value="">Tous</option>
            {groups.map((entry) => (
              <option key={entry.id} value={entry.id}>
                {entry.name}
              </option>
            ))}
          </Select>
        </div>
        <div className="min-w-48 space-y-1">
          <label className="text-xs font-medium text-muted-foreground" htmlFor="stats-course">
            Cours
          </label>
          <Select
            id="stats-course"
            value={courseId}
            onChange={(event) => setCourseId(event.target.value)}
          >
            <option value="">Tous</option>
            {courses.map((entry) => (
              <option key={entry.id} value={entry.id}>
                {entry.code} — {entry.name}
              </option>
            ))}
          </Select>
        </div>
        <div className="space-y-1">
          <label className="text-xs font-medium text-muted-foreground" htmlFor="stats-from">
            Du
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
            Au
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
            <thead className="bg-muted/40 text-left text-xs uppercase tracking-wide text-muted-foreground">
              <tr>
                <th className="px-4 py-3">Étudiant</th>
                <th className="px-4 py-3">Groupe</th>
                <th className="px-4 py-3">Cours</th>
                <th className="px-4 py-3">Total</th>
                <th className="px-4 py-3">Présent</th>
                <th className="px-4 py-3">Retard</th>
                <th className="px-4 py-3">Absent</th>
                <th className="px-4 py-3">Excusé</th>
                <th className="px-4 py-3">Taux</th>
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
                    Aucune donnée pour ces filtres.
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

  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-lg font-semibold">
          {me.role === 'STUDENT'
            ? 'Mes absences'
            : me.role === 'TEACHER'
              ? 'Feuilles de présence'
              : 'Suivi de l’assiduité'}
        </h2>
        <p className="text-sm text-muted-foreground">
          {me.role === 'STUDENT'
            ? 'Vos absences, justificatifs et taux d’absence par module.'
            : me.role === 'TEACHER'
              ? 'Remplissez les feuilles de présence de vos séances.'
              : 'Statistiques d’assiduité de votre périmètre.'}
        </p>
      </div>

      {me.role === 'STUDENT' ? <StudentAttendance /> : null}
      {me.role === 'TEACHER' ? <TeacherAttendance /> : null}
      {me.role === 'CHEF_DE_DEPARTEMENT' || me.role === 'DOYEN' ? <StaffAttendance /> : null}
      {me.role === 'STAFF' ? (
        <p className="rounded-lg border bg-card p-4 text-sm text-muted-foreground">
          Le suivi des présences est réservé aux enseignants, aux Chefs de département et au Doyen.
        </p>
      ) : null}
    </div>
  );
}
