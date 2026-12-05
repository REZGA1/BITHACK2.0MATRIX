import { Loader2, Plus, RefreshCw, Trash2, Wand2 } from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { ErrorAlert } from '@/components/ui/error-alert';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { PageHeader, SectionHeader, Stat, StatGrid } from '@/components/ui/page';
import { Select } from '@/components/ui/select';
import { useI18n } from '@/i18n/I18nProvider';
import type { TranslationKey } from '@/i18n/translations';
import { apiRequest } from '@/lib/api';
import { useAppContext } from '@/lib/app-context';
import { formatDate } from '@/lib/format';
import type { Course, Department, Semester, SessionType } from '@/lib/types';

type Workload = {
  counts: { lecture: number; tutorial: number; practical: number };
  totalHours: number | null;
  referenceHours: number | null;
  difference: number | null;
  status: 'UNDERLOAD' | 'OVERLOAD' | 'BALANCED' | 'UNKNOWN';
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
};

type Settings = {
  departmentId: string;
  tdWeight: number | null;
  tpWeight: number | null;
  referenceWorkloadByGrade: Record<string, number>;
  teacherAbsenceGraceMinutes: number;
  preferenceReminderDays: number;
  ramadanSlots: { start: string; end: string }[];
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
  coveredCount: number;
  validatedCount: number;
  covered: boolean;
};

type Assignment = {
  id: string;
  teacherId: string;
  teacherName: string;
  courseId: string;
  courseCode: string;
  courseName: string;
  groupId: string;
  groupName: string;
  sessionType: SessionType;
  origin: 'PREFERENCE' | 'DIRECT';
  status: 'PROPOSED' | 'VALIDATED' | 'REJECTED';
};

type Choice = {
  rank: number;
  courseId: string;
  courseCode: string;
  courseName: string;
  sessionType: SessionType;
  preferredSlots: string[];
  unavailableSlots: string[];
};

type Preference = {
  id: string;
  teacherId: string;
  teacherName: string;
  submittedAt: string | null;
  choices: Choice[];
};

type Teacher = {
  id: string;
  name: string;
  grade: string | null;
  teacherStatus: 'PERMANENT' | 'VACATAIRE' | null;
  permanent: boolean;
  hasSubmitted: boolean;
  workload: Workload;
};

type CampaignAdmin = {
  campaign: Campaign;
  settings: Settings;
  needs: Need[];
  assignments: Assignment[];
  preferences: Preference[];
  teachers: Teacher[];
  stats: {
    permanentTeachers: number;
    submitted: number;
    missing: number;
    submissionRate: number;
    expectedTotal: number;
    coveredTotal: number;
    uncoveredNeeds: number;
    proposed: number;
    validated: number;
    underloaded: number;
    overloaded: number;
  };
};

type NeedDraft = {
  courseId: string;
  groupId: string;
  sessionType: SessionType;
  expectedCount: string;
};

const SESSION_TYPES: SessionType[] = ['LECTURE', 'TUTORIAL', 'PRACTICAL'];

function emptyNeed(): NeedDraft {
  return { courseId: '', groupId: '', sessionType: 'LECTURE', expectedCount: '1' };
}

function localDateTime(value: Date): string {
  const pad = (part: number) => String(part).padStart(2, '0');
  return `${value.getFullYear()}-${pad(value.getMonth() + 1)}-${pad(value.getDate())}T${pad(value.getHours())}:${pad(value.getMinutes())}`;
}

function workloadLabel(
  status: Workload['status'],
  t: (key: TranslationKey, params?: Record<string, string | number>) => string,
): string {
  if (status === 'UNDERLOAD') return t('teachingAdmin.underload');
  if (status === 'OVERLOAD') return t('teachingAdmin.overload');
  if (status === 'BALANCED') return t('teachingAdmin.balanced');
  return t('teachingAdmin.hoursNA');
}

