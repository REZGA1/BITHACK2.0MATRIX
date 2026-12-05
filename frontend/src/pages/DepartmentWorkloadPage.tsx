
import { useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  AlertCircle,
  BookOpen,
  BriefcaseBusiness,
  CalendarDays,
  CheckCircle2,
  ClipboardList,
  Loader2,
  Plus,
  RefreshCw,
  Users,
} from 'lucide-react';
import { apiRequest } from '@/lib/api';

type UnknownRecord = Record<string, unknown>;

type Campaign = {
  id: string;
  title?: string;
  semester?: string;
  status?: string;
  startsAt?: string;
  closesAt?: string;
};

type Teacher = {
  id: string;
  name?: string;
  firstName?: string;
  lastName?: string;
  email?: string;
  grade?: string;
  employmentType?: string;
  referenceHours?: number | null;
};

type Course = {
  id: string;
  code?: string;
  name?: string;
  level?: string;
};

type TeachingNeed = {
  id: string;
  courseId?: string;
  courseName?: string;
  sessionType?: string;
  specialization?: string;
  level?: string;
  section?: string;
  quantity?: number;
  notes?: string;
};

type Preference = {
  id: string;
  teacherName?: string;
  teacherEmail?: string;
  courseName?: string;
  sessionType?: string;
  rank?: number;
  specialization?: string;
  level?: string;
  section?: string | null;
  preferredSlots?: string[];
  unavailableSlots?: string[];
  remarks?: string;
};

type Allocation = {
  id: string;
  teacherId?: string;
  teacherName?: string;
  needId?: string;
  courseName?: string;
  sessionType?: string;
  assignedCount?: number;
  isSubstitute?: boolean | string;
  status?: string;
};

type WorkloadSettings = {
  tdWeight?: number | null;
  tpWeight?: number | null;
  sessionDurationHours?: number;
};

function unwrap(value: unknown): unknown {
  if (
    value &&
    typeof value === 'object' &&
    'data' in value &&
    (value as UnknownRecord).data !== undefined
  ) {
    return (value as UnknownRecord).data;
  }
  return value;
}

function asList<T>(value: unknown, keys: string[] = []): T[] {
  const unwrapped = unwrap(value);

  if (Array.isArray(unwrapped)) return unwrapped as T[];

  if (unwrapped && typeof unwrapped === 'object') {
    const record = unwrapped as UnknownRecord;

    for (const key of keys) {
      if (Array.isArray(record[key])) return record[key] as T[];
    }

    if (record.items && Array.isArray(record.items)) {
      return record.items as T[];
    }
  }

  return [];
}

function asObject<T>(value: unknown): T {
  const unwrapped = unwrap(value);
  return (unwrapped && typeof unwrapped === 'object' ? unwrapped : {}) as T;
}

function getErrorMessage(error: unknown): string {
  return error instanceof Error ? error.message : 'Une erreur est survenue.';
}

function teacherLabel(teacher: Teacher): string {
  const fullName = [teacher.firstName, teacher.lastName].filter(Boolean).join(' ');
  return teacher.name || fullName || teacher.email || teacher.id;
}

function courseLabel(course: Course): string {
  return [course.code, course.name].filter(Boolean).join(' — ') || course.id;
}

function formatDate(value?: string): string {
  if (!value) return '—';

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;

  return date.toLocaleString('fr-FR', {
    dateStyle: 'short',
    timeStyle: 'short',
  });
}

const inputClass =
  'w-full rounded-md border border-input bg-background px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-ring';

const buttonClass =
  'inline-flex items-center justify-center gap-2 rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50';

const secondaryButtonClass =
  'inline-flex items-center justify-center gap-2 rounded-md border px-4 py-2 text-sm font-medium hover:bg-accent disabled:cursor-not-allowed disabled:opacity-50';

function SectionCard({
  title,
  description,
  icon,
  children,
}: {
  title: string;
  description?: string;
  icon: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <section className="rounded-xl border bg-card p-5 shadow-sm">
      <div className="mb-4 flex items-start gap-3">
        <div className="rounded-lg bg-primary/10 p-2 text-primary">{icon}</div>
        <div>
          <h2 className="font-semibold">{title}</h2>
          {description ? (
            <p className="mt-1 text-sm text-muted-foreground">{description}</p>
          ) : null}
        </div>
      </div>
      {children}
    </section>
  );
}

