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

type TeacherAbsenceSummary = {
  teacherAbsences: {
    totals: { declared: number; presumed: number; confirmed: number; toReplace: number };
    byTeacher: Array<{
      teacherId: string;
      teacherName: string;
      count: number;
      confirmed: number;
      toReplace: number;
    }>;
    byCourse: Array<{
      courseId: string;
      courseCode: string;
      courseName: string;
      count: number;
      toReplace: number;
    }>;
    rows: Array<{
      id: string;
      teacherName: string;
      courseCode: string;
      courseName: string;
      groupName: string;
      status: string;
      origin: string;
      sessionStatus: string;
      sessionStartsAt: string;
      toReplace: boolean;
    }>;
  };
  charges: {
    campaigns: Array<{
      id: string;
      departmentName: string;
      semester: string;
      label: string | null;
      status: string;
      permanentTeachers: number;
      submitted: number;
      submissionRate: number;
      expectedTotal: number;
      coveredTotal: number;
      uncovered: number;
    }>;
    teachers: number;
    underloaded: number;
    overloaded: number;
  };
  rooms: {
    weekStart: string;
    averageRate: number;
    rows: Array<{
      id: string;
      name: string;
      type: string;
      status: string;
      capacity: number | null;
      departmentName: string | null;
      occupancyRate: number;
      occupiedSlots: number;
      totalSlots: number;
    }>;
  };
};

