import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { Check, Loader2, RefreshCw } from 'lucide-react';
import { useAppContext } from '@/lib/app-context';
import { apiRequest } from '@/lib/api';

type Campaign = {
  id: string;
  title: string;
  semester: string;
  status: string;
  startsAt: string;
  closesAt: string;
};

type TeachingNeed = {
  id: string;
  courseId: string;
  courseCode: string;
  courseName: string;
  sessionType: 'LECTURE' | 'TUTORIAL' | 'PRACTICAL';
  specialization: string;
  level: string;
  section: string;
  quantity: number;
  notes: string | null;
};

type Preference = {
  courseId: string;
  sessionType: TeachingNeed['sessionType'];
  specialization: string;
  level: string;
  section?: string;
  rank: number;
  preferredSlots: string[];
  unavailableSlots: string[];
  remarks: string | null;
};

type SlotInput = { preferred: string; unavailable: string; remarks: string };

const inputClass =
  'w-full rounded-md border border-input bg-background px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-ring';

function slotInput(value: unknown): SlotInput {
  if (!value || typeof value !== 'object') {
    return { preferred: '', unavailable: '', remarks: '' };
  }
  const item = value as Partial<SlotInput>;
  return {
    preferred: item.preferred ?? '',
    unavailable: item.unavailable ?? '',
    remarks: item.remarks ?? '',
  };
}

function parseSlots(value: string): string[] {
  return value
    .split(',')
    .map((slot) => slot.trim())
    .filter(Boolean);
}

function formatDate(value: string): string {
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? value
    : date.toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
}

