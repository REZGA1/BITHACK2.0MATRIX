import { Loader2, Lock } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Select } from '@/components/ui/select';
import { useI18n } from '@/i18n/I18nProvider';
import { apiRequest } from '@/lib/api';
import { useAppContext } from '@/lib/app-context';
import { formatShortDate } from '@/lib/format';
import type { Department, Grade } from '@/lib/types';

function ReadOnlyBanner() {
  const { t } = useI18n();
  return (
    <div className="flex items-start gap-2 rounded-md border border-primary/20 bg-secondary p-3 text-sm text-secondary-foreground">
      <Lock size={16} className="mt-0.5 shrink-0" />
      <p>{t('grades.readOnly')}</p>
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

function StudentGrades() {
  const { t } = useI18n();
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
          setError(loadError instanceof Error ? loadError.message : t('grades.loadError'));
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
          <thead className="bg-muted/40 text-start text-xs uppercase tracking-wide text-muted-foreground">
            <tr>
              <th className="px-4 py-3">{t('grades.course')}</th>
              <th className="px-4 py-3 text-center">{t('grades.grade20')}</th>
              <th className="px-4 py-3 text-center">{t('grades.coefficient')}</th>
              <th className="px-4 py-3 text-center">{t('grades.credits')}</th>
              <th className="px-4 py-3">{t('grades.semester')}</th>
              <th className="px-4 py-3">{t('grades.year')}</th>
              <th className="px-4 py-3">{t('grades.importedOn')}</th>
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
                <td className="px-4 py-3 text-center font-semibold tabular-nums">
                  {grade.grade.toFixed(2)}
                </td>
                <td className="px-4 py-3 text-center tabular-nums">{grade.coefficient}</td>
                <td className="px-4 py-3 text-center tabular-nums">{grade.credits}</td>
                <td className="px-4 py-3">{grade.semester}</td>
                <td className="px-4 py-3">{grade.academicYear}</td>
                <td className="px-4 py-3 text-muted-foreground">
                  {formatShortDate(grade.syncedAt)}
                </td>
              </tr>
            ))}
            {grades.length === 0 ? (
              <tr>
                <td className="px-4 py-8 text-center text-muted-foreground" colSpan={7}>
                  {t('grades.noGrades')}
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
  const { t } = useI18n();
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
          setError(loadError instanceof Error ? loadError.message : t('grades.loadResultsError'));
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
  }, [groupId, t]);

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
            {t('grades.group')}
          </label>
          <Select
            id="grades-group"
            value={groupId}
            onChange={(event) => setGroupId(event.target.value)}
          >
            <option value="">{t('grades.allGroups')}</option>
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
            <thead className="bg-muted/40 text-start text-xs uppercase tracking-wide text-muted-foreground">
              <tr>
                <th className="px-4 py-3">{t('grades.student')}</th>
                <th className="px-4 py-3">{t('grades.group')}</th>
                <th className="px-4 py-3">{t('grades.course')}</th>
                <th className="px-4 py-3 text-center">{t('grades.grade20')}</th>
                <th className="px-4 py-3 text-center">{t('grades.coefficient')}</th>
                <th className="px-4 py-3 text-center">{t('grades.credits')}</th>
                <th className="px-4 py-3">{t('grades.semester')}</th>
                <th className="px-4 py-3">{t('grades.year')}</th>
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
                  <td className="px-4 py-3 text-center font-semibold tabular-nums">
                    {grade.grade.toFixed(2)}
                  </td>
                  <td className="px-4 py-3 text-center tabular-nums">{grade.coefficient}</td>
                  <td className="px-4 py-3 text-center tabular-nums">{grade.credits}</td>
                  <td className="px-4 py-3">{grade.semester}</td>
                  <td className="px-4 py-3">{grade.academicYear}</td>
                </tr>
              ))}
              {grades.length === 0 ? (
                <tr>
                  <td className="px-4 py-8 text-center text-muted-foreground" colSpan={8}>
                    {t('grades.noResults')}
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
  const { t } = useI18n();

  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-lg font-semibold">
          {me.role === 'STUDENT' ? t('grades.titleStudent') : t('grades.titleAdmin')}
        </h2>
        <p className="text-sm text-muted-foreground">
          {me.role === 'STUDENT' ? t('grades.subtitleStudent') : t('grades.subtitleAdmin')}
        </p>
      </div>

      {me.role === 'STUDENT' ? <StudentGrades /> : null}
      {me.role === 'CHEF_DE_DEPARTEMENT' || me.role === 'DOYEN' ? <StaffGrades /> : null}
      {me.role === 'TEACHER' || me.role === 'STAFF' ? (
        <div className="rounded-lg border bg-card p-4 text-sm text-muted-foreground">
          {t('grades.restricted')}
        </div>
      ) : null}
    </div>
  );
}