type DashboardData = TeacherAbsenceSummary & {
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
            <SectionHeader title={t('dashboardAdmin.teachingTitle')} />
            <StatGrid>
              <Stat
                label={t('dashboardAdmin.declared')}
                value={data?.teacherAbsences.totals.declared ?? 0}
              />
              <Stat
                label={t('dashboardAdmin.presumed')}
                value={data?.teacherAbsences.totals.presumed ?? 0}
                tone={(data?.teacherAbsences.totals.presumed ?? 0) > 0 ? 'warning' : 'default'}
              />
              <Stat
                label={t('dashboardAdmin.confirmed')}
                value={data?.teacherAbsences.totals.confirmed ?? 0}
              />
              <Stat
                label={t('dashboardAdmin.toReplace')}
                value={data?.teacherAbsences.totals.toReplace ?? 0}
                tone={(data?.teacherAbsences.totals.toReplace ?? 0) > 0 ? 'danger' : 'default'}
              />
            </StatGrid>
            {(data?.teacherAbsences.byTeacher.length ?? 0) === 0 ? (
              <EmptyState title={t('dashboardAdmin.noTeacherAbsence')} />
            ) : (
              <div className="grid gap-4 lg:grid-cols-2">
                <div className="table-shell">
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th>{t('dashboardAdmin.teacherColumn')}</th>
                        <th className="text-end">{t('dashboardAdmin.absences')}</th>
                        <th className="text-end">{t('dashboardAdmin.confirmed')}</th>
                        <th className="text-end">{t('dashboardAdmin.toReplace')}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {data?.teacherAbsences.byTeacher.map((row) => (
                        <tr key={row.teacherId}>
                          <td className="font-medium">{row.teacherName}</td>
                          <td className="text-end tabular-nums">{row.count}</td>
                          <td className="text-end tabular-nums">{row.confirmed}</td>
                          <td className="text-end tabular-nums">{row.toReplace}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <div className="table-shell">
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th>{t('dashboardAdmin.course')}</th>
                        <th className="text-end">{t('dashboardAdmin.absences')}</th>
                        <th className="text-end">{t('dashboardAdmin.toReplace')}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {data?.teacherAbsences.byCourse.map((row) => (
                        <tr key={row.courseId}>
                          <td className="font-medium">
                            {row.courseCode} — {row.courseName}
                          </td>
                          <td className="text-end tabular-nums">{row.count}</td>
                          <td className="text-end tabular-nums">{row.toReplace}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </section>

          <section className="space-y-3">
            <SectionHeader title={t('dashboardAdmin.chargesTitle')} />
            <StatGrid>
              <Stat label={t('dashboardAdmin.teacherColumn')} value={data?.charges.teachers ?? 0} />
              <Stat label={t('dashboardAdmin.underload')} value={data?.charges.underloaded ?? 0} />
              <Stat
                label={t('dashboardAdmin.overload')}
                value={data?.charges.overloaded ?? 0}
                tone={(data?.charges.overloaded ?? 0) > 0 ? 'warning' : 'default'}
              />
              <Stat
                label={t('dashboardAdmin.campaign')}
                value={data?.charges.campaigns.length ?? 0}
              />
            </StatGrid>
            {(data?.charges.campaigns.length ?? 0) === 0 ? (
              <EmptyState title={t('dashboardAdmin.noCampaign')} />
            ) : (
              <div className="table-shell">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>{t('dashboardAdmin.campaign')}</th>
                      <th>{t('dashboardAdmin.department')}</th>
                      <th className="text-end">{t('dashboardAdmin.submissionRate')}</th>
                      <th className="text-end">{t('dashboardAdmin.coverage')}</th>
                      <th className="text-end">{t('teachingAdmin.uncovered')}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data?.charges.campaigns.map((row) => (
                      <tr key={row.id}>
                        <td className="font-medium">
                          {row.label ?? row.semester} · {row.semester}
                        </td>
                        <td className="text-muted-foreground">{row.departmentName}</td>
                        <td className="text-end tabular-nums">{row.submissionRate}%</td>
                        <td className="text-end tabular-nums">
                          {row.coveredTotal}/{row.expectedTotal}
                        </td>
                        <td
                          className={`text-end tabular-nums ${
                            row.uncovered > 0 ? 'font-semibold text-destructive' : ''
                          }`}
                        >
                          {row.uncovered}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          <section className="space-y-3">
            <SectionHeader
              title={t('dashboardAdmin.roomsTitle')}
              description={
                data
                  ? t('dashboardAdmin.weekOf', {
                      date: new Date(data.rooms.weekStart).toLocaleDateString('fr-FR'),
                    })
                  : undefined
              }
            />
            <StatGrid>
              <Stat
                label={t('dashboardAdmin.roomsAverage')}
                value={`${data?.rooms.averageRate ?? 0}%`}
              />
              <Stat label={t('dashboardAdmin.roomColumn')} value={data?.rooms.rows.length ?? 0} />
              <Stat
                label={t('dashboardAdmin.occupancyRate')}
                value={`${Math.max(0, ...(data?.rooms.rows.map((row) => row.occupancyRate) ?? [0]))}%`}
              />
              <Stat
                label={t('dashboardAdmin.toReplace')}
                value={data?.teacherAbsences.totals.toReplace ?? 0}
              />
            </StatGrid>
            {(data?.rooms.rows.length ?? 0) === 0 ? (
              <EmptyState title={t('dashboardAdmin.noRoom')} />
            ) : (
              <div className="table-shell">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>{t('dashboardAdmin.roomColumn')}</th>
                      <th>{t('common.type')}</th>
                      <th className="text-end">{t('rooms.capacity')}</th>
                      <th className="text-end">{t('editions.occupiedSlots')}</th>
                      <th className="text-end">{t('editions.totalSlots')}</th>
                      <th className="text-end">{t('dashboardAdmin.occupancyRate')}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data?.rooms.rows.map((row) => (
                      <tr key={row.id}>
                        <td className="font-medium">{row.name}</td>
                        <td>{row.type}</td>
                        <td className="text-end tabular-nums">{row.capacity ?? '—'}</td>
                        <td className="text-end tabular-nums">{row.occupiedSlots}</td>
                        <td className="text-end tabular-nums">{row.totalSlots}</td>
                        <td className="text-end tabular-nums">{row.occupancyRate}%</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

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
