import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Activity, BookOpen, CalendarDays, CheckCircle2, ClipboardCheck, Loader2, Users } from 'lucide-react';
import { apiRequest } from '@/lib/api';
import { useAppContext } from '@/lib/app-context';

type Campaign = { id: string; title: string; status: string; createdAt: string };
type AttendanceStat = {
  total: number;
  present: number;
  late: number;
  absent: number;
  excused: number;
};
type TimetableSession = {
  id: string;
  courseName: string;
  courseCode: string;
  teacherName: string;
  groupName: string;
  roomName: string;
  startsAt: string;
  endsAt: string;
  isPublished: boolean;
  status: string;
};
type WorkloadSummary = {
  totalNeeds: number;
  coveredNeeds: number;
  uncoveredNeeds: number;
  preferencesSubmitted: number;
  teachersWithoutPreferences: number;
  teachersAssigned: number;
};

const emptyWorkload: WorkloadSummary = {
  totalNeeds: 0,
  coveredNeeds: 0,
  uncoveredNeeds: 0,
  preferencesSubmitted: 0,
  teachersWithoutPreferences: 0,
  teachersAssigned: 0,
};

function formatDate(value: string): string {
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? value
    : date.toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
}

function Metric({
  title,
  value,
  detail,
  icon,
}: {
  title: string;
  value: string | number;
  detail: string;
  icon: React.ReactNode;
}) {
  return (
    <section className="rounded-xl border bg-card p-4 shadow-sm">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-sm text-muted-foreground">{title}</p>
          <p className="mt-2 text-2xl font-bold">{value}</p>
          <p className="mt-1 text-xs text-muted-foreground">{detail}</p>
        </div>
        <span className="rounded-lg bg-primary/10 p-2 text-primary">{icon}</span>
      </div>
    </section>
  );
}

const shortcuts = [
  { to: '/app/charge-departement', label: 'Campagnes et charge pédagogique' },
  { to: '/app/emploi-du-temps', label: 'Emploi du temps et salles' },
  { to: '/app/presences', label: 'Suivi des présences' },
  { to: '/app/justificatifs', label: 'Examiner les justificatifs' },
];

