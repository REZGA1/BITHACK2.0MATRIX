import { AlertTriangle, BarChart3, Loader2, Search } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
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
    <div className="space-y-4">
      <div>
        <h2 className="flex items-center gap-2 text-lg font-semibold">
          <BarChart3 size={20} /> {t('dashboardAdmin.title')}
        </h2>
        <p className="text-sm text-muted-foreground">
          {data?.scope === 'UNIVERSITY'
            ? t('dashboardAdmin.subtitleUniversity')
            : t('dashboardAdmin.subtitleDepartment')}
        </p>
      </div>

      {error ? <ErrorAlert message={error} /> : null}

      {loading ? (
        <div className="flex justify-center py-16">
          <Loader2 className="animate-spin text-muted-foreground" />
        </div>
      ) : (
        <>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <Stat label={t('dashboardAdmin.students')} value={data?.totals.students ?? 0} />
            <Stat label={t('dashboardAdmin.counters')} value={data?.totals.counters ?? 0} />
            <Stat label={t('dashboardAdmin.absences')} value={data?.totals.countedAbsences ?? 0} />
            <Stat
              label={t('dashboardAdmin.beyond')}
              value={data?.totals.beyondThreshold ?? 0}
              alert
            />
          </div>

          {data?.scope === 'UNIVERSITY' && (data?.departments.length ?? 0) > 0 ? (
            <Card>
              <CardHeader>
                <CardTitle>{t('dashboardAdmin.departments')}</CardTitle>
              </CardHeader>
              <CardContent className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b text-left">
                      <th className="px-2 py-2">{t('dashboardAdmin.department')}</th>
                      <th className="px-2 py-2">{t('dashboardAdmin.students')}</th>
                      <th className="px-2 py-2">{t('dashboardAdmin.absences')}</th>
                      <th className="px-2 py-2">{t('dashboardAdmin.beyond')}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.departments.map((department) => (
                      <tr key={department.id} className="border-b last:border-0">
                        <td className="px-2 py-2 font-medium">{department.name}</td>
                        <td className="px-2 py-2">{department.students}</td>
                        <td className="px-2 py-2">{department.countedAbsences}</td>
                        <td className="px-2 py-2">{department.beyondThreshold}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </CardContent>
            </Card>
          ) : null}

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <AlertTriangle size={17} /> {t('dashboardAdmin.beyondTitle')}
              </CardTitle>
            </CardHeader>
            <CardContent>
              {(data?.beyondThreshold.length ?? 0) === 0 ? (
                <p className="text-sm text-muted-foreground">{t('dashboardAdmin.none')}</p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b text-left">
                        <th className="px-2 py-2">{t('dashboardAdmin.student')}</th>
                        <th className="px-2 py-2">{t('dashboardAdmin.group')}</th>
                        <th className="px-2 py-2">{t('dashboardAdmin.course')}</th>
                        <th className="px-2 py-2">{t('dashboardAdmin.counted')}</th>
                        <th className="px-2 py-2">{t('dashboardAdmin.threshold')}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {data?.beyondThreshold.map((row) => (
                        <tr
                          key={`${row.studentId}-${row.courseId}`}
                          className="border-b last:border-0"
                        >
                          <td className="px-2 py-2 font-medium">{row.studentName}</td>
                          <td className="px-2 py-2">{row.groupName}</td>
                          <td className="px-2 py-2">
                            {row.courseCode} — {row.courseName}
                          </td>
                          <td className="px-2 py-2 font-semibold text-destructive">
                            {row.countedAbsences}
                          </td>
                          <td className="px-2 py-2">{row.threshold}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>{t('dashboardAdmin.countersTitle')}</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1">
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
                <div className="space-y-1">
                  <Label htmlFor="dashboard-search">{t('dashboardAdmin.search')}</Label>
                  <div className="relative">
                    <Search className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
                    <Input
                      id="dashboard-search"
                      className="pl-9"
                      value={search}
                      onChange={(event) => setSearch(event.target.value)}
                      placeholder={t('dashboardAdmin.searchPlaceholder')}
                    />
                  </div>
                </div>
              </div>

              {counters.length === 0 ? (
                <p className="text-sm text-muted-foreground">{t('dashboardAdmin.none')}</p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b text-left">
                        <th className="px-2 py-2">{t('dashboardAdmin.student')}</th>
                        <th className="px-2 py-2">{t('dashboardAdmin.group')}</th>
                        <th className="px-2 py-2">{t('dashboardAdmin.course')}</th>
                        <th className="px-2 py-2">{t('dashboardAdmin.total')}</th>
                        <th className="px-2 py-2">{t('dashboardAdmin.justified')}</th>
                        <th className="px-2 py-2">{t('dashboardAdmin.counted')}</th>
                        <th className="px-2 py-2">{t('dashboardAdmin.threshold')}</th>
                        <th className="px-2 py-2">{t('dashboardAdmin.rate')}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {counters.map((row) => (
                        <tr
                          key={`${row.studentId}-${row.courseId}`}
                          className="border-b last:border-0"
                        >
                          <td className="px-2 py-2 font-medium">{row.studentName}</td>
                          <td className="px-2 py-2">{row.groupName}</td>
                          <td className="px-2 py-2">
                            {row.courseCode} — {row.courseName}
                          </td>
                          <td className="px-2 py-2">{row.total}</td>
                          <td className="px-2 py-2">{row.justified}</td>
                          <td
                            className={`px-2 py-2 ${
                              row.countedAbsences > row.threshold
                                ? 'font-semibold text-destructive'
                                : ''
                            }`}
                          >
                            {row.countedAbsences}
                          </td>
                          <td className="px-2 py-2">{row.threshold}</td>
                          <td className="px-2 py-2">{row.rate}%</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </CardContent>
          </Card>
        </>
      )}
    </div>
  );
}

function Stat({ label, value, alert }: { label: string; value: number; alert?: boolean }) {
  return (
    <div className="rounded-lg border bg-card p-3">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className={`text-2xl font-semibold ${alert && value > 0 ? 'text-destructive' : ''}`}>
        {value}
      </p>
    </div>
  );
}