export default function TeachingAdminPage() {
  const { me } = useAppContext();
  const { t } = useI18n();
  const isChef = me.role === 'CHEF_DE_DEPARTEMENT';

  const [departments, setDepartments] = useState<Department[]>([]);
  const [courses, setCourses] = useState<Course[]>([]);
  const [campaigns, setCampaigns] = useState<Campaign[]>([]);
  const [settings, setSettings] = useState<Settings | null>(null);
  const [selectedId, setSelectedId] = useState('');
  const [detail, setDetail] = useState<CampaignAdmin | null>(null);
  const [loading, setLoading] = useState(true);
  const [detailLoading, setDetailLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const [settingsDraft, setSettingsDraft] = useState({
    tdWeight: '',
    tpWeight: '',
    grace: '15',
    reminderDays: '2',
  });
  const [referenceDraft, setReferenceDraft] = useState<{ grade: string; hours: string }[]>([]);

  const [campaignForm, setCampaignForm] = useState({
    semester: 'S1' as Semester,
    label: '',
    opensAt: localDateTime(new Date()),
    closesAt: localDateTime(new Date(Date.now() + 14 * 86_400_000)),
  });
  const [needDrafts, setNeedDrafts] = useState<NeedDraft[]>([emptyNeed()]);

  const [assignNeedId, setAssignNeedId] = useState('');
  const [assignTeacherId, setAssignTeacherId] = useState('');

  const department = departments[0];
  const groups = useMemo(() => department?.groups ?? [], [department]);
  const departmentCourses = useMemo(
    () => courses.filter((course) => !department || course.departmentId === department.id),
    [courses, department],
  );

  const loadCampaigns = useCallback(async () => {
    const list = await apiRequest<Campaign[]>('/api/teaching/campaigns');
    setCampaigns(list);
    setSelectedId((current) =>
      current && list.some((entry) => entry.id === current) ? current : (list[0]?.id ?? ''),
    );
  }, []);

  useEffect(() => {
    if (!isChef) {
      setLoading(false);
      return;
    }
    let cancelled = false;
    async function load() {
      setLoading(true);
      setError(null);
      try {
        const [departmentsResult, coursesResult, settingsResult, list] = await Promise.all([
          apiRequest<{ departments: Department[] }>('/api/departments'),
          apiRequest<{ courses: Course[] }>('/api/courses'),
          apiRequest<Settings>('/api/teaching/settings'),
          apiRequest<Campaign[]>('/api/teaching/campaigns'),
        ]);
        if (cancelled) return;
        setDepartments(departmentsResult.departments);
        setCourses(coursesResult.courses);
        setSettings(settingsResult);
        setCampaigns(list);
        setSelectedId((current) => current || (list[0]?.id ?? ''));
      } catch (loadError) {
        if (!cancelled) {
          setError(loadError instanceof Error ? loadError.message : t('teachingAdmin.loadError'));
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    void load();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isChef]);

  useEffect(() => {
    if (!settings) return;
    setSettingsDraft({
      tdWeight: settings.tdWeight === null ? '' : String(settings.tdWeight),
      tpWeight: settings.tpWeight === null ? '' : String(settings.tpWeight),
      grace: String(settings.teacherAbsenceGraceMinutes),
      reminderDays: String(settings.preferenceReminderDays),
    });
    setReferenceDraft(
      Object.entries(settings.referenceWorkloadByGrade).map(([grade, hours]) => ({
        grade,
        hours: String(hours),
      })),
    );
  }, [settings]);

  const loadDetail = useCallback(
    async (campaignId: string) => {
      if (!campaignId) {
        setDetail(null);
        return;
      }
      setDetailLoading(true);
      setError(null);
      try {
        setDetail(await apiRequest<CampaignAdmin>(`/api/teaching/campaigns/${campaignId}/admin`));
      } catch (loadError) {
        setDetail(null);
        setError(loadError instanceof Error ? loadError.message : t('teachingAdmin.loadError'));
      } finally {
        setDetailLoading(false);
      }
    },
    [t],
  );

  useEffect(() => {
    void loadDetail(selectedId);
  }, [selectedId, loadDetail]);

  function flash(message: string) {
    setSuccess(message);
    window.setTimeout(() => setSuccess(null), 4000);
  }

  async function run(action: () => Promise<void>) {
    setBusy(true);
    setError(null);
    try {
      await action();
    } catch (actionError) {
      setError(actionError instanceof Error ? actionError.message : t('teachingAdmin.actionError'));
    } finally {
      setBusy(false);
    }
  }

  async function saveSettings() {
    await run(async () => {
      const references: Record<string, number> = {};
      for (const entry of referenceDraft) {
        if (entry.grade.trim() && entry.hours.trim()) {
          references[entry.grade.trim()] = Number(entry.hours);
        }
      }
      const updated = await apiRequest<Settings>('/api/teaching/settings', {
        method: 'PATCH',
        data: {
          tdWeight: settingsDraft.tdWeight === '' ? null : Number(settingsDraft.tdWeight),
          tpWeight: settingsDraft.tpWeight === '' ? null : Number(settingsDraft.tpWeight),
          referenceWorkloadByGrade: references,
          teacherAbsenceGraceMinutes: Number(settingsDraft.grace),
          preferenceReminderDays: Number(settingsDraft.reminderDays),
        },
      });
      setSettings(updated);
      flash(t('teachingAdmin.settingsSaved'));
      await loadDetail(selectedId);
    });
  }

  async function createCampaign() {
    await run(async () => {
      const needs = needDrafts
        .filter((need) => need.courseId && need.groupId)
        .map((need) => ({
          courseId: need.courseId,
          groupId: need.groupId || null,
          sessionType: need.sessionType,
          expectedCount: Number(need.expectedCount) || 1,
        }));
      const created = await apiRequest<{ id: string }>('/api/teaching/campaigns', {
        method: 'POST',
        data: {
          semester: campaignForm.semester,
          label: campaignForm.label.trim() || undefined,
          opensAt: new Date(campaignForm.opensAt).toISOString(),
          closesAt: new Date(campaignForm.closesAt).toISOString(),
          needs,
        },
      });
      setNeedDrafts([emptyNeed()]);
      setCampaignForm((current) => ({ ...current, label: '' }));
      flash(t('teachingAdmin.campaignCreated'));
      await loadCampaigns();
      setSelectedId(created.id);
    });
  }

  async function closeCampaign() {
    if (!detail) return;
    await run(async () => {
      await apiRequest(`/api/teaching/campaigns/${detail.campaign.id}/close`, { method: 'POST' });
      flash(t('teachingAdmin.campaignClosed'));
      await loadCampaigns();
      await loadDetail(detail.campaign.id);
    });
  }

  async function sendReminders() {
    await run(async () => {
      const result = await apiRequest<{ sent: number }>('/api/teaching/reminders', {
        method: 'POST',
      });
      flash(t('teachingAdmin.remindersSent', { count: result.sent }));
    });
  }

  async function propose() {
    if (!detail) return;
    await run(async () => {
      const result = await apiRequest<{ createdCount: number }>(
        `/api/teaching/campaigns/${detail.campaign.id}/proposal`,
        { method: 'POST' },
      );
      flash(t('teachingAdmin.proposed', { count: result.createdCount }));
      await loadDetail(detail.campaign.id);
    });
  }

  async function validateAll() {
    if (!detail) return;
    await run(async () => {
      const result = await apiRequest<{ validated: number }>(
        `/api/teaching/campaigns/${detail.campaign.id}/validate`,
        { method: 'POST' },
      );
      flash(t('teachingAdmin.validated', { count: result.validated }));
      await loadDetail(detail.campaign.id);
    });
  }

  async function validateAssignment(assignmentId: string) {
    if (!detail) return;
    await run(async () => {
      await apiRequest(`/api/teaching/assignments/${assignmentId}`, {
        method: 'PATCH',
        data: { status: 'VALIDATED' },
      });
      await loadDetail(detail.campaign.id);
    });
  }

  async function directAssign() {
    if (!detail) return;
    const need = detail.needs.find((entry) => entry.id === assignNeedId);
    if (!need || !need.groupId || !assignTeacherId) {
      setError(t('teachingAdmin.selectNeed'));
      return;
    }
    await run(async () => {
      await apiRequest('/api/teaching/assignments', {
        method: 'POST',
        data: {
          campaignId: detail.campaign.id,
          teacherId: assignTeacherId,
          courseId: need.courseId,
          groupId: need.groupId,
          sessionType: need.sessionType,
        },
      });
      setAssignTeacherId('');
      flash(t('teachingAdmin.assignmentCreated'));
      await loadDetail(detail.campaign.id);
    });
  }

  if (!isChef) {
    return <ErrorAlert message={t('teachingAdmin.restricted')} />;
  }

  return (
    <div className="space-y-8">
      <PageHeader title={t('teachingAdmin.title')} description={t('teachingAdmin.subtitle')} />

      {error ? <ErrorAlert message={error} /> : null}
      {success ? (
        <p
          role="status"
          className="rounded-md border border-emerald-500/30 bg-emerald-500/10 p-3 text-sm text-emerald-700 dark:text-emerald-300"
        >
          {success}
        </p>
      ) : null}

      {loading ? (
        <div className="flex justify-center py-16">
          <Loader2 className="animate-spin text-muted-foreground" />
        </div>
      ) : (
        <>
          <Card>
            <CardHeader>
              <CardTitle>{t('teachingAdmin.settingsTitle')}</CardTitle>
              <p className="text-sm text-muted-foreground">{t('teachingAdmin.settingsHint')}</p>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <div className="space-y-1.5">
                  <Label htmlFor="settings-td">{t('teachingAdmin.tdWeight')}</Label>
                  <Input
                    id="settings-td"
                    type="number"
                    min="0"
                    step="0.1"
                    value={settingsDraft.tdWeight}
                    onChange={(event) =>
                      setSettingsDraft((current) => ({ ...current, tdWeight: event.target.value }))
                    }
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="settings-tp">{t('teachingAdmin.tpWeight')}</Label>
                  <Input
                    id="settings-tp"
                    type="number"
                    min="0"
                    step="0.1"
                    value={settingsDraft.tpWeight}
                    onChange={(event) =>
                      setSettingsDraft((current) => ({ ...current, tpWeight: event.target.value }))
                    }
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="settings-grace">{t('teachingAdmin.grace')}</Label>
                  <Input
                    id="settings-grace"
                    type="number"
                    min="0"
                    value={settingsDraft.grace}
                    onChange={(event) =>
                      setSettingsDraft((current) => ({ ...current, grace: event.target.value }))
                    }
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="settings-reminder">{t('teachingAdmin.reminderDays')}</Label>
                  <Input
                    id="settings-reminder"
                    type="number"
                    min="0"
                    value={settingsDraft.reminderDays}
                    onChange={(event) =>
                      setSettingsDraft((current) => ({
                        ...current,
                        reminderDays: event.target.value,
                      }))
                    }
                  />
                </div>
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <Label>{t('teachingAdmin.reference')}</Label>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() =>
                      setReferenceDraft((current) => [...current, { grade: '', hours: '' }])
                    }
                  >
                    <Plus /> {t('teachingAdmin.addGrade')}
                  </Button>
                </div>
                {referenceDraft.map((entry, index) => (
                  <div key={index} className="grid gap-2 sm:grid-cols-[1fr_140px_auto]">
                    <Input
                      value={entry.grade}
                      placeholder={t('teachingAdmin.grade')}
                      onChange={(event) =>
                        setReferenceDraft((current) =>
                          current.map((item, itemIndex) =>
                            itemIndex === index ? { ...item, grade: event.target.value } : item,
                          ),
                        )
                      }
                    />
                    <Input
                      type="number"
                      min="0"
                      value={entry.hours}
                      placeholder={t('teachingAdmin.referenceHours')}
                      onChange={(event) =>
                        setReferenceDraft((current) =>
                          current.map((item, itemIndex) =>
                            itemIndex === index ? { ...item, hours: event.target.value } : item,
                          ),
                        )
                      }
                    />
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() =>
                        setReferenceDraft((current) =>
                          current.filter((_, itemIndex) => itemIndex !== index),
                        )
                      }
                    >
                      <Trash2 />
                    </Button>
                  </div>
                ))}
              </div>

              <Button type="button" onClick={saveSettings} disabled={busy}>
                {busy ? <Loader2 className="animate-spin" /> : null}
                {t('teachingAdmin.saveSettings')}
              </Button>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>{t('teachingAdmin.newCampaign')}</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <div className="space-y-1.5">
                  <Label htmlFor="campaign-semester">{t('teachingAdmin.semester')}</Label>
                  <Select
                    id="campaign-semester"
                    value={campaignForm.semester}
                    onChange={(event) =>
                      setCampaignForm((current) => ({
                        ...current,
                        semester: event.target.value as Semester,
                      }))
                    }
                  >
                    <option value="S1">{t('semester.S1')}</option>
                    <option value="S2">{t('semester.S2')}</option>
                  </Select>
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="campaign-label">{t('teachingAdmin.label')}</Label>
                  <Input
                    id="campaign-label"
                    value={campaignForm.label}
                    onChange={(event) =>
                      setCampaignForm((current) => ({ ...current, label: event.target.value }))
                    }
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="campaign-opens">{t('teachingAdmin.opensAt')}</Label>
                  <Input
                    id="campaign-opens"
                    type="datetime-local"
                    value={campaignForm.opensAt}
                    onChange={(event) =>
                      setCampaignForm((current) => ({ ...current, opensAt: event.target.value }))
                    }
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="campaign-closes">{t('teachingAdmin.closesAt')}</Label>
                  <Input
                    id="campaign-closes"
                    type="datetime-local"
                    value={campaignForm.closesAt}
                    onChange={(event) =>
                      setCampaignForm((current) => ({ ...current, closesAt: event.target.value }))
                    }
                  />
                </div>
              </div>

              <SectionHeader title={t('teachingAdmin.needs')} />
              <div className="space-y-2">
                {needDrafts.map((need, index) => (
                  <div key={index} className="grid gap-2 sm:grid-cols-[1.4fr_1fr_1fr_100px_auto]">
                    <Select
                      value={need.courseId}
                      aria-label={t('teachingAdmin.needCourse')}
                      onChange={(event) =>
                        setNeedDrafts((current) =>
                          current.map((item, itemIndex) =>
                            itemIndex === index ? { ...item, courseId: event.target.value } : item,
                          ),
                        )
                      }
                    >
                      <option value="">{t('teachingAdmin.course')}</option>
                      {departmentCourses.map((course) => (
                        <option key={course.id} value={course.id}>
                          {course.code} — {course.name}
                        </option>
                      ))}
                    </Select>
                    <Select
                      value={need.groupId}
                      aria-label={t('teachingAdmin.needGroup')}
                      onChange={(event) =>
                        setNeedDrafts((current) =>
                          current.map((item, itemIndex) =>
                            itemIndex === index ? { ...item, groupId: event.target.value } : item,
                          ),
                        )
                      }
                    >
                      <option value="">{t('teachingAdmin.group')}</option>
                      {groups.map((group) => (
                        <option key={group.id} value={group.id}>
                          {group.name}
                        </option>
                      ))}
                    </Select>
                    <Select
                      value={need.sessionType}
                      aria-label={t('teachingAdmin.needType')}
                      onChange={(event) =>
                        setNeedDrafts((current) =>
                          current.map((item, itemIndex) =>
                            itemIndex === index
                              ? { ...item, sessionType: event.target.value as SessionType }
                              : item,
                          ),
                        )
                      }
                    >
                      {SESSION_TYPES.map((type) => (
                        <option key={type} value={type}>
                          {t(`sessionType.${type}` as TranslationKey)}
                        </option>
                      ))}
                    </Select>
                    <Input
                      type="number"
                      min="1"
                      value={need.expectedCount}
                      aria-label={t('teachingAdmin.expectedCount')}
                      onChange={(event) =>
                        setNeedDrafts((current) =>
                          current.map((item, itemIndex) =>
                            itemIndex === index
                              ? { ...item, expectedCount: event.target.value }
                              : item,
                          ),
                        )
                      }
                    />
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() =>
                        setNeedDrafts((current) =>
                          current.length === 1
                            ? [emptyNeed()]
                            : current.filter((_, itemIndex) => itemIndex !== index),
                        )
                      }
                    >
                      <Trash2 />
                    </Button>
                  </div>
                ))}
              </div>
              <div className="flex flex-wrap gap-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setNeedDrafts((current) => [...current, emptyNeed()])}
                >
                  <Plus /> {t('teachingAdmin.addNeed')}
                </Button>
                <Button type="button" onClick={createCampaign} disabled={busy}>
                  {busy ? <Loader2 className="animate-spin" /> : null}
                  {t('teachingAdmin.createCampaign')}
                </Button>
              </div>
            </CardContent>
          </Card>

          <section className="grid gap-4 lg:grid-cols-[280px_1fr]">
            <Card>
              <CardHeader>
                <CardTitle>{t('teachingAdmin.campaigns')}</CardTitle>
              </CardHeader>
              <CardContent className="space-y-2">
                {campaigns.length === 0 ? (
                  <p className="text-sm text-muted-foreground">{t('teachingAdmin.noCampaigns')}</p>
                ) : (
                  campaigns.map((campaign) => (
                    <button
                      key={campaign.id}
                      type="button"
                      onClick={() => setSelectedId(campaign.id)}
                      className={`w-full rounded-lg border p-3 text-start text-sm transition ${
                        selectedId === campaign.id
                          ? 'border-primary/40 bg-primary/5'
                          : 'hover:bg-muted/40'
                      }`}
                    >
                      <span className="block font-medium">
                        {campaign.label ?? `${t('teachingAdmin.semester')} ${campaign.semester}`}
                      </span>
                      <span className="mt-1 block text-xs text-muted-foreground">
                        {formatDate(campaign.opensAt)} → {formatDate(campaign.closesAt)}
                      </span>
                      <span className="mt-1 inline-flex rounded-full border px-2 py-0.5 text-[11px]">
                        {campaign.status === 'OPEN'
                          ? t('teachingAdmin.statusOpen')
                          : t('teachingAdmin.statusClosed')}
                      </span>
                    </button>
                  ))
                )}
              </CardContent>
            </Card>

            <div className="space-y-6">
              {!selectedId ? (
                <p className="text-sm text-muted-foreground">{t('teachingAdmin.selectCampaign')}</p>
              ) : detailLoading ? (
                <div className="flex justify-center py-10">
                  <Loader2 className="animate-spin text-muted-foreground" />
                </div>
              ) : detail ? (
                <>
                  <div className="flex flex-wrap items-end justify-between gap-3">
                    <SectionHeader
                      title={
                        detail.campaign.label ??
                        `${t('teachingAdmin.semester')} ${detail.campaign.semester}`
                      }
                      description={`${formatDate(detail.campaign.opensAt)} → ${formatDate(detail.campaign.closesAt)}`}
                    />
                    <div className="flex flex-wrap gap-2">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={sendReminders}
                        disabled={busy}
                      >
                        <RefreshCw /> {t('teachingAdmin.sendReminders')}
                      </Button>
                      {detail.campaign.status === 'OPEN' ? (
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={closeCampaign}
                          disabled={busy}
                        >
                          {t('teachingAdmin.closeCampaign')}
                        </Button>
                      ) : null}
                      <Button type="button" size="sm" onClick={propose} disabled={busy}>
                        <Wand2 /> {t('teachingAdmin.proposal')}
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        onClick={validateAll}
                        disabled={busy || detail.stats.proposed === 0}
                      >
                        {t('teachingAdmin.validateAll')}
                      </Button>
                    </div>
                  </div>

                  <StatGrid>
                    <Stat
                      label={t('teachingAdmin.submitted')}
                      value={`${detail.stats.submitted}/${detail.stats.permanentTeachers}`}
                      hint={`${detail.stats.submissionRate}%`}
                    />
                    <Stat
                      label={t('teachingAdmin.missing')}
                      value={detail.stats.missing}
                      tone={detail.stats.missing > 0 ? 'warning' : 'default'}
                    />
                    <Stat
                      label={t('teachingAdmin.coverage')}
                      value={`${detail.stats.coveredTotal}/${detail.stats.expectedTotal}`}
                      tone={detail.stats.uncoveredNeeds > 0 ? 'warning' : 'default'}
                    />
                    <Stat label={t('teachingAdmin.proposedStatus')} value={detail.stats.proposed} />
                    <Stat label={t('teachingAdmin.underload')} value={detail.stats.underloaded} />
                    <Stat label={t('teachingAdmin.overload')} value={detail.stats.overloaded} />
                  </StatGrid>

                  <section className="space-y-3">
                    <SectionHeader
                      title={t('teachingAdmin.coverage')}
                      description={
                        detail.stats.uncoveredNeeds > 0
                          ? t('teachingAdmin.uncoveredAlert')
                          : t('teachingAdmin.allCovered')
                      }
                    />
                    <div className="table-shell">
                      <table className="data-table">
                        <thead>
                          <tr>
                            <th>{t('teachingAdmin.needCourse')}</th>
                            <th>{t('teachingAdmin.needGroup')}</th>
                            <th>{t('teachingAdmin.needType')}</th>
                            <th className="text-end">{t('teachingAdmin.expected')}</th>
                            <th className="text-end">{t('teachingAdmin.covered')}</th>
                            <th>{t('teachingAdmin.status')}</th>
                          </tr>
                        </thead>
                        <tbody>
                          {detail.needs.map((need) => (
                            <tr key={need.id}>
                              <td className="font-medium">
                                {need.courseCode} — {need.courseName}
                              </td>
                              <td>{need.groupName ?? '—'}</td>
                              <td>{t(`sessionType.${need.sessionType}` as TranslationKey)}</td>
                              <td className="text-end tabular-nums">{need.expectedCount}</td>
                              <td className="text-end tabular-nums">{need.coveredCount}</td>
                              <td>
                                {need.covered ? (
                                  <span className="rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 text-xs text-emerald-700 dark:text-emerald-300">
                                    {t('teachingAdmin.covered')}
                                  </span>
                                ) : (
                                  <span className="rounded-full border border-amber-500/30 bg-amber-500/10 px-2 py-0.5 text-xs text-amber-700 dark:text-amber-300">
                                    {t('teachingAdmin.uncovered')}
                                  </span>
                                )}
                              </td>
                            </tr>
                          ))}
                          {detail.needs.length === 0 ? (
                            <tr>
                              <td colSpan={6} className="py-6 text-center text-muted-foreground">
                                {t('teachingAdmin.noNeeds')}
                              </td>
                            </tr>
                          ) : null}
                        </tbody>
                      </table>
                    </div>
                  </section>

                  <section className="space-y-3">
                    <SectionHeader
                      title={t('teachingAdmin.directAssign')}
                      description={t('teachingAdmin.vacataireHint')}
                    />
                    <div className="grid gap-3 rounded-xl border bg-card p-4 sm:grid-cols-[1.4fr_1fr_auto]">
                      <Select
                        value={assignNeedId}
                        onChange={(event) => setAssignNeedId(event.target.value)}
                      >
                        <option value="">{t('teachingAdmin.selectNeed')}</option>
                        {detail.needs.map((need) => (
                          <option key={need.id} value={need.id}>
                            {need.courseCode} · {need.groupName ?? '—'} · {need.sessionType}
                          </option>
                        ))}
                      </Select>
                      <Select
                        value={assignTeacherId}
                        onChange={(event) => setAssignTeacherId(event.target.value)}
                      >
                        <option value="">{t('teachingAdmin.selectTeacher')}</option>
                        {detail.teachers.map((teacher) => (
                          <option key={teacher.id} value={teacher.id}>
                            {teacher.name}
                            {teacher.teacherStatus === 'VACATAIRE' ? ' · vacataire' : ''}
                          </option>
                        ))}
                      </Select>
                      <Button type="button" onClick={directAssign} disabled={busy}>
                        {t('teachingAdmin.assign')}
                      </Button>
                    </div>
                  </section>

                  <section className="space-y-3">
                    <SectionHeader title={t('teachingAdmin.assignments')} />
                    <div className="table-shell">
                      <table className="data-table">
                        <thead>
                          <tr>
                            <th>{t('teachingAdmin.teacher')}</th>
                            <th>{t('teachingAdmin.course')}</th>
                            <th>{t('teachingAdmin.group')}</th>
                            <th>{t('teachingAdmin.type')}</th>
                            <th>{t('teachingAdmin.status')}</th>
                            <th className="text-end">{t('common.actions')}</th>
                          </tr>
                        </thead>
                        <tbody>
                          {detail.assignments.map((assignment) => (
                            <tr key={assignment.id}>
                              <td className="font-medium">{assignment.teacherName}</td>
                              <td>
                                {assignment.courseCode} — {assignment.courseName}
                              </td>
                              <td>{assignment.groupName}</td>
                              <td>
                                {t(`sessionType.${assignment.sessionType}` as TranslationKey)}
                              </td>
                              <td>
                                {assignment.status === 'VALIDATED'
                                  ? t('teachingAdmin.validatedStatus')
                                  : t('teachingAdmin.proposedStatus')}
                              </td>
                              <td className="text-end">
                                {assignment.status === 'PROPOSED' ? (
                                  <Button
                                    type="button"
                                    variant="outline"
                                    size="sm"
                                    onClick={() => validateAssignment(assignment.id)}
                                    disabled={busy}
                                  >
                                    {t('teachingAdmin.validate')}
                                  </Button>
                                ) : null}
                              </td>
                            </tr>
                          ))}
                          {detail.assignments.length === 0 ? (
                            <tr>
                              <td colSpan={6} className="py-6 text-center text-muted-foreground">
                                —
                              </td>
                            </tr>
                          ) : null}
                        </tbody>
                      </table>
                    </div>
                  </section>

                  <section className="space-y-3">
                    <SectionHeader title={t('teachingAdmin.preferences')} />
                    {detail.preferences.length === 0 ? (
                      <p className="text-sm text-muted-foreground">
                        {t('teachingAdmin.noPreference')}
                      </p>
                    ) : (
                      <div className="grid gap-3 md:grid-cols-2">
                        {detail.preferences.map((preference) => (
                          <div key={preference.id} className="rounded-xl border bg-card p-4">
                            <p className="font-medium">{preference.teacherName}</p>
                            <p className="text-xs text-muted-foreground">
                              {preference.submittedAt ? formatDate(preference.submittedAt) : '—'}
                            </p>
                            <ol className="mt-2 space-y-1 text-sm">
                              {preference.choices.map((choice) => (
                                <li key={choice.rank}>
                                  <span className="font-semibold">#{choice.rank}</span>{' '}
                                  {choice.courseCode} · {choice.sessionType}
                                  {choice.unavailableSlots.length > 0 ? (
                                    <span className="text-xs text-muted-foreground">
                                      {' '}
                                      · indispo: {choice.unavailableSlots.join(', ')}
                                    </span>
                                  ) : null}
                                </li>
                              ))}
                            </ol>
                          </div>
                        ))}
                      </div>
                    )}
                  </section>

                  <section className="space-y-3">
                    <SectionHeader title={t('teachingAdmin.teachers')} />
                    <div className="table-shell">
                      <table className="data-table">
                        <thead>
                          <tr>
                            <th>{t('teachingAdmin.teacher')}</th>
                            <th>{t('teachingAdmin.grade')}</th>
                            <th className="text-end">CM</th>
                            <th className="text-end">TD</th>
                            <th className="text-end">TP</th>
                            <th className="text-end">{t('teachingAdmin.hours')}</th>
                            <th className="text-end">RG-18</th>
                            <th>{t('teachingAdmin.status')}</th>
                          </tr>
                        </thead>
                        <tbody>
                          {detail.teachers.map((teacher) => (
                            <tr key={teacher.id}>
                              <td className="font-medium">{teacher.name}</td>
                              <td>{teacher.grade ?? '—'}</td>
                              <td className="text-end tabular-nums">
                                {teacher.workload.counts.lecture}
                              </td>
                              <td className="text-end tabular-nums">
                                {teacher.workload.counts.tutorial}
                              </td>
                              <td className="text-end tabular-nums">
                                {teacher.workload.counts.practical}
                              </td>
                              <td className="text-end tabular-nums">
                                {teacher.workload.totalHours === null
                                  ? t('teachingAdmin.hoursNA')
                                  : `${teacher.workload.totalHours} h`}
                              </td>
                              <td className="text-end tabular-nums">
                                {teacher.workload.difference === null
                                  ? '—'
                                  : `${teacher.workload.difference > 0 ? '+' : ''}${teacher.workload.difference}`}
                              </td>
                              <td>{workloadLabel(teacher.workload.status, t)}</td>
                            </tr>
                          ))}
                          {detail.teachers.length === 0 ? (
                            <tr>
                              <td colSpan={8} className="py-6 text-center text-muted-foreground">
                                {t('teachingAdmin.noTeacher')}
                              </td>
                            </tr>
                          ) : null}
                        </tbody>
                      </table>
                    </div>
                  </section>
                </>
              ) : null}
            </div>
          </section>
        </>
      )}
    </div>
  );
}
