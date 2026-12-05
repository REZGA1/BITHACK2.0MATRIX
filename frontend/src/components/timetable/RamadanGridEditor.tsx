import { Loader2, Save } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { ErrorAlert } from '@/components/ui/error-alert';
import { Input } from '@/components/ui/input';
import { useI18n } from '@/i18n/I18nProvider';
import { apiRequest } from '@/lib/api';
import type { TimeSlot } from '@/lib/time-grid';

const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

function parseSlots(value: string): TimeSlot[] | null {
  const entries = value
    .split(',')
    .map((entry) => entry.trim())
    .filter(Boolean);
  if (entries.length === 0) {
    return [];
  }
  const slots: TimeSlot[] = [];
  for (const entry of entries) {
    const [start, end] = entry.split('-').map((part) => part.trim());
    if (!start || !end || !TIME.test(start) || !TIME.test(end) || end <= start) {
      return null;
    }
    slots.push({ start, end });
  }
  return slots;
}

// N1: the Chef configures the Ramadan grid once; the server applies it
// automatically to sessions dated inside the RAMADAN calendar entry.
export default function RamadanGridEditor() {
  const { t } = useI18n();
  const [value, setValue] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    let cancelled = false;
    void apiRequest<{ ramadanSlots: TimeSlot[] }>('/api/timetable/grid')
      .then((grid) => {
        if (!cancelled) {
          setValue(grid.ramadanSlots.map((slot) => `${slot.start}-${slot.end}`).join(', '));
        }
      })
      .catch((loadError) => {
        if (!cancelled) {
          setError(loadError instanceof Error ? loadError.message : t('common.error'));
        }
      })
      .finally(() => {
        if (!cancelled) {
          setLoading(false);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [t]);

  async function save() {
    const slots = parseSlots(value);
    if (!slots) {
      setSaved(false);
      setError(t('timetable.ramadanGridInvalid'));
      return;
    }
    setSaving(true);
    setError(null);
    setSaved(false);
    try {
      await apiRequest('/api/teaching/settings', {
        method: 'PATCH',
        data: { ramadanSlots: slots },
      });
      setSaved(true);
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : t('common.error'));
    } finally {
      setSaving(false);
    }
  }

  return (
    <details className="rounded-lg border bg-card p-3 text-sm">
      <summary className="cursor-pointer font-medium">{t('timetable.ramadanGrid')}</summary>
      <p className="mt-2 text-xs text-muted-foreground">{t('timetable.ramadanGridHint')}</p>
      {loading ? (
        <Loader2 className="mt-2 animate-spin text-muted-foreground" />
      ) : (
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <Input
            value={value}
            onChange={(event) => setValue(event.target.value)}
            placeholder="09:00-10:30, 10:40-12:10"
            className="min-w-64 flex-1"
            aria-label={t('timetable.ramadanGrid')}
          />
          <Button type="button" size="sm" onClick={save} disabled={saving}>
            {saving ? <Loader2 className="animate-spin" /> : <Save />}
            {t('common.save')}
          </Button>
        </div>
      )}
      <ErrorAlert message={error} className="mt-2" />
      {saved ? (
        <p className="mt-2 text-xs text-emerald-700 dark:text-emerald-300">
          {t('timetable.ramadanGridSaved')}
        </p>
      ) : null}
    </details>
  );
}