export default function TeacherWorkloadPreferencesPage() {
  const { me } = useAppContext();
  const [campaigns, setCampaigns] = useState<Campaign[]>([]);
  const [refreshKey, setRefreshKey] = useState(0);
  const [selectedId, setSelectedId] = useState('');
  const [needs, setNeeds] = useState<TeachingNeed[]>([]);
  const [selectedNeedIds, setSelectedNeedIds] = useState<string[]>([]);
  const [slots, setSlots] = useState<Record<string, SlotInput>>({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const selectedCampaign = useMemo(
    () => campaigns.find((campaign) => campaign.id === selectedId),
    [campaigns, selectedId],
  );
  const canSubmit = Boolean(
    selectedCampaign &&
      selectedCampaign.status === 'OPEN' &&
      Date.now() >= new Date(selectedCampaign.startsAt).getTime() &&
      Date.now() <= new Date(selectedCampaign.closesAt).getTime(),
  );

  useEffect(() => {
    let cancelled = false;
    async function loadCampaigns() {
      setLoading(true);
      setError('');
      try {
        const result = await apiRequest<Campaign[]>('/api/workload/campaigns');
        if (!cancelled) {
          setCampaigns(result);
          setSelectedId((current) =>
            result.some((campaign) => campaign.id === current)
              ? current
              : (result[0]?.id ?? ''),
          );
        }
      } catch (loadError) {
        if (!cancelled) {
          setError(loadError instanceof Error ? loadError.message : 'Impossible de charger les campagnes.');
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    void loadCampaigns();
    return () => {
      cancelled = true;
    };
  }, [refreshKey]);

  useEffect(() => {
    let cancelled = false;
    async function loadCampaignNeeds() {
      setNeeds([]);
      setSelectedNeedIds([]);
      setSlots({});
      setSuccess('');
      if (!selectedId) return;
      try {
        const [needResult, preferenceResult] = await Promise.all([
          apiRequest<TeachingNeed[]>(`/api/workload/campaigns/${selectedId}/needs`),
          apiRequest<Preference[]>(`/api/workload/campaigns/${selectedId}/my-preferences`),
        ]);
        if (cancelled) return;
        setNeeds(needResult);
        const orderedNeeds = preferenceResult
          .slice()
          .sort((a, b) => a.rank - b.rank)
          .map((preference) =>
            needResult.find(
              (need) =>
                need.courseId === preference.courseId &&
                need.sessionType === preference.sessionType &&
                need.specialization === preference.specialization &&
                need.level === preference.level &&
                (!preference.section || need.section === preference.section),
            )?.id,
          )
          .filter(
            (id, index, ids): id is string =>
              Boolean(id) && ids.indexOf(id) === index,
          );
        setSelectedNeedIds(orderedNeeds);
        const initialSlots: Record<string, SlotInput> = {};
        for (const preference of preferenceResult) {
          const need = needResult.find(
            (item) =>
              item.courseId === preference.courseId &&
              item.sessionType === preference.sessionType &&
              item.specialization === preference.specialization &&
              item.level === preference.level &&
              (!preference.section || item.section === preference.section),
          );
          if (need) {
            initialSlots[need.id] = {
              preferred: preference.preferredSlots.join(', '),
              unavailable: preference.unavailableSlots.join(', '),
              remarks: preference.remarks ?? '',
            };
          }
        }
        setSlots(initialSlots);
      } catch (loadError) {
        if (!cancelled) {
          setError(loadError instanceof Error ? loadError.message : 'Impossible de charger les besoins.');
        }
      }
    }
    void loadCampaignNeeds();
    return () => {
      cancelled = true;
    };
  }, [selectedId]);

  function toggleNeed(needId: string) {
    setSelectedNeedIds((current) =>
      current.includes(needId)
        ? current.filter((id) => id !== needId)
        : [...current, needId],
    );
    setSlots((current) => ({ ...current, [needId]: slotInput(current[needId]) }));
  }

  function updateSlot(needId: string, key: keyof SlotInput, value: string) {
    setSlots((current) => ({
      ...current,
      [needId]: { ...slotInput(current[needId]), [key]: value },
    }));
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError('');
    setSuccess('');
    if (!canSubmit || !selectedCampaign) {
      setError('Cette campagne n’accepte pas de nouvelles réponses actuellement.');
      return;
    }
    if (selectedNeedIds.length < 3) {
      setError('Sélectionnez au moins trois préférences, dans l’ordre souhaité.');
      return;
    }
    const selectedNeeds = selectedNeedIds
      .map((id) => needs.find((need) => need.id === id))
      .filter((need): need is TeachingNeed => Boolean(need));
    setSaving(true);
    try {
      await apiRequest(`/api/workload/campaigns/${selectedCampaign.id}/preferences`, {
        method: 'POST',
        data: {
          preferences: selectedNeeds.map((need, index) => {
            const input = slotInput(slots[need.id]);
            return {
              courseId: need.courseId,
              sessionType: need.sessionType,
              specialization: need.specialization,
              level: need.level,
              rank: index + 1,
              preferredSlots: parseSlots(input.preferred),
              unavailableSlots: parseSlots(input.unavailable),
              remarks: input.remarks,
            };
          }),
        },
      });
      setSuccess('Vos préférences ont été enregistrées. Vous pouvez les modifier avant la clôture.');
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : 'Impossible d’enregistrer les préférences.');
    } finally {
      setSaving(false);
    }
  }

  if (me.role !== 'TEACHER') {
    return <p className="rounded-lg border p-4 text-sm">Cette page est réservée aux enseignants.</p>;
  }

  return (
    <div className="space-y-5">
      <header>
        <h1 className="text-2xl font-semibold">Mes préférences pédagogiques</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Consultez les campagnes de votre département et classez les besoins par ordre de préférence.
        </p>
      </header>

      {error ? <p role="alert" className="rounded-md border border-destructive/40 bg-destructive/5 p-3 text-sm text-destructive">{error}</p> : null}
      {success ? <p role="status" className="rounded-md border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">{success}</p> : null}

      <section className="rounded-xl border bg-card p-5 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-semibold">Campagnes de votre département</h2>
            <p className="mt-1 text-sm text-muted-foreground">Choisissez une campagne pour voir les besoins publiés.</p>
          </div>
          <button
            type="button"
            className="inline-flex items-center gap-2 rounded-md border px-3 py-2 text-sm hover:bg-accent disabled:opacity-50"
            onClick={() => setRefreshKey((value) => value + 1)}
            disabled={loading}
          >
            {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />}
            Actualiser
          </button>
        </div>

        {loading ? <p className="mt-4 text-sm text-muted-foreground">Chargement...</p> : null}
        {!loading && campaigns.length === 0 ? (
          <p className="mt-4 rounded-md bg-muted p-4 text-sm text-muted-foreground">Aucune campagne publiée pour votre département.</p>
        ) : null}
        {campaigns.length > 0 ? (
          <label className="mt-4 block space-y-1 text-sm font-medium">
            Campagne
            <select className={inputClass} value={selectedId} onChange={(event) => setSelectedId(event.target.value)}>
              {campaigns.map((campaign) => (
                <option key={campaign.id} value={campaign.id}>
                  {campaign.title} · {campaign.semester} · {campaign.status}
                </option>
              ))}
            </select>
          </label>
        ) : null}

        {selectedCampaign ? (
          <p className="mt-3 text-sm text-muted-foreground">
            Réponses du {formatDate(selectedCampaign.startsAt)} au {formatDate(selectedCampaign.closesAt)}.
          </p>
        ) : null}
      </section>

      {selectedCampaign ? (
        <form onSubmit={submit} className="space-y-4">
          {needs.length === 0 ? (
            <section className="rounded-xl border bg-card p-5 text-sm text-muted-foreground">
              Aucun besoin pédagogique n’a encore été publié dans cette campagne.
            </section>
          ) : null}
          {needs.map((need) => {
            const rank = selectedNeedIds.indexOf(need.id);
            const selected = rank >= 0;
            const slot = slotInput(slots[need.id]);
            return (
              <section key={need.id} className={`rounded-xl border bg-card p-5 shadow-sm ${selected ? 'border-primary/50' : ''}`}>
                <label className="flex cursor-pointer items-start gap-3">
                  <input
                    type="checkbox"
                    checked={selected}
                    disabled={!canSubmit}
                    onChange={() => toggleNeed(need.id)}
                    className="mt-1 h-4 w-4 accent-primary"
                  />
                  <span className="min-w-0 flex-1">
                    <span className="flex flex-wrap items-center gap-2 font-semibold">
                      {need.courseCode} · {need.courseName}
                      {selected ? <span className="rounded-full bg-primary/10 px-2 py-0.5 text-xs text-primary">Rang {rank + 1}</span> : null}
                    </span>
                    <span className="mt-1 block text-sm text-muted-foreground">
                      {need.sessionType} · {need.specialization}, niveau {need.level}, section {need.section} · {need.quantity} groupe(s)
                    </span>
                    {need.notes ? <span className="mt-1 block text-sm text-muted-foreground">{need.notes}</span> : null}
                  </span>
                </label>
                {selected ? (
                  <div className="mt-4 grid gap-3 border-t pt-4 md:grid-cols-2">
                    <label className="space-y-1 text-sm">
                      Créneaux préférés <span className="text-muted-foreground">(séparés par des virgules)</span>
                      <input className={inputClass} value={slot.preferred} disabled={!canSubmit} onChange={(event) => updateSlot(need.id, 'preferred', event.target.value)} placeholder="Dimanche matin, mardi après-midi" />
                    </label>
                    <label className="space-y-1 text-sm">
                      Indisponibilités <span className="text-muted-foreground">(séparées par des virgules)</span>
                      <input className={inputClass} value={slot.unavailable} disabled={!canSubmit} onChange={(event) => updateSlot(need.id, 'unavailable', event.target.value)} placeholder="Lundi matin" />
                    </label>
                    <label className="space-y-1 text-sm md:col-span-2">
                      Remarque facultative
                      <textarea className={inputClass} rows={2} value={slot.remarks} disabled={!canSubmit} onChange={(event) => updateSlot(need.id, 'remarks', event.target.value)} />
                    </label>
                  </div>
                ) : null}
              </section>
            );
          })}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border bg-card p-4">
            <p className="text-sm text-muted-foreground">{selectedNeedIds.length} préférence(s) sélectionnée(s), classées par ordre de sélection. Trois au minimum sont requises.</p>
            <button type="submit" disabled={saving || !canSubmit || needs.length === 0} className="inline-flex items-center gap-2 rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50">
              {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}
              Enregistrer mes préférences
            </button>
          </div>
          {!canSubmit ? <p className="text-sm text-amber-800">La période de réponse n’est pas ouverte ou est terminée.</p> : null}
        </form>
      ) : null}
    </div>
  );
}
