import { CalendarDays, Loader2, Pencil, Trash2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { ErrorAlert } from '@/components/ui/error-alert';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select } from '@/components/ui/select';
import { useI18n } from '@/i18n/I18nProvider';
import { apiRequest } from '@/lib/api';
import { useAppContext } from '@/lib/app-context';
import { formatDate } from '@/lib/format';
import type { CalendarEntry, CalendarEntryType } from '@/lib/types';

type CalendarForm = {
  name: string;
  type: CalendarEntryType;
  startsAt: string;
  endsAt: string;
};

const EMPTY_FORM: CalendarForm = {
  name: '',
  type: 'SEMESTER',
  startsAt: '',
  endsAt: '',
};

function toDateInput(value: string): string {
  return value.slice(0, 10);
}

function toIso(value: string, endOfDay: boolean): string {
  return new Date(`${value}T${endOfDay ? '23:59:59' : '00:00:00'}`).toISOString();
}

export default function CalendarPage() {
  const { me } = useAppContext();
  const { t } = useI18n();
  const [entries, setEntries] = useState<CalendarEntry[]>([]);
  const [form, setForm] = useState<CalendarForm>(EMPTY_FORM);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  async function load() {
    setLoading(true);
    setError(null);
    try {
      const data = await apiRequest<{ entries: CalendarEntry[] }>('/api/calendar/entries');
      setEntries(data.entries);
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : t('calendar.loadError'));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [me.role]);

  function reset() {
    setForm(EMPTY_FORM);
    setEditingId(null);
  }

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    setSuccess(null);
    try {
      const payload = {
        name: form.name.trim(),
        type: form.type,
        startsAt: toIso(form.startsAt, false),
        endsAt: toIso(form.endsAt, true),
      };
      if (editingId) {
        await apiRequest(`/api/calendar/entries/${editingId}`, { method: 'PUT', data: payload });
        setSuccess(t('calendar.updated'));
      } else {
        await apiRequest('/api/calendar/entries', { method: 'POST', data: payload });
        setSuccess(t('calendar.created'));
      }
      reset();
      await load();
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : t('calendar.saveError'));
    } finally {
      setBusy(false);
    }
  }

  function edit(entry: CalendarEntry) {
    setEditingId(entry.id);
    setForm({
      name: entry.name,
      type: entry.type,
      startsAt: toDateInput(entry.startsAt),
      endsAt: toDateInput(entry.endsAt),
    });
    setSuccess(null);
  }

  async function remove(entry: CalendarEntry) {
    if (!window.confirm(t('calendar.confirmDelete', { name: entry.name }))) {
      return;
    }
    setBusy(true);
    setError(null);
    setSuccess(null);
    try {
      await apiRequest(`/api/calendar/entries/${entry.id}`, { method: 'DELETE' });
      setSuccess(t('calendar.deleted'));
      if (editingId === entry.id) {
        reset();
      }
      await load();
    } catch (removeError) {
      setError(removeError instanceof Error ? removeError.message : t('calendar.deleteError'));
    } finally {
      setBusy(false);
    }
  }

  const canManage = me.role === 'RECTORAT';

  return (
    <div className="space-y-4">
      <div>
        <h2 className="flex items-center gap-2 text-lg font-semibold">
          <CalendarDays size={20} /> {t('calendar.title')}
        </h2>
        <p className="text-sm text-muted-foreground">{t('calendar.subtitle')}</p>
      </div>

      {error ? <ErrorAlert message={error} /> : null}
      {success ? (
        <p className="rounded-md border border-emerald-500/30 bg-emerald-500/10 p-3 text-sm text-emerald-700 dark:text-emerald-300">
          {success}
        </p>
      ) : null}

      {canManage ? (
        <Card>
          <CardHeader>
            <CardTitle>{editingId ? t('calendar.editTitle') : t('calendar.addTitle')}</CardTitle>
          </CardHeader>
          <CardContent>
            <form className="grid gap-4 sm:grid-cols-2" onSubmit={submit}>
              <div className="space-y-2 sm:col-span-2">
                <Label htmlFor="calendar-name">{t('calendar.name')}</Label>
                <Input
                  id="calendar-name"
                  value={form.name}
                  onChange={(event) =>
                    setForm((current) => ({ ...current, name: event.target.value }))
                  }
                  required
                  maxLength={120}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="calendar-type">{t('calendar.type')}</Label>
                <Select
                  id="calendar-type"
                  value={form.type}
                  onChange={(event) =>
                    setForm((current) => ({
                      ...current,
                      type: event.target.value as CalendarEntryType,
                    }))
                  }
                >
                  <option value="SEMESTER">{t('calendar.type.SEMESTER')}</option>
                  <option value="HOLIDAY">{t('calendar.type.HOLIDAY')}</option>
                  <option value="VACATION">{t('calendar.type.VACATION')}</option>
                  <option value="RAMADAN">{t('calendar.type.RAMADAN')}</option>
                  <option value="EXAM">{t('calendar.type.EXAM')}</option>
                </Select>
              </div>
              <div className="space-y-2">
                <Label htmlFor="calendar-start">{t('calendar.startsAt')}</Label>
                <Input
                  id="calendar-start"
                  type="date"
                  value={form.startsAt}
                  onChange={(event) =>
                    setForm((current) => ({ ...current, startsAt: event.target.value }))
                  }
                  required
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="calendar-end">{t('calendar.endsAt')}</Label>
                <Input
                  id="calendar-end"
                  type="date"
                  value={form.endsAt}
                  onChange={(event) =>
                    setForm((current) => ({ ...current, endsAt: event.target.value }))
                  }
                  required
                />
              </div>
              <div className="flex items-end gap-2">
                <Button type="submit" disabled={busy}>
                  {busy ? <Loader2 className="animate-spin" /> : null}
                  {editingId ? t('common.save') : t('calendar.add')}
                </Button>
                {editingId ? (
                  <Button type="button" variant="outline" onClick={reset} disabled={busy}>
                    {t('common.cancel')}
                  </Button>
                ) : null}
              </div>
            </form>
          </CardContent>
        </Card>
      ) : null}

      <Card>
        <CardHeader>
          <CardTitle>{t('calendar.entries')}</CardTitle>
        </CardHeader>
        <CardContent>
          {loading ? (
            <div className="flex justify-center py-8">
              <Loader2 className="animate-spin text-muted-foreground" />
            </div>
          ) : entries.length === 0 ? (
            <p className="text-sm text-muted-foreground">{t('calendar.none')}</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b text-left">
                    <th className="px-2 py-2">{t('calendar.name')}</th>
                    <th className="px-2 py-2">{t('calendar.type')}</th>
                    <th className="px-2 py-2">{t('calendar.startsAt')}</th>
                    <th className="px-2 py-2">{t('calendar.endsAt')}</th>
                    {canManage ? <th className="px-2 py-2" /> : null}
                  </tr>
                </thead>
                <tbody>
                  {entries.map((entry) => (
                    <tr key={entry.id} className="border-b last:border-0">
                      <td className="px-2 py-2 font-medium">{entry.name}</td>
                      <td className="px-2 py-2">{t(`calendar.type.${entry.type}`)}</td>
                      <td className="px-2 py-2">{formatDate(entry.startsAt)}</td>
                      <td className="px-2 py-2">{formatDate(entry.endsAt)}</td>
                      {canManage ? (
                        <td className="px-2 py-2">
                          <div className="flex justify-end gap-1">
                            <Button
                              type="button"
                              size="sm"
                              variant="ghost"
                              onClick={() => edit(entry)}
                              aria-label={t('calendar.edit')}
                            >
                              <Pencil />
                            </Button>
                            <Button
                              type="button"
                              size="sm"
                              variant="ghost"
                              onClick={() => void remove(entry)}
                              aria-label={t('calendar.delete')}
                              disabled={busy}
                            >
                              <Trash2 />
                            </Button>
                          </div>
                        </td>
                      ) : null}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
