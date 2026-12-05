import { useEffect, useState, type FormEvent } from 'react';
import { AlertCircle, CalendarClock, Loader2, Plus, RefreshCw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { apiRequest } from '@/lib/api';

type Teacher = { id: string; name?: string };
type Session = { id: string; courseName: string; groupName: string; startsAt: string };
type Absence = {
  id: string; teacherName: string; startsAt: string; endsAt: string; reason: string;
  substituteTeacherName?: string | null; impactedSessions: Session[];
};

function rows<T>(value: unknown, key: string): T[] {
  if (!value || typeof value !== 'object') return [];
  const result = (value as Record<string, unknown>)[key];
  return Array.isArray(result) ? result as T[] : [];
}

export default function TeacherAbsencesPage() {
  const [teachers, setTeachers] = useState<Teacher[]>([]);
  const [absences, setAbsences] = useState<Absence[]>([]);
  const [teacherId, setTeacherId] = useState('');
  const [substituteTeacherId, setSubstituteTeacherId] = useState('');
  const [startsAt, setStartsAt] = useState('');
  const [endsAt, setEndsAt] = useState('');
  const [reason, setReason] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  async function refresh() {
    setLoading(true);
    setError('');
    try {
      const [teacherResponse, absenceResponse] = await Promise.all([
        apiRequest<unknown>('/api/workload/teachers'),
        apiRequest<unknown>('/api/teacher-absences'),
      ]);
      const teacherList = rows<Teacher>(teacherResponse, 'teachers');
      setTeachers(teacherList);
      setAbsences(rows<Absence>(absenceResponse, 'absences'));
      setTeacherId((current) => current || teacherList[0]?.id || '');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Chargement impossible.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { void refresh(); }, []);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setError('');
    setNotice('');
    try {
      await apiRequest('/api/teacher-absences', {
        method: 'POST',
        data: {
          teacherId,
          startsAt: new Date(startsAt).toISOString(),
          endsAt: new Date(endsAt).toISOString(),
          reason,
          substituteTeacherId: substituteTeacherId || null,
        },
      });
      setNotice('Absence enregistrée.');
      setReason('');
      setSubstituteTeacherId('');
      await refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Enregistrement impossible.');
    } finally {
      setSaving(false);
    }
  }

  return <main className="mx-auto max-w-6xl space-y-6 p-4 sm:p-6">
    <header className="flex items-center justify-between gap-3">
      <div><p className="text-sm font-semibold text-primary">Gestion du département</p><h1 className="text-2xl font-bold">Absences des enseignants</h1></div>
      <Button type="button" variant="outline" onClick={() => void refresh()} disabled={loading}><RefreshCw className={loading ? 'animate-spin' : ''} />Actualiser</Button>
    </header>
    {error && <p role="alert" className="rounded-md border border-destructive/30 p-3 text-sm text-destructive"><AlertCircle className="mr-2 inline size-4" />{error}</p>}
    {notice && <p role="status" className="text-sm text-emerald-700">{notice}</p>}
    <Card><CardHeader><CardTitle className="flex items-center gap-2"><Plus className="size-5" />Enregistrer une absence</CardTitle></CardHeader><CardContent>
      <form className="grid gap-4 sm:grid-cols-2" onSubmit={submit}>
        <label className="space-y-1 text-sm">Enseignant<select className="h-10 w-full rounded-md border bg-background px-3" value={teacherId} onChange={(event) => setTeacherId(event.target.value)} required>{teachers.map((teacher) => <option key={teacher.id} value={teacher.id}>{teacher.name ?? teacher.id}</option>)}</select></label>
        <label className="space-y-1 text-sm">Remplaçant (facultatif)<select className="h-10 w-full rounded-md border bg-background px-3" value={substituteTeacherId} onChange={(event) => setSubstituteTeacherId(event.target.value)}><option value="">Aucun</option>{teachers.filter((teacher) => teacher.id !== teacherId).map((teacher) => <option key={teacher.id} value={teacher.id}>{teacher.name ?? teacher.id}</option>)}</select></label>
        <label className="space-y-1 text-sm">Début<Input type="datetime-local" value={startsAt} onChange={(event) => setStartsAt(event.target.value)} required /></label>
        <label className="space-y-1 text-sm">Fin<Input type="datetime-local" value={endsAt} onChange={(event) => setEndsAt(event.target.value)} required /></label>
        <label className="space-y-1 text-sm sm:col-span-2">Motif<Input value={reason} onChange={(event) => setReason(event.target.value)} maxLength={1000} required /></label>
        <div className="sm:col-span-2"><Button type="submit" disabled={saving || !teacherId || !startsAt || !endsAt}>{saving ? <Loader2 className="animate-spin" /> : <CalendarClock />}Enregistrer</Button></div>
      </form>
    </CardContent></Card>
    <section className="space-y-3" aria-label="Absences enregistrées"><h2 className="text-lg font-semibold">Historique</h2>
      {loading ? <p className="text-sm text-muted-foreground">Chargement…</p> : absences.length === 0 ? <p className="rounded-md border p-5 text-sm text-muted-foreground">Aucune absence enregistrée.</p> : absences.map((absence) => <Card key={absence.id}><CardContent className="space-y-2 p-4">
        <div className="flex flex-wrap justify-between gap-2"><strong>{absence.teacherName}</strong><span className="text-sm text-muted-foreground">{new Date(absence.startsAt).toLocaleString()} – {new Date(absence.endsAt).toLocaleString()}</span></div>
        <p className="text-sm">{absence.reason}</p><p className="text-sm">Remplaçant : {absence.substituteTeacherName ?? 'non désigné'} · {absence.impactedSessions.length} séance(s) concernée(s)</p>
        {absence.impactedSessions.map((session) => <p className="text-xs text-muted-foreground" key={session.id}>{session.courseName} · {session.groupName} · {new Date(session.startsAt).toLocaleString()}</p>)}
      </CardContent></Card>)}
    </section>
  </main>;
}
