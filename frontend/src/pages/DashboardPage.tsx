import { Loader2, Search } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { EmptyState, PageHeader, SectionHeader, Stat, StatGrid } from '@/components/ui/page';
import { ErrorAlert } from '@/components/ui/error-alert';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select } from '@/components/ui/select';
import { useI18n } from '@/i18n/I18nProvider';
import { apiRequest } from '@/lib/api';
import { useAppContext } from '@/lib/app-context';
import type { Role } from '@/lib/types';

type DashboardCounter = {
  studentId: string;
  studentName: string;
  groupId: string;
  groupName: string;
  departmentId: string;
  departmentName: string;
  courseId: string;
  courseCode: string;
  courseName: string;
  total: number;
  absent: number;
  justified: number;
  countedAbsences: number;
  threshold: number;
  countAbsences: boolean;
  rate: number;
};

type BeyondThreshold = Pick<
  DashboardCounter,
  | 'studentId'
  | 'studentName'
  | 'groupName'
  | 'courseId'
  | 'courseCode'
  | 'courseName'
  | 'countedAbsences'
  | 'threshold'
  | 'rate'
>;

type DashboardData = {
  scope: 'DEPARTMENT' | 'UNIVERSITY';
  totals: {
    students: number;
    courses: number;
    counters: number;
    countedAbsences: number;
    beyondThreshold: number;
  };
  departments: Array<{
    id: string;
    name: string;
    students: number;
    countedAbsences: number;
    beyondThreshold: number;
  }>;
  beyondThreshold: BeyondThreshold[];
  counters: DashboardCounter[];
};

const ALLOWED: Role[] = ['CHEF_DE_DEPARTEMENT', 'DOYEN', 'RECTORAT'];