export default function DepartmentDashboardPage() {
  const { me } = useAppContext();
  const [workload, setWorkload] = useState<WorkloadSummary>(emptyWorkload);
  const [attendance, setAttendance] = useState<AttendanceStat[]>([]);
  const [sessions, setSessions] = useState<TimetableSession[]>([]);
  const [campaignTitle, setCampaignTitle] = useState('Aucune campagne publiée');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let cancelled = false;
    async function loadDashboard() {
      setLoading(true);
      setError('');
      const from = new Date();
      const to = new Date(from.getTime() + 30 * 24 * 60 * 60 * 1000);
      try {
        const [campaigns, attendanceResult, timetable] = await Promise.all([
          apiRequest<Campaign[]>('/api/workload/campaigns'),
          apiRequest<{ stats: AttendanceStat[] }>('/api/attendance/stats'),
          apiRequest<{ sessions: TimetableSession[] }>(
            `/api/timetable?from=${encodeURIComponent(from.toISOString())}&to=${encodeURIComponent(to.toISOString())}`,
          ),
        ]);
        const campaign = campaigns[0];
        const campaignDashboard = campaign
          ? await apiRequest<{ summary: WorkloadSummary }>(
              `/api/workload/campaigns/${campaign.id}/dashboard`,
            )
          : null;
        if (cancelled) return;
        setAttendance(attendanceResult.stats);
        setSessions(
          timetable.sessions.filter((session) => session.status !== 'CANCELLED'),
        );
        setWorkload(campaignDashboard?.summary ?? emptyWorkload);
        setCampaignTitle(campaign?.title ?? 'Aucune campagne publiée');
      } catch (loadError) {
        if (!cancelled) {
          setError(
            loadError instanceof Error
              ? loadError.message
              : 'Impossible de charger les données du département.',
          );
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    void loadDashboard();
    return () => {
      cancelled = true;
    };
  }, []);

  if (me.role !== 'CHEF_DE_DEPARTEMENT') {
    return <p className="rounded-lg border p-4 text-sm">Cette page est réservée aux Chefs de département.</p>;
  }

  if (loading) {
    return (
      <div className="flex min-h-64 items-center justify-center gap-3 text-muted-foreground">
        <Loader2 className="h-5 w-5 animate-spin" /> Chargement du tableau de bord...
      </div>
    );
  }

  const totalAttendance = attendance.reduce((sum, row) => sum + row.total, 0);
  const presentAttendance = attendance.reduce((sum, row) => sum + row.present + row.late, 0);
  const absentAttendance = attendance.reduce((sum, row) => sum + row.absent, 0);
  const attendanceRate = totalAttendance
    ? Math.round((presentAttendance / totalAttendance) * 100)
    : 0;
  const publishedSessions = sessions.filter((session) => session.isPublished).length;
  const draftSessions = sessions.length - publishedSessions;
  const nextSessions = sessions
    .filter((session) => new Date(session.startsAt).getTime() >= Date.now())
    .sort((a, b) => a.startsAt.localeCompare(b.startsAt))
    .slice(0, 5);

  return (
    <div className="space-y-6">
      <header>
        <p className="text-sm font-medium text-primary">ESPACE N1 · {me.departmentName ?? 'Département'}</p>
        <h1 className="mt-1 text-2xl font-bold tracking-tight">Tableau de bord du département</h1>
        <p className="mt-1 text-sm text-muted-foreground">Indicateurs calculés à partir des données enregistrées de votre département.</p>
      </header>

      {error ? <p role="alert" className="rounded-lg border border-destructive/40 bg-destructive/10 p-3 text-sm text-destructive">{error}</p> : null}

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Metric title="Besoins couverts" value={`${workload.coveredNeeds}/${workload.totalNeeds}`} detail={campaignTitle} icon={<BookOpen className="h-5 w-5" />} />
        <Metric title="Préférences reçues" value={workload.preferencesSubmitted} detail={`${workload.teachersWithoutPreferences} enseignant(s) sans réponse`} icon={<Users className="h-5 w-5" />} />
        <Metric title="Présence enregistrée" value={`${attendanceRate}%`} detail={`${presentAttendance} présence(s) sur ${totalAttendance} pointage(s)`} icon={<Activity className="h-5 w-5" />} />
        <Metric title="Séances sur 30 jours" value={sessions.length} detail={`${publishedSessions} publiée(s) · ${draftSessions} brouillon(s)`} icon={<CalendarDays className="h-5 w-5" />} />
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <section className="rounded-xl border bg-card p-5 shadow-sm">
          <div className="flex items-center gap-2">
            <CalendarDays className="h-5 w-5 text-primary" />
            <h2 className="font-semibold">Prochaines séances</h2>
          </div>
          {nextSessions.length ? (
            <ul className="mt-4 divide-y">
              {nextSessions.map((session) => (
                <li key={session.id} className="py-3 first:pt-0 last:pb-0">
                  <p className="font-medium">{session.courseCode} · {session.courseName}</p>
                  <p className="mt-1 text-sm text-muted-foreground">
                    {formatDate(session.startsAt)} · {session.groupName} · {session.roomName} · {session.teacherName}
                    {!session.isPublished ? ' · Brouillon' : ''}
                  </p>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-4 rounded-md bg-muted p-4 text-sm text-muted-foreground">Aucune séance à venir dans les 30 prochains jours.</p>
          )}
        </section>

        <section className="rounded-xl border bg-card p-5 shadow-sm">
          <div className="flex items-center gap-2">
            <ClipboardCheck className="h-5 w-5 text-primary" />
            <h2 className="font-semibold">Accès rapides</h2>
          </div>
          <nav className="mt-4 grid gap-2 sm:grid-cols-2" aria-label="Gestion du département">
            {shortcuts.map((shortcut) => (
              <Link key={shortcut.to} to={shortcut.to} className="flex items-center justify-between rounded-lg border p-3 text-sm font-medium hover:bg-accent">
                {shortcut.label}<CheckCircle2 className="h-4 w-4 shrink-0 text-primary" />
              </Link>
            ))}
          </nav>
          <p className="mt-4 text-sm text-muted-foreground">
            {absentAttendance} absence(s) étudiante(s) restent enregistrées avant décision sur les justificatifs.
          </p>
        </section>
      </div>
    </div>
  );
}
