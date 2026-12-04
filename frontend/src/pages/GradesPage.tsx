import { Loader2, Lock } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Select } from '@/components/ui/select';
import { apiRequest } from '@/lib/api';
import { useAppContext } from '@/lib/app-context';
import type { Department, Grade } from '@/lib/types';

function ReadOnlyBanner() {
  return (
    <div className="flex items-start gap-2 rounded-md border border-slate-200 bg-slate-50 p-3 text-sm text-slate-700">
      <Lock size={16} className="mt-0.5 shrink-0" />
      <p>
        Données importées de <strong>PROGRES</strong> — lecture seule. Ce module ne permet aucune
        saisie ni modification de notes. Toute correction doit être effectuée sur le système
        national.
      </p>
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

function StudentGrades() {
  const [grades, setGrades] = useState<Grade[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    async function load() {
      setLoading(true);
      setError(null);
      try {
        const result = await apiRequest<{ grades: Grade[] }>('/api/grades/me');
        if (!cancelled) {
          setGrades(result.grades);
        }
      } catch (loadError) {
        if (!cancelled) {
          setError(
            loadError instanceof Error ? loadError.message : 'Impossible de charger vos notes.',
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

  if (loading) {
    return <Loading />;
  }

  return (
    <div className="space-y-4">
      <ReadOnlyBanner />
      {error ? (
        <div
          role="alert"
          className="rounded-md border border-destructive/50 bg-destructive/10 p-3 text-sm text-destructive"
        >
          {error}
        </div>
      ) : null}
      <div className="overflow-x-auto rounded-lg border bg-card">
        <table className="min-w-full divide-y text-sm">
          <thead className="bg-muted/40 text-left text-xs uppercase tracking-wide text-muted-foreground">
            <tr>
              <th className="px-4 py-3">Cours</th>
              <th className="px-4 py-3">Note / 20</th>
              <th className="px-4 py-3">Crédits</th>
              <th className="px-4 py-3">Semestre</th>
              <th className="px-4 py-3">Année</th>
              <th className="px-4 py-3">Importée le</th>
            </tr>
          </thead>
          <tbody className="divide-y">
            {grades.map((grade) => (
              <tr key={grade.id}>
                <td className="px-4 py-3">
                  <p className="font-medium">
                    {grade.courseCode} — {grade.courseName}
                  </p>
                </td>
                <td className="px-4 py-3 font-semibold">{grade.grade.toFixed(2)}</td>
                <td className="px-4 py-3">{grade.credits}</td>
                <td className="px-4 py-3">{grade.semester}</td>
                <td className="px-4 py-3">{grade.academicYear}</td>
                <td className="px-4 py-3 text-muted-foreground">
                  {new Date(grade.syncedAt).toLocaleDateString('fr-FR')}
                </td>
              </tr>
            ))}
            {grades.length === 0 ? (
              <tr>
                <td className="px-4 py-8 text-center text-muted-foreground" colSpan={6}>
                  Aucune note disponible dans le miroir PROGRES.
                </td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function StaffGrades() {
  const [grades, setGrades] = useState<Grade[]>([]);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [groupId, setGroupId] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    async function loadDepartments() {
      try {
        const result = await apiRequest<{ departments: Department[] }>('/api/departments');
        if (!cancelled) {
          setDepartments(result.departments);
        }
      } catch {
        // The grades request below will surface the actual error.
      }
    }

    void loadDepartments();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    let cancelled = false;

    async function load() {
      setLoading(true);
      setError(null);
      try {
        const params = new URLSearchParams();
        if (groupId) {
          params.set('groupId', groupId);
        }
        const result = await apiRequest<{ grades: Grade[] }>(
          `/api/grades${params.size > 0 ? `?${params.toString()}` : ''}`,
        );
        if (!cancelled) {
          setGrades(result.grades);
        }
      } catch (loadError) {
        if (!cancelled) {
          setError(
            loadError instanceof Error ? loadError.message : 'Impossible de charger les résultats.',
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
  }, [groupId]);

  const groups = departments.flatMap((entry) => entry.groups);

  return (
    <div className="space-y-4">
      <ReadOnlyBanner />
      {error ? (
        <div
          role="alert"
          className="rounded-md border border-destructive/50 bg-destructive/10 p-3 text-sm text-destructive"
        >
          {error}
        </div>
      ) : null}
      <div className="flex flex-wrap items-end gap-3 rounded-lg border bg-card p-3">
        <div className="min-w-56 space-y-1">
          <label className="text-xs font-medium text-muted-foreground" htmlFor="grades-group">
            Groupe
          </label>
          <Select
            id="grades-group"
            value={groupId}
            onChange={(event) => setGroupId(event.target.value)}
          >
            <option value="">Tous les groupes</option>
            {groups.map((entry) => (
              <option key={entry.id} value={entry.id}>
                {entry.name}
              </option>
            ))}
          </Select>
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
                <th className="px-4 py-3">Note / 20</th>
                <th className="px-4 py-3">Crédits</th>
                <th className="px-4 py-3">Semestre</th>
                <th className="px-4 py-3">Année</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {grades.map((grade) => (
                <tr key={grade.id}>
                  <td className="px-4 py-3 font-medium">{grade.studentName}</td>
                  <td className="px-4 py-3">{grade.groupName ?? '—'}</td>
                  <td className="px-4 py-3">
                    {grade.courseCode} — {grade.courseName}
                  </td>
                  <td className="px-4 py-3 font-semibold">{grade.grade.toFixed(2)}</td>
                  <td className="px-4 py-3">{grade.credits}</td>
                  <td className="px-4 py-3">{grade.semester}</td>
                  <td className="px-4 py-3">{grade.academicYear}</td>
                </tr>
              ))}
              {grades.length === 0 ? (
                <tr>
                  <td className="px-4 py-8 text-center text-muted-foreground" colSpan={7}>
                    Aucune note disponible pour ces filtres.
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

export default function GradesPage() {
  const { me } = useAppContext();

  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-lg font-semibold">
          {me.role === 'STUDENT' ? 'Mes notes PROGRES' : 'Résultats PROGRES'}
        </h2>
        <p className="text-sm text-muted-foreground">
          {me.role === 'STUDENT'
            ? 'Vos résultats officiels, importés en lecture seule.'
            : 'Consultation des résultats officiels de votre périmètre.'}
        </p>
      </div>

      {me.role === 'STUDENT' ? <StudentGrades /> : null}
      {me.role === 'CHEF_DE_DEPARTEMENT' || me.role === 'DOYEN' ? <StaffGrades /> : null}
      {me.role === 'TEACHER' || me.role === 'STAFF' ? (
        <div className="rounded-lg border bg-card p-4 text-sm text-muted-foreground">
          La consultation des résultats est réservée aux étudiants, aux Chefs de département et au
          Doyen.
        </div>
      ) : null}
    </div>
  );
}