export default function DashboardPage() {
  const { me } = useAppContext();
  const { t } = useI18n();
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [courseId, setCourseId] = useState('');
  const [search, setSearch] = useState('');

  useEffect(() => {
    if (!ALLOWED.includes(me.role)) {
      setLoading(false);
      return;
    }
    let cancelled = false;
    async function load() {
      setLoading(true);
      setError(null);
      try {
        const result = await apiRequest<DashboardData>('/api/dashboard');
        if (!cancelled) {
          setData(result);
        }
      } catch (loadError) {
        if (!cancelled) {
          setError(loadError instanceof Error ? loadError.message : t('dashboardAdmin.loadError'));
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
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [me.role]);

  const courses = useMemo(() => {
    const map = new Map<string, string>();
    for (const counter of data?.counters ?? []) {
      map.set(counter.courseId, `${counter.courseCode} — ${counter.courseName}`);
    }
    return [...map.entries()].sort((a, b) => a[1].localeCompare(b[1]));
  }, [data]);

  const counters = useMemo(() => {
    const term = search.trim().toLowerCase();
    return (data?.counters ?? []).filter((counter) => {
      if (courseId && counter.courseId !== courseId) {
        return false;
      }
      if (!term) {
        return true;
      }
      return (
        counter.studentName.toLowerCase().includes(term) ||
        counter.groupName.toLowerCase().includes(term) ||
        counter.courseCode.toLowerCase().includes(term) ||
        counter.courseName.toLowerCase().includes(term)
      );
    });
  }, [data, courseId, search]);

  if (!ALLOWED.includes(me.role)) {
    return <ErrorAlert message={t('dashboardAdmin.restricted')} />;
  }

  return (
    <div className="space-y-8">
      <PageHeader
        title={t('dashboardAdmin.title')}
        description={
          data?.scope === 'UNIVERSITY'
            ? t('dashboardAdmin.subtitleUniversity')
            : t('dashboardAdmin.subtitleDepartment')
        }
      />

      {error ? <ErrorAlert message={error} /> : null}

      {loading ? (
        <div className="flex justify-center py-16">
          <Loader2 className="animate-spin text-muted-foreground" />
        </div>
      ) : (
        <>
          <StatGrid>
            <Stat label={t('dashboardAdmin.students')} value={data?.totals.students ?? 0} />
            <Stat label={t('dashboardAdmin.counters')} value={data?.totals.counters ?? 0} />
            <Stat label={t('dashboardAdmin.absences')} value={data?.totals.countedAbsences ?? 0} />
            <Stat
              label={t('dashboardAdmin.beyond')}
              value={data?.totals.beyondThreshold ?? 0}
              tone={(data?.totals.beyondThreshold ?? 0) > 0 ? 'danger' : 'default'}
            />
          </StatGrid>

          {data?.scope === 'UNIVERSITY' && (data?.departments.length ?? 0) > 0 ? (
            <section className="space-y-3">
              <SectionHeader title={t('dashboardAdmin.departments')} />
              <div className="table-shell">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>{t('dashboardAdmin.department')}</th>
                      <th className="text-end">{t('dashboardAdmin.students')}</th>
                      <th className="text-end">{t('dashboardAdmin.absences')}</th>
                      <th className="text-end">{t('dashboardAdmin.beyond')}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.departments.map((department) => (
                      <tr key={department.id}>
                        <td className="font-medium">{department.name}</td>
                        <td className="text-end tabular-nums">{department.students}</td>
                        <td className="text-end tabular-nums">{department.countedAbsences}</td>
                        <td className="text-end tabular-nums">{department.beyondThreshold}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          ) : null}

          <section className="space-y-3">
            <SectionHeader title={t('dashboardAdmin.beyondTitle')} />
            {(data?.beyondThreshold.length ?? 0) === 0 ? (
              <EmptyState title={t('dashboardAdmin.none')} />
            ) : (
              <div className="table-shell">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>{t('dashboardAdmin.student')}</th>
                      <th>{t('dashboardAdmin.group')}</th>
                      <th>{t('dashboardAdmin.course')}</th>
                      <th className="text-end">{t('dashboardAdmin.counted')}</th>
                      <th className="text-end">{t('dashboardAdmin.threshold')}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data?.beyondThreshold.map((row) => (
                      <tr key={`${row.studentId}-${row.courseId}`}>
                        <td className="font-medium">{row.studentName}</td>
                        <td className="text-muted-foreground">{row.groupName}</td>
                        <td>
                          {row.courseCode} — {row.courseName}
                        </td>
                        <td className="text-end font-semibold tabular-nums text-destructive">
                          {row.countedAbsences}
                        </td>
                        <td className="text-end tabular-nums text-muted-foreground">
                          {row.threshold}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          <section className="space-y-3">
            <SectionHeader title={t('dashboardAdmin.countersTitle')} />
            <div className="grid gap-4 rounded-xl border bg-card p-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="dashboard-course">{t('dashboardAdmin.course')}</Label>
                <Select
                  id="dashboard-course"
                  value={courseId}
                  onChange={(event) => setCourseId(event.target.value)}
                >
                  <option value="">{t('dashboardAdmin.allCourses')}</option>
                  {courses.map(([id, label]) => (
                    <option key={id} value={id}>
                      {label}
                    </option>
                  ))}
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="dashboard-search">{t('dashboardAdmin.search')}</Label>
                <div className="relative">
                  <Search className="pointer-events-none absolute start-3 top-3 h-4 w-4 text-muted-foreground" />
                  <Input
                    id="dashboard-search"
                    className="ps-9"
                    value={search}
                    onChange={(event) => setSearch(event.target.value)}
                    placeholder={t('dashboardAdmin.searchPlaceholder')}
                  />
                </div>
              </div>
            </div>

            {counters.length === 0 ? (
              <EmptyState title={t('dashboardAdmin.none')} />
            ) : (
              <div className="table-shell">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>{t('dashboardAdmin.student')}</th>
                      <th>{t('dashboardAdmin.group')}</th>
                      <th>{t('dashboardAdmin.course')}</th>
                      <th className="text-end">{t('dashboardAdmin.total')}</th>
                      <th className="text-end">{t('dashboardAdmin.justified')}</th>
                      <th className="text-end">{t('dashboardAdmin.counted')}</th>
                      <th className="text-end">{t('dashboardAdmin.threshold')}</th>
                      <th className="text-end">{t('dashboardAdmin.rate')}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {counters.map((row) => (
                      <tr key={`${row.studentId}-${row.courseId}`}>
                        <td className="font-medium">{row.studentName}</td>
                        <td className="text-muted-foreground">{row.groupName}</td>
                        <td>
                          {row.courseCode} — {row.courseName}
                        </td>
                        <td className="text-end tabular-nums">{row.total}</td>
                        <td className="text-end tabular-nums">{row.justified}</td>
                        <td
                          className={`text-end tabular-nums ${
                            row.countedAbsences > row.threshold
                              ? 'font-semibold text-destructive'
                              : ''
                          }`}
                        >
                          {row.countedAbsences}
                        </td>
                        <td className="text-end tabular-nums text-muted-foreground">
                          {row.threshold}
                        </td>
                        <td className="text-end tabular-nums">{row.rate}%</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </>
      )}
    </div>
  );
}
