import { Download, FileText, Loader2, RefreshCw } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select } from '@/components/ui/select';
import { useI18n } from '@/i18n/I18nProvider';
import type { TranslationKey } from '@/i18n/translations';
import { apiDownload, apiRequest } from '@/lib/api';
import { formatDate } from '@/lib/format';
import type { Semester, SessionType } from '@/lib/types';

type WorkloadCounts = { lecture: number; tutorial: number; practical: number };

type WorkloadDepartment = {
  departmentId: string;
  departmentName: string;
  tdWeight: number | null;
  tpWeight: number | null;
  counts: WorkloadCounts;
  hours: number | null;
  configured: boolean;
};

type Workload = {
  teacherId: string;
  teacherStatus: 'PERMANENT' | 'VACATAIRE';
  grade: string | null;
  counts: WorkloadCounts;
  departments: WorkloadDepartment[];
  totalHours: number | null;
  referenceHours: number | null;
  difference: number | null;
  status: 'UNDERLOAD' | 'OVERLOAD' | 'BALANCED' | 'UNKNOWN';
  configured: boolean;
  formula: string;
};

type Campaign = {
  id: string;
  departmentId: string;
  departmentName: string;
  semester: Semester;
  label: string | null;
  opensAt: string;
  closesAt: string;
  status: 'DRAFT' | 'OPEN' | 'CLOSED';
  canSubmit: boolean;
  locked: boolean;
  isPermanent: boolean;
  hasSubmitted: boolean;
  submittedAt: string | null;
};

type Assignment = {
  id: string;
  courseCode: string;
  courseName: string;
  groupName: string;
  departmentName: string;
  sessionType: SessionType;
  origin: 'PREFERENCE' | 'DIRECT';
  status: 'PROPOSED' | 'VALIDATED' | 'REJECTED';
  createdAt: string;
};

type Overview = {
  campaigns: Campaign[];
  assignments: Assignment[];
  workload: Workload;
  profile: {
    teacherStatus: 'PERMANENT' | 'VACATAIRE';
    grade: string | null;
    departmentName: string | null;
    faculty: string | null;
  };
};

type Need = {
  id: string;
  courseId: string;
  courseCode: string;
  courseName: string;
  groupId: string | null;
  groupName: string | null;
  sessionType: SessionType;
  expectedCount: number;
};

type Choice = {
  rank: number;
  courseId: string;
  specialization: string;
  level: string;
  sessionType: SessionType;
  preferredSlots: string[];
  unavailableSlots: string[];
  remarks: string | null;
};

type CampaignDetail = Campaign & {
  needs: Need[];
  preference: {
    id: string;
    submittedAt: string | null;
    updatedAt: string | null;
    choices: Choice[];
  } | null;
};

type ChoiceDraft = {
  courseId: string;
  specialization: string;
  level: string;
  sessionType: SessionType;
  preferredSlots: string;
  unavailableSlots: string;
  remarks: string;
};

function emptyDraft(): ChoiceDraft {
  return {
    courseId: '',
    specialization: '',
    level: '',
    sessionType: 'LECTURE',
    preferredSlots: '',
    unavailableSlots: '',
    remarks: '',
  };
}

function splitSlots(value: string): string[] {
  return value
    .split(',')
    .map((entry) => entry.trim())
    .filter(Boolean);
}

async function download(path: string, fileName: string): Promise<void> {
  const blob = await apiDownload(path);
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = fileName;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}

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