export default function DepartmentWorkloadPage() {
  const [campaigns, setCampaigns] = useState<Campaign[]>([]);
  const [teachers, setTeachers] = useState<Teacher[]>([]);
  const [courses, setCourses] = useState<Course[]>([]);
  const [needs, setNeeds] = useState<TeachingNeed[]>([]);
  const [preferences, setPreferences] = useState<Preference[]>([]);
  const [allocations, setAllocations] = useState<Allocation[]>([]);
  const [, setSettings] = useState<WorkloadSettings>({});

  const [selectedCampaignId, setSelectedCampaignId] = useState('');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const selectedCampaign = useMemo(
    () => campaigns.find((campaign) => campaign.id === selectedCampaignId),
    [campaigns, selectedCampaignId],
  );

  const [campaignForm, setCampaignForm] = useState({
    title: 'Répartition des charges pédagogiques',
    semester: 'S1',
    startsAt: '',
    closesAt: '',
  });

  const [needForm, setNeedForm] = useState({
    courseId: '',
    sessionType: 'LECTURE',
    specialization: '',
    level: '',
    section: '',
    quantity: '1',
    notes: '',
  });

  const [allocationForm, setAllocationForm] = useState({
    needId: '',
    teacherId: '',
    assignedCount: '1',
    isSubstitute: false,
  });

  const [settingsForm, setSettingsForm] = useState({
    tdWeight: '',
    tpWeight: '',
    sessionDurationHours: '1.5',
  });

  const [teacherProfileForm, setTeacherProfileForm] = useState({
    teacherId: '',
    grade: '',
    employmentType: 'PERMANENT',
    referenceHours: '',
  });

  async function loadBaseData() {
    setLoading(true);
    setError('');

    try {
      const [campaignResult, teacherResult, courseResult, settingsResult] =
        await Promise.all([
          apiRequest<unknown>('/api/workload/campaigns'),
          apiRequest<unknown>('/api/workload/teachers'),
          apiRequest<unknown>('/api/courses'),
          apiRequest<unknown>('/api/workload/settings'),
        ]);

      const campaignList = asList<Campaign>(campaignResult, ['campaigns']);
      const teacherList = asList<Teacher>(teacherResult, ['teachers']);
      const courseList = asList<Course>(courseResult, ['courses']);
      const settingsPayload = asObject<{
        settings?: WorkloadSettings | null;
        profiles?: unknown[];
      }>(settingsResult);
      const workloadSettings = settingsPayload.settings ?? {};

      setCampaigns(campaignList);
      setTeachers(teacherList);
      setCourses(courseList);
      setSettings(workloadSettings);

      setSettingsForm({
        tdWeight:
          workloadSettings.tdWeight === null ||
          workloadSettings.tdWeight === undefined
            ? ''
            : String(workloadSettings.tdWeight),
        tpWeight:
          workloadSettings.tpWeight === null ||
          workloadSettings.tpWeight === undefined
            ? ''
            : String(workloadSettings.tpWeight),
        sessionDurationHours: String(
          workloadSettings.sessionDurationHours ?? 1.5,
        ),
      });

      setSelectedCampaignId((current) => {
        if (current && campaignList.some((item) => item.id === current)) {
          return current;
        }
        return campaignList[0]?.id ?? '';
      });
    } catch (loadError) {
      setError(getErrorMessage(loadError));
    } finally {
      setLoading(false);
    }
  }

  async function loadCampaignData(campaignId: string) {
    if (!campaignId) {
      setNeeds([]);
      setPreferences([]);
      setAllocations([]);
      return;
    }

    try {
      const [needsResult, preferencesResult, allocationsResult] =
        await Promise.all([
          apiRequest<unknown>(`/api/workload/campaigns/${campaignId}/needs`),
          apiRequest<unknown>(
            `/api/workload/campaigns/${campaignId}/preferences`,
          ),
          apiRequest<unknown>(
            `/api/workload/campaigns/${campaignId}/allocations`,
          ),
        ]);

      setNeeds(asList<TeachingNeed>(needsResult, ['needs']));
      setPreferences(asList<Preference>(preferencesResult, ['preferences']));
      setAllocations(
        asList<Allocation>(allocationsResult, ['allocations']),
      );
    } catch (loadError) {
      setError(getErrorMessage(loadError));
    }
  }

  useEffect(() => {
    void loadBaseData();
  }, []);

  useEffect(() => {
    void loadCampaignData(selectedCampaignId);
  }, [selectedCampaignId]);

  async function runAction(action: () => Promise<unknown>, message: string) {
    setBusy(true);
    setError('');
    setSuccess('');

    try {
      await action();
      setSuccess(message);
      await loadBaseData();
      if (selectedCampaignId) {
        await loadCampaignData(selectedCampaignId);
      }
    } catch (actionError) {
      setError(getErrorMessage(actionError));
    } finally {
      setBusy(false);
    }
  }

  async function createCampaign(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!campaignForm.startsAt || !campaignForm.closesAt) {
      setError('Veuillez renseigner les dates de début et de clôture.');
      return;
    }

    await runAction(
      () =>
        apiRequest('/api/workload/campaigns', {
          method: 'POST',
          data: {
            title: campaignForm.title,
            semester: campaignForm.semester,
            startsAt: new Date(campaignForm.startsAt).toISOString(),
            closesAt: new Date(campaignForm.closesAt).toISOString(),
          },
        }),
      'Campagne créée.',
    );

    setCampaignForm((current) => ({
      ...current,
      title: 'Répartition des charges pédagogiques',
    }));
  }

  async function closeCampaign() {
    if (!selectedCampaignId) return;

    if (!window.confirm('Clôturer cette campagne de préférences ?')) return;

    await runAction(
      () =>
        apiRequest(
          `/api/workload/campaigns/${selectedCampaignId}/close`,
          { method: 'POST' },
        ),
      'Campagne clôturée.',
    );
  }

  async function createNeed(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!selectedCampaignId) {
      setError('Créez ou sélectionnez une campagne avant d’ajouter un besoin.');
      return;
    }

    await runAction(
      () =>
        apiRequest(`/api/workload/campaigns/${selectedCampaignId}/needs`, {
          method: 'POST',
          data: {
            courseId: needForm.courseId,
            sessionType: needForm.sessionType,
            specialization: needForm.specialization,
            level: needForm.level,
            section: needForm.section,
            quantity: Number(needForm.quantity),
            notes: needForm.notes || undefined,
          },
        }),
      'Besoin pédagogique ajouté.',
    );

    setNeedForm((current) => ({
      ...current,
      courseId: '',
      quantity: '1',
      notes: '',
    }));
  }

  async function createAllocation(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!selectedCampaignId) return;

    await runAction(
      () =>
        apiRequest(
          `/api/workload/campaigns/${selectedCampaignId}/allocations`,
          {
            method: 'POST',
            data: {
              needId: allocationForm.needId,
              teacherId: allocationForm.teacherId,
              assignedCount: Number(allocationForm.assignedCount),
              isSubstitute: allocationForm.isSubstitute,
            },
          },
        ),
      'Affectation enregistrée.',
    );

    setAllocationForm({
      needId: '',
      teacherId: '',
      assignedCount: '1',
      isSubstitute: false,
    });
  }

  async function saveSettings(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    await runAction(
      () =>
        apiRequest('/api/workload/settings', {
          method: 'PUT',
          data: {
            tdWeight:
              settingsForm.tdWeight === ''
                ? null
                : Number(settingsForm.tdWeight),
            tpWeight:
              settingsForm.tpWeight === ''
                ? null
                : Number(settingsForm.tpWeight),
            sessionDurationHours: Number(
              settingsForm.sessionDurationHours,
            ),
          },
        }),
      'Paramètres de charge enregistrés.',
    );
  }

  async function saveTeacherProfile(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    await runAction(
      () =>
        apiRequest('/api/workload/teachers/profile', {
          method: 'PUT',
          data: {
            teacherId: teacherProfileForm.teacherId,
            grade: teacherProfileForm.grade,
            employmentType: teacherProfileForm.employmentType,
            referenceHours:
              teacherProfileForm.referenceHours === ''
                ? null
                : Number(teacherProfileForm.referenceHours),
          },
        }),
      'Profil enseignant enregistré.',
    );

    setTeacherProfileForm({
      teacherId: '',
      grade: '',
      employmentType: 'PERMANENT',
      referenceHours: '',
    });
  }

  async function validateAllocations() {
    if (!selectedCampaignId) return;

    if (
      !window.confirm(
        'Valider définitivement les affectations de cette campagne ?',
      )
    ) {
      return;
    }

    await runAction(
      () =>
        apiRequest(
          `/api/workload/campaigns/${selectedCampaignId}/validate`,
          { method: 'POST' },
        ),
      'Affectations validées.',
    );
  }

  if (loading) {
    return (
      <div className="flex min-h-64 items-center justify-center gap-3 text-muted-foreground">
        <Loader2 className="h-5 w-5 animate-spin" />
        Chargement de l’espace département...
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <p className="text-sm font-medium text-primary">
            ESPACE RESPONSABLE
          </p>
          <h1 className="text-2xl font-bold tracking-tight">
            Gestion de la charge pédagogique
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Campagnes, besoins pédagogiques, préférences et affectations des enseignants.
          </p>
        </div>

        <button
          type="button"
          className={secondaryButtonClass}
          onClick={() => {
            void loadBaseData();
            if (selectedCampaignId) {
              void loadCampaignData(selectedCampaignId);
            }
          }}
          disabled={busy}
        >
          <RefreshCw className="h-4 w-4" />
          Actualiser
        </button>
      </div>

      {error ? (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-lg border border-destructive/40 bg-destructive/10 p-3 text-sm text-destructive"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          {error}
        </div>
      ) : null}

      {success ? (
        <div
          role="status"
          className="flex items-center gap-2 rounded-lg border border-green-600/30 bg-green-600/10 p-3 text-sm"
        >
          <CheckCircle2 className="h-4 w-4 text-green-600" />
          {success}
        </div>
      ) : null}

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {[
          {
            label: 'Campagnes',
            value: campaigns.length,
            icon: <CalendarDays className="h-5 w-5" />,
          },
          {
            label: 'Enseignants',
            value: teachers.length,
            icon: <Users className="h-5 w-5" />,
          },
          {
            label: 'Besoins pédagogiques',
            value: needs.length,
            icon: <BookOpen className="h-5 w-5" />,
          },
          {
            label: 'Affectations',
            value: allocations.length,
            icon: <BriefcaseBusiness className="h-5 w-5" />,
          },
        ].map((item) => (
          <div
            key={item.label}
            className="rounded-xl border bg-card p-4"
          >
            <div className="flex items-center justify-between text-muted-foreground">
              <span className="text-sm">{item.label}</span>
              {item.icon}
            </div>
            <p className="mt-2 text-2xl font-bold">{item.value}</p>
          </div>
        ))}
      </div>

      <SectionCard
        title="Campagnes de préférences"
        description="Créez une campagne, suivez son état et clôturez la collecte des préférences."
        icon={<CalendarDays className="h-5 w-5" />}
      >
        <div className="mb-5">
          <label className="mb-1 block text-sm font-medium">
            Campagne sélectionnée
          </label>
          <select
            className={inputClass}
            value={selectedCampaignId}
            onChange={(event) => setSelectedCampaignId(event.target.value)}
          >
            <option value="">Sélectionner une campagne</option>
            {campaigns.map((campaign) => (
              <option key={campaign.id} value={campaign.id}>
                {campaign.title || 'Campagne'} — {campaign.semester || 'Semestre'} —{' '}
                {campaign.status || 'État inconnu'}
              </option>
            ))}
          </select>
        </div>

        {selectedCampaign ? (
          <div className="mb-5 flex flex-col justify-between gap-3 rounded-lg bg-muted/50 p-4 sm:flex-row sm:items-center">
            <div>
              <p className="font-semibold">{selectedCampaign.title}</p>
              <p className="mt-1 text-sm text-muted-foreground">
                {selectedCampaign.semester} · Début :{' '}
                {formatDate(selectedCampaign.startsAt)} · Clôture :{' '}
                {formatDate(selectedCampaign.closesAt)}
              </p>
              <p className="mt-1 text-sm">
                État : <strong>{selectedCampaign.status || 'Inconnu'}</strong>
              </p>
            </div>

            {selectedCampaign.status === 'OPEN' ||
            selectedCampaign.status === 'DRAFT' ? (
              <button
                type="button"
                className={buttonClass}
                onClick={() => void closeCampaign()}
                disabled={busy}
              >
                Clôturer la campagne
              </button>
            ) : null}
          </div>
        ) : (
          <p className="mb-5 text-sm text-muted-foreground">
            Aucune campagne disponible. Créez-en une ci-dessous.
          </p>
        )}

        <form onSubmit={createCampaign} className="grid gap-3 md:grid-cols-2">
          <div className="md:col-span-2">
            <h3 className="font-medium">Créer une campagne</h3>
          </div>

          <input
            className={inputClass}
            placeholder="Titre de la campagne"
            value={campaignForm.title}
            onChange={(event) =>
              setCampaignForm({ ...campaignForm, title: event.target.value })
            }
            required
          />

          <select
            className={inputClass}
            value={campaignForm.semester}
            onChange={(event) =>
              setCampaignForm({
                ...campaignForm,
                semester: event.target.value,
              })
            }
          >
            <option value="S1">Semestre 1</option>
            <option value="S2">Semestre 2</option>
          </select>

          <div>
            <label className="mb-1 block text-xs text-muted-foreground">
              Début de campagne
            </label>
            <input
              className={inputClass}
              type="datetime-local"
              value={campaignForm.startsAt}
              onChange={(event) =>
                setCampaignForm({
                  ...campaignForm,
                  startsAt: event.target.value,
                })
              }
              required
            />
          </div>

          <div>
            <label className="mb-1 block text-xs text-muted-foreground">
              Clôture de campagne
            </label>
            <input
              className={inputClass}
              type="datetime-local"
              value={campaignForm.closesAt}
              onChange={(event) =>
                setCampaignForm({
                  ...campaignForm,
                  closesAt: event.target.value,
                })
              }
              required
            />
          </div>

          <div className="md:col-span-2">
            <button className={buttonClass} type="submit" disabled={busy}>
              <Plus className="h-4 w-4" />
              Créer la campagne
            </button>
          </div>
        </form>
      </SectionCard>

      <SectionCard
        title="Besoins pédagogiques"
        description="Définissez les cours, types de séances et volumes à couvrir pour la campagne sélectionnée."
        icon={<BookOpen className="h-5 w-5" />}
      >
        <form onSubmit={createNeed} className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          <select
            className={inputClass}
            value={needForm.courseId}
            onChange={(event) =>
              setNeedForm({ ...needForm, courseId: event.target.value })
            }
            required
          >
            <option value="">Choisir une matière</option>
            {courses.map((course) => (
              <option key={course.id} value={course.id}>
                {courseLabel(course)}
              </option>
            ))}
          </select>

          <select
            className={inputClass}
            value={needForm.sessionType}
            onChange={(event) =>
              setNeedForm({ ...needForm, sessionType: event.target.value })
            }
          >
            <option value="LECTURE">CM</option>
            <option value="TUTORIAL">TD</option>
            <option value="PRACTICAL">TP</option>
          </select>

          <input
            className={inputClass}
            placeholder="Spécialité"
            value={needForm.specialization}
            onChange={(event) =>
              setNeedForm({
                ...needForm,
                specialization: event.target.value,
              })
            }
            required
          />

          <input
            className={inputClass}
            placeholder="Niveau (ex. L2)"
            value={needForm.level}
            onChange={(event) =>
              setNeedForm({ ...needForm, level: event.target.value })
            }
            required
          />

          <input
            className={inputClass}
            placeholder="Section"
            value={needForm.section}
            onChange={(event) =>
              setNeedForm({ ...needForm, section: event.target.value })
            }
            required
          />

          <input
            className={inputClass}
            type="number"
            min="1"
            placeholder="Nombre de besoins"
            value={needForm.quantity}
            onChange={(event) =>
              setNeedForm({ ...needForm, quantity: event.target.value })
            }
            required
          />

          <input
            className={`${inputClass} md:col-span-2 xl:col-span-3`}
            placeholder="Remarques (facultatif)"
            value={needForm.notes}
            onChange={(event) =>
              setNeedForm({ ...needForm, notes: event.target.value })
            }
          />

          <div className="xl:col-span-3">
            <button
              type="submit"
              className={buttonClass}
              disabled={busy || !selectedCampaignId || courses.length === 0}
            >
              <Plus className="h-4 w-4" />
              Ajouter le besoin
            </button>
            {!selectedCampaignId ? (
              <p className="mt-2 text-xs text-muted-foreground">
                Sélectionnez une campagne avant d’ajouter un besoin.
              </p>
            ) : null}
            {courses.length === 0 ? (
              <p className="mt-2 text-xs text-muted-foreground">
                Aucune matière disponible dans le catalogue.
              </p>
            ) : null}
          </div>
        </form>

        <div className="mt-5 overflow-x-auto">
          <table className="w-full min-w-[980px] text-left text-sm">
            <thead className="border-b text-muted-foreground">
              <tr>
                <th className="py-2 pr-3">Matière</th>
                <th className="py-2 pr-3">Type</th>
                <th className="py-2 pr-3">Spécialité</th>
                <th className="py-2 pr-3">Niveau / Section</th>
                <th className="py-2">Quantité</th>
              </tr>
            </thead>
            <tbody>
              {needs.map((need) => (
                <tr key={need.id} className="border-b last:border-0">
                  <td className="py-3 pr-3">
                    {need.courseName ||
                      courses.find((course) => course.id === need.courseId)?.name ||
                      need.courseId ||
                      '—'}
                  </td>
                  <td className="py-3 pr-3">{need.sessionType || '—'}</td>
                  <td className="py-3 pr-3">{need.specialization || '—'}</td>
                  <td className="py-3 pr-3">
                    {[need.level, need.section].filter(Boolean).join(' / ') || '—'}
                  </td>
                  <td className="py-3">{need.quantity ?? 1}</td>
                </tr>
              ))}
              {needs.length === 0 ? (
                <tr>
                  <td
                    colSpan={5}
                    className="py-5 text-center text-muted-foreground"
                  >
                    Aucun besoin enregistré pour cette campagne.
                  </td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </div>
      </SectionCard>

      <SectionCard
        title="Préférences des enseignants"
        description="Consultez les choix transmis par les enseignants pour la campagne sélectionnée."
        icon={<ClipboardList className="h-5 w-5" />}
      >
        <div className="overflow-x-auto">
          <table className="w-full min-w-[980px] text-left text-sm">
            <thead className="border-b text-muted-foreground">
              <tr>
                <th className="py-2 pr-3">Enseignant</th>
                <th className="py-2 pr-3">Matière</th>
                <th className="py-2 pr-3">Type</th>
                <th className="py-2 pr-3">Public</th>
                <th className="py-2 pr-3">Rang</th>
                <th className="py-2 pr-3">Créneaux préférés</th>
                <th className="py-2 pr-3">Indisponibilités</th>
                <th className="py-2">Remarques</th>
              </tr>
            </thead>
            <tbody>
              {preferences.map((preference) => (
                <tr key={preference.id} className="border-b last:border-0">
                  <td className="py-3 pr-3">
                    {preference.teacherName ||
                      preference.teacherEmail ||
                      'Enseignant'}
                  </td>
                  <td className="py-3 pr-3">
                    {preference.courseName || '—'}
                  </td>
                  <td className="py-3 pr-3">
                    {preference.sessionType || '—'}
                  </td>
                  <td className="py-3 pr-3">
                    {preference.specialization || '—'} · {preference.level || '—'} ·{' '}
                    {preference.section || '—'}
                  </td>
                  <td className="py-3 pr-3">
                    {preference.rank ?? '—'}
                  </td>
                  <td className="py-3 pr-3">
                    {preference.preferredSlots?.join(', ') || '—'}
                  </td>
                  <td className="py-3 pr-3">
                    {preference.unavailableSlots?.join(', ') || '—'}
                  </td>
                  <td className="py-3">
                    {preference.remarks || '—'}
                  </td>
                </tr>
              ))}
              {preferences.length === 0 ? (
                <tr>
                  <td
                    colSpan={8}
                    className="py-5 text-center text-muted-foreground"
                  >
                    Aucune préférence reçue pour cette campagne.
                  </td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </div>
      </SectionCard>

      <SectionCard
        title="Affectation des enseignants"
        description="Affectez les besoins aux enseignants permanents ou aux enseignants vacataires."
        icon={<Users className="h-5 w-5" />}
      >
        <form
          onSubmit={createAllocation}
          className="grid gap-3 md:grid-cols-2 xl:grid-cols-4"
        >
          <select
            className={inputClass}
            value={allocationForm.needId}
            onChange={(event) =>
              setAllocationForm({
                ...allocationForm,
                needId: event.target.value,
              })
            }
            required
          >
            <option value="">Choisir un besoin</option>
            {needs.map((need) => (
              <option key={need.id} value={need.id}>
                {need.courseName ||
                  courses.find((course) => course.id === need.courseId)?.name ||
                  'Matière'}{' '}
                — {need.sessionType} — {need.specialization} — {need.level}
              </option>
            ))}
          </select>

          <select
            className={inputClass}
            value={allocationForm.teacherId}
            onChange={(event) =>
              setAllocationForm({
                ...allocationForm,
                teacherId: event.target.value,
              })
            }
            required
          >
            <option value="">Choisir un enseignant</option>
            {teachers.map((teacher) => (
              <option key={teacher.id} value={teacher.id}>
                {teacherLabel(teacher)}
              </option>
            ))}
          </select>

          <input
            className={inputClass}
            type="number"
            min="1"
            value={allocationForm.assignedCount}
            onChange={(event) =>
              setAllocationForm({
                ...allocationForm,
                assignedCount: event.target.value,
              })
            }
            required
            aria-label="Nombre de besoins affectés"
          />

          <label className="flex items-center gap-2 rounded-md border px-3 py-2 text-sm">
            <input
              type="checkbox"
              checked={allocationForm.isSubstitute}
              onChange={(event) =>
                setAllocationForm({
                  ...allocationForm,
                  isSubstitute: event.target.checked,
                })
              }
            />
            Enseignant vacataire
          </label>

          <div className="xl:col-span-4">
            <button
              type="submit"
              className={buttonClass}
              disabled={
                busy ||
                !selectedCampaignId ||
                needs.length === 0 ||
                teachers.length === 0
              }
            >
              <Plus className="h-4 w-4" />
              Enregistrer l’affectation
            </button>
          </div>
        </form>

        <div className="mt-5 overflow-x-auto">
          <table className="w-full min-w-[600px] text-left text-sm">
            <thead className="border-b text-muted-foreground">
              <tr>
                <th className="py-2 pr-3">Enseignant</th>
                <th className="py-2 pr-3">Matière</th>
                <th className="py-2 pr-3">Nombre</th>
                <th className="py-2 pr-3">Statut</th>
                <th className="py-2">Validation</th>
              </tr>
            </thead>
            <tbody>
              {allocations.map((allocation) => (
                <tr key={allocation.id} className="border-b last:border-0">
                  <td className="py-3 pr-3">
                    {allocation.teacherName ||
                      teachers.find(
                        (teacher) => teacher.id === allocation.teacherId,
                      )
                        ? teacherLabel(
                            teachers.find(
                              (teacher) => teacher.id === allocation.teacherId,
                            )!,
                          )
                        : allocation.teacherId || '—'}
                  </td>
                  <td className="py-3 pr-3">
                    {allocation.courseName ||
                      needs.find((need) => need.id === allocation.needId)
                        ?.courseName ||
                      '—'}
                  </td>
                  <td className="py-3 pr-3">
                    {allocation.assignedCount ?? 1}
                  </td>
                  <td className="py-3 pr-3">
                    {allocation.isSubstitute === true ||
                    allocation.isSubstitute === 'true'
                      ? 'Vacataire'
                      : 'Permanent'}
                  </td>
                  <td className="py-3">
                    {allocation.status || 'DRAFT'}
                  </td>
                </tr>
              ))}
              {allocations.length === 0 ? (
                <tr>
                  <td
                    colSpan={5}
                    className="py-5 text-center text-muted-foreground"
                  >
                    Aucune affectation enregistrée.
                  </td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </div>

        <div className="mt-4">
          <button
            type="button"
            className={buttonClass}
            onClick={() => void validateAllocations()}
            disabled={
              busy ||
              !selectedCampaignId ||
              allocations.length === 0 ||
              selectedCampaign?.status === 'VALIDATED'
            }
          >
            <CheckCircle2 className="h-4 w-4" />
            Valider les affectations
          </button>
        </div>
      </SectionCard>

      <SectionCard
        title="Paramètres de charge pédagogique"
        description="Configurez les coefficients TD/TP et la durée de référence d’une séance."
        icon={<BriefcaseBusiness className="h-5 w-5" />}
      >
        <form onSubmit={saveSettings} className="grid gap-3 md:grid-cols-3">
          <div>
            <label className="mb-1 block text-sm font-medium">
              Coefficient TD
            </label>
            <input
              className={inputClass}
              type="number"
              min="0"
              step="0.1"
              value={settingsForm.tdWeight}
              onChange={(event) =>
                setSettingsForm({
                  ...settingsForm,
                  tdWeight: event.target.value,
                })
              }
              placeholder="À configurer"
            />
          </div>

          <div>
            <label className="mb-1 block text-sm font-medium">
              Coefficient TP
            </label>
            <input
              className={inputClass}
              type="number"
              min="0"
              step="0.1"
              value={settingsForm.tpWeight}
              onChange={(event) =>
                setSettingsForm({
                  ...settingsForm,
                  tpWeight: event.target.value,
                })
              }
              placeholder="À configurer"
            />
          </div>

          <div>
            <label className="mb-1 block text-sm font-medium">
              Durée d’une séance (heures)
            </label>
            <input
              className={inputClass}
              type="number"
              min="0.5"
              step="0.5"
              value={settingsForm.sessionDurationHours}
              onChange={(event) =>
                setSettingsForm({
                  ...settingsForm,
                  sessionDurationHours: event.target.value,
                })
              }
              required
            />
          </div>

          <div className="md:col-span-3">
            <button type="submit" className={buttonClass} disabled={busy}>
              Enregistrer les paramètres
            </button>
          </div>
        </form>
      </SectionCard>

      <SectionCard
        title="Références de charge des enseignants"
        description="Définissez le grade, le statut et le volume horaire de référence de chaque enseignant."
        icon={<Users className="h-5 w-5" />}
      >
        <form
          onSubmit={saveTeacherProfile}
          className="grid gap-3 md:grid-cols-2 xl:grid-cols-4"
        >
          <select
            className={inputClass}
            value={teacherProfileForm.teacherId}
            onChange={(event) =>
              setTeacherProfileForm({
                ...teacherProfileForm,
                teacherId: event.target.value,
              })
            }
            required
          >
            <option value="">Choisir un enseignant</option>
            {teachers.map((teacher) => (
              <option key={teacher.id} value={teacher.id}>
                {teacherLabel(teacher)}
              </option>
            ))}
          </select>

          <input
            className={inputClass}
            placeholder="Grade"
            value={teacherProfileForm.grade}
            onChange={(event) =>
              setTeacherProfileForm({
                ...teacherProfileForm,
                grade: event.target.value,
              })
            }
            required
          />

          <select
            className={inputClass}
            value={teacherProfileForm.employmentType}
            onChange={(event) =>
              setTeacherProfileForm({
                ...teacherProfileForm,
                employmentType: event.target.value,
              })
            }
          >
            <option value="PERMANENT">Permanent</option>
            <option value="SUBSTITUTE">Vacataire</option>
          </select>

          <input
            className={inputClass}
            type="number"
            min="0"
            step="0.5"
            placeholder="Heures de référence"
            value={teacherProfileForm.referenceHours}
            onChange={(event) =>
              setTeacherProfileForm({
                ...teacherProfileForm,
                referenceHours: event.target.value,
              })
            }
          />

          <div className="xl:col-span-4">
            <button type="submit" className={buttonClass} disabled={busy}>
              Enregistrer le profil enseignant
            </button>
          </div>
        </form>
      </SectionCard>

      {busy ? (
        <p className="flex items-center gap-2 text-sm text-muted-foreground">
          <Loader2 className="h-4 w-4 animate-spin" />
          Enregistrement en cours...
        </p>
      ) : null}
    </div>
  );
}