export default function TeachingPage() {
  const { t } = useI18n();
  const [overview, setOverview] = useState<Overview | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const [detail, setDetail] = useState<CampaignDetail | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [drafts, setDrafts] = useState<ChoiceDraft[]>(() => [
    emptyDraft(),
    emptyDraft(),
    emptyDraft(),
  ]);
  const [submitting, setSubmitting] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const result = await apiRequest<Overview>('/api/teaching/overview/me');
      setOverview(result);
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : t('teaching.loadError'));
    } finally {
      setLoading(false);
    }
  }, [t]);

  useEffect(() => {
    void load();
  }, [load]);

  async function openCampaign(campaign: Campaign) {
    setDetailLoading(true);
    setError(null);
    setSuccess(null);
    try {
      const result = await apiRequest<CampaignDetail>(`/api/teaching/campaigns/${campaign.id}`);
      setDetail(result);
      const existing = result.preference?.choices ?? [];
      const next = [0, 1, 2].map((index) => {
        const choice = existing.find((entry) => entry.rank === index + 1);
        if (!choice) {
          return emptyDraft();
        }
        return {
          courseId: choice.courseId,
          specialization: choice.specialization,
          level: choice.level,
          sessionType: choice.sessionType,
          preferredSlots: choice.preferredSlots.join(', '),
          unavailableSlots: choice.unavailableSlots.join(', '),
          remarks: choice.remarks ?? '',
        };
      });
      setDrafts(next);
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : t('teaching.campaignLoadError'));
    } finally {
      setDetailLoading(false);
    }
  }

  function updateDraft(index: number, patch: Partial<ChoiceDraft>) {
    setDrafts((current) =>
      current.map((entry, entryIndex) => (entryIndex === index ? { ...entry, ...patch } : entry)),
    );
  }

  function chooseNeed(index: number, needId: string) {
    const need = detail?.needs.find((entry) => entry.id === needId);
    if (!need) {
      updateDraft(index, { courseId: '' });
      return;
    }
    updateDraft(index, {
      courseId: need.courseId,
      specialization: need.courseName,
      sessionType: need.sessionType,
      level: drafts[index]?.level || '',
    });
  }

  async function submitPreference() {
    if (!detail) {
      return;
    }
    setSubmitting(true);
    setError(null);
    setSuccess(null);
    try {
      const choices = drafts.map((draft, index) => ({
        rank: index + 1,
        courseId: draft.courseId,
        specialization: draft.specialization.trim(),
        level: draft.level.trim(),
        sessionType: draft.sessionType,
        preferredSlots: splitSlots(draft.preferredSlots),
        unavailableSlots: splitSlots(draft.unavailableSlots),
        remarks: draft.remarks.trim() || null,
      }));
      if (choices.some((choice) => !choice.courseId || !choice.specialization || !choice.level)) {
        throw new Error(t('teaching.completeChoices'));
      }
      const result = await apiRequest<CampaignDetail>(
        `/api/teaching/campaigns/${detail.id}/preference`,
        { method: 'PUT', data: { choices } },
      );
      setDetail(result);
      setSuccess(t('teaching.preferenceSaved'));
      await load();
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : t('teaching.saveError'));
    } finally {
      setSubmitting(false);
    }
  }

  if (loading) {
    return (
      <div className="flex min-h-[30vh] items-center justify-center">
        <Loader2 className="animate-spin text-muted-foreground" />
      </div>
    );
  }

  if (!overview) {
    return <Notice>{error ?? t('teaching.loadError')}</Notice>;
  }

  const { workload, profile } = overview;
  const statusLabel: TranslationKey =
    workload.status === 'OVERLOAD'
      ? 'teaching.statusOverload'
      : workload.status === 'UNDERLOAD'
        ? 'teaching.statusUnderload'
        : workload.status === 'BALANCED'
          ? 'teaching.statusBalanced'
          : 'teaching.statusUnknown';

  return (
    <div className="space-y-6">
      <header className="space-y-1">
        <h1 className="text-2xl font-bold">{t('teaching.title')}</h1>
        <p className="text-sm text-muted-foreground">{t('teaching.subtitle')}</p>
      </header>

      {error ? <Notice>{error}</Notice> : null}
      {success ? <Notice tone="success">{success}</Notice> : null}

      <div className="grid gap-4 lg:grid-cols-3">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">{t('teaching.profile')}</CardTitle>
          </CardHeader>
          <CardContent className="space-y-1 text-sm">
            <p className="font-medium">{t(`common.teacher`)}</p>
            <p className="text-muted-foreground">
              {profile.departmentName ?? t('common.notAssigned')}
              {profile.faculty ? ` · ${profile.faculty}` : ''}
            </p>
            <p>
              {t('teaching.grade')} : {profile.grade ?? t('teaching.notConfigured')}
            </p>
            <p>
              {t('teaching.status')} :{' '}
              {profile.teacherStatus === 'VACATAIRE'
                ? t('teaching.vacataire')
                : t('teaching.permanent')}
            </p>
          </CardContent>
        </Card>

        <Card className="lg:col-span-2">
          <CardHeader className="flex flex-row items-center justify-between space-y-0">
            <CardTitle className="text-base">{t('teaching.workload')}</CardTitle>
            <div className="flex flex-wrap gap-2">
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() =>
                  void download('/api/teacher-documents/timetable.pdf', 'emploi-du-temps.pdf')
                }
              >
                <FileText /> {t('teaching.downloadTimetable')}
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => void download('/api/teacher-documents/workload.pdf', 'charge.pdf')}
              >
                <Download /> {t('teaching.downloadWorkload')}
              </Button>
              <Button
                type="button"
                size="sm"
                variant="ghost"
                onClick={() => void download('/api/timetable/ical', 'emploi-du-temps.ics')}
              >
                <Download /> iCal
              </Button>
            </div>
          </CardHeader>
          <CardContent className="space-y-3 text-sm">
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              <div className="rounded-md bg-muted/50 p-2">
                <p className="text-xs text-muted-foreground">CM</p>
                <p className="font-semibold">{workload.counts.lecture}</p>
              </div>
              <div className="rounded-md bg-muted/50 p-2">
                <p className="text-xs text-muted-foreground">TD</p>
                <p className="font-semibold">{workload.counts.tutorial}</p>
              </div>
              <div className="rounded-md bg-muted/50 p-2">
                <p className="text-xs text-muted-foreground">TP</p>
                <p className="font-semibold">{workload.counts.practical}</p>
              </div>
              <div className="rounded-md bg-muted/50 p-2">
                <p className="text-xs text-muted-foreground">{t('teaching.total')}</p>
                <p className="font-semibold">
                  {workload.totalHours === null
                    ? t('teaching.notConfigured')
                    : `${workload.totalHours} h`}
                </p>
              </div>
            </div>
            <p className="text-xs text-muted-foreground">{workload.formula}</p>
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y text-xs">
                <thead className="bg-muted/40 uppercase tracking-wide text-muted-foreground">
                  <tr>
                    <th className="px-2 py-2 text-start">{t('common.department')}</th>
                    <th className="px-2 py-2">CM</th>
                    <th className="px-2 py-2">TD</th>
                    <th className="px-2 py-2">TP</th>
                    <th className="px-2 py-2">{t('teaching.hours')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {workload.departments.map((entry) => (
                    <tr key={entry.departmentId}>
                      <td className="px-2 py-2">{entry.departmentName}</td>
                      <td className="px-2 py-2 text-center">{entry.counts.lecture}</td>
                      <td className="px-2 py-2 text-center">{entry.counts.tutorial}</td>
                      <td className="px-2 py-2 text-center">{entry.counts.practical}</td>
                      <td className="px-2 py-2 text-center">
                        {entry.hours === null ? t('teaching.notConfigured') : `${entry.hours} h`}
                      </td>
                    </tr>
                  ))}
                  {workload.departments.length === 0 ? (
                    <tr>
                      <td className="px-2 py-3 text-center text-muted-foreground" colSpan={5}>
                        {t('teaching.noAssignment')}
                      </td>
                    </tr>
                  ) : null}
                </tbody>
              </table>
            </div>
            <div className="flex flex-wrap gap-4 text-xs">
              <span>
                {t('teaching.reference')} :{' '}
                {workload.referenceHours === null
                  ? t('teaching.notConfigured')
                  : `${workload.referenceHours} h`}
              </span>
              <span>
                {t('teaching.difference')} :{' '}
                {workload.difference === null
                  ? t('teaching.notComputable')
                  : `${workload.difference > 0 ? '+' : ''}${workload.difference} h`}
              </span>
              <span className="font-medium">{t(statusLabel)}</span>
            </div>
            {!workload.configured ? (
              <p className="text-xs text-amber-700 dark:text-amber-300">
                {t('teaching.weightsMissing')}
              </p>
            ) : null}
          </CardContent>
        </Card>
      </div>

      <section className="space-y-3">
        <h2 className="text-lg font-semibold">{t('teaching.campaigns')}</h2>
        {overview.campaigns.length === 0 ? (
          <p className="rounded-lg border bg-card p-4 text-sm text-muted-foreground">
            {t('teaching.noCampaign')}
          </p>
        ) : (
          <div className="grid gap-3 md:grid-cols-2">
            {overview.campaigns.map((campaign) => (
              <Card key={campaign.id}>
                <CardHeader className="space-y-1">
                  <CardTitle className="text-base">
                    {campaign.label ?? t('teaching.campaignFallback')}
                  </CardTitle>
                  <p className="text-xs text-muted-foreground">
                    {campaign.departmentName} ·{' '}
                    {t(`semester.${campaign.semester}` as TranslationKey)}
                  </p>
                </CardHeader>
                <CardContent className="space-y-2 text-sm">
                  <p className="text-xs text-muted-foreground">
                    {t('teaching.opensAt')} {formatDate(campaign.opensAt)} —{' '}
                    {t('teaching.closesAt')} {formatDate(campaign.closesAt)}
                  </p>
                  <p className="text-xs">
                    {campaign.hasSubmitted
                      ? t('teaching.submittedOn', {
                          date: campaign.submittedAt ? formatDate(campaign.submittedAt) : '',
                        })
                      : t('teaching.notSubmitted')}
                  </p>
                  <div className="flex flex-wrap items-center gap-2">
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => void openCampaign(campaign)}
                      disabled={detailLoading}
                    >
                      {campaign.hasSubmitted
                        ? t('teaching.editPreference')
                        : t('teaching.fillPreference')}
                    </Button>
                    {!campaign.canSubmit ? (
                      <span className="text-xs text-muted-foreground">
                        {!campaign.isPermanent
                          ? t('teaching.vacataireNoPreference')
                          : t('teaching.campaignClosed')}
                      </span>
                    ) : null}
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        )}
      </section>

      {detail ? (
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0">
            <CardTitle className="text-base">
              {t('teaching.preferenceForm')} · {detail.departmentName}
            </CardTitle>
            <Button type="button" size="sm" variant="ghost" onClick={() => setDetail(null)}>
              {t('common.close')}
            </Button>
          </CardHeader>
          <CardContent className="space-y-4">
            <p className="text-xs text-muted-foreground">{t('teaching.preferenceHint')}</p>
            {detail.needs.length === 0 ? (
              <p className="text-sm text-muted-foreground">{t('teaching.noNeeds')}</p>
            ) : null}
            {!detail.canSubmit ? <Notice>{t('teaching.campaignClosed')}</Notice> : null}
            {drafts.map((draft, index) => (
              <div key={index} className="space-y-2 rounded-lg border p-3">
                <p className="text-sm font-medium">
                  {t('teaching.choice')} {index + 1}
                </p>
                <div className="grid gap-2 md:grid-cols-2">
                  <div className="space-y-1">
                    <Label htmlFor={`need-${index}`}>{t('teaching.module')}</Label>
                    <Select
                      id={`need-${index}`}
                      value={draft.courseId}
                      onChange={(event) => chooseNeed(index, event.target.value)}
                    >
                      <option value="">{t('teaching.selectModule')}</option>
                      {detail.needs.map((need) => (
                        <option key={need.id} value={need.id}>
                          {need.courseCode} — {need.courseName}
                          {need.groupName ? ` · ${need.groupName}` : ''}
                        </option>
                      ))}
                    </Select>
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor={`type-${index}`}>{t('teaching.sessionType')}</Label>
                    <Select
                      id={`type-${index}`}
                      value={draft.sessionType}
                      onChange={(event) =>
                        updateDraft(index, { sessionType: event.target.value as SessionType })
                      }
                    >
                      {(['LECTURE', 'TUTORIAL', 'PRACTICAL'] as SessionType[]).map((type) => (
                        <option key={type} value={type}>
                          {t(`sessionType.${type}` as TranslationKey)}
                        </option>
                      ))}
                    </Select>
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor={`specialization-${index}`}>
                      {t('teaching.specialization')}
                    </Label>
                    <Input
                      id={`specialization-${index}`}
                      value={draft.specialization}
                      onChange={(event) =>
                        updateDraft(index, { specialization: event.target.value })
                      }
                    />
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor={`level-${index}`}>{t('teaching.level')}</Label>
                    <Input
                      id={`level-${index}`}
                      value={draft.level}
                      onChange={(event) => updateDraft(index, { level: event.target.value })}
                    />
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor={`preferred-${index}`}>{t('teaching.preferredSlots')}</Label>
                    <Input
                      id={`preferred-${index}`}
                      value={draft.preferredSlots}
                      onChange={(event) =>
                        updateDraft(index, { preferredSlots: event.target.value })
                      }
                      placeholder={t('teaching.slotsPlaceholder')}
                    />
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor={`unavailable-${index}`}>{t('teaching.unavailableSlots')}</Label>
                    <Input
                      id={`unavailable-${index}`}
                      value={draft.unavailableSlots}
                      onChange={(event) =>
                        updateDraft(index, { unavailableSlots: event.target.value })
                      }
                      placeholder={t('teaching.slotsPlaceholder')}
                    />
                  </div>
                </div>
                <div className="space-y-1">
                  <Label htmlFor={`remarks-${index}`}>{t('teaching.remarks')}</Label>
                  <Input
                    id={`remarks-${index}`}
                    value={draft.remarks}
                    onChange={(event) => updateDraft(index, { remarks: event.target.value })}
                  />
                </div>
              </div>
            ))}
            <Button
              type="button"
              onClick={() => void submitPreference()}
              disabled={submitting || !detail.canSubmit}
            >
              {submitting ? <Loader2 className="animate-spin" /> : <RefreshCw />}
              {t('teaching.submitPreference')}
            </Button>
          </CardContent>
        </Card>
      ) : null}

      <section className="space-y-3">
        <h2 className="text-lg font-semibold">{t('teaching.assignments')}</h2>
        <div className="overflow-x-auto rounded-lg border bg-card">
          <table className="min-w-full divide-y text-sm">
            <thead className="bg-muted/40 text-start text-xs uppercase tracking-wide text-muted-foreground">
              <tr>
                <th className="px-3 py-2">{t('common.department')}</th>
                <th className="px-3 py-2">{t('teaching.module')}</th>
                <th className="px-3 py-2">{t('common.group')}</th>
                <th className="px-3 py-2">{t('teaching.sessionType')}</th>
                <th className="px-3 py-2">{t('teaching.origin')}</th>
                <th className="px-3 py-2">{t('teaching.assignmentStatus')}</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {overview.assignments.map((assignment) => (
                <tr key={assignment.id}>
                  <td className="px-3 py-2">{assignment.departmentName}</td>
                  <td className="px-3 py-2">
                    {assignment.courseCode} — {assignment.courseName}
                  </td>
                  <td className="px-3 py-2">{assignment.groupName}</td>
                  <td className="px-3 py-2">
                    {t(`sessionType.${assignment.sessionType}` as TranslationKey)}
                  </td>
                  <td className="px-3 py-2">
                    {assignment.origin === 'PREFERENCE'
                      ? t('teaching.originPreference')
                      : t('teaching.originDirect')}
                  </td>
                  <td className="px-3 py-2">
                    {assignment.status === 'VALIDATED'
                      ? t('teaching.assignmentValidated')
                      : assignment.status === 'PROPOSED'
                        ? t('teaching.assignmentProposed')
                        : t('teaching.assignmentRejected')}
                  </td>
                </tr>
              ))}
              {overview.assignments.length === 0 ? (
                <tr>
                  <td className="px-3 py-4 text-center text-muted-foreground" colSpan={6}>
                    {t('teaching.noAssignment')}
                  </td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
