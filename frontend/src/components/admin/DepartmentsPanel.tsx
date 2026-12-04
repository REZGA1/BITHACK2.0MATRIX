import { Loader2, Plus } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useI18n } from '@/i18n/I18nProvider';
import { apiRequest } from '@/lib/api';
import type { AppUser, Department } from '@/lib/types';

type DepartmentsPanelProps = {
  actor: AppUser;
  departments: Department[];
  onRefresh: () => void;
};

export default function DepartmentsPanel({ actor, departments, onRefresh }: DepartmentsPanelProps) {
  const { t } = useI18n();
  const [departmentName, setDepartmentName] = useState('');
  const [groupDrafts, setGroupDrafts] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const isDoyen = actor.role === 'DOYEN';

  async function createDepartment(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setBusy(true);
    try {
      await apiRequest<{ department: Department }>('/api/departments', {
        method: 'POST',
        data: { name: departmentName },
      });
      setDepartmentName('');
      onRefresh();
    } catch (createError) {
      setError(
        createError instanceof Error ? createError.message : t('departmentsPanel.createError'),
      );
    } finally {
      setBusy(false);
    }
  }

  async function createGroup(event: FormEvent<HTMLFormElement>, departmentId: string) {
    event.preventDefault();
    const name = groupDrafts[departmentId] ?? '';
    setError(null);
    setBusy(true);
    try {
      await apiRequest(`/api/departments/${departmentId}/groups`, {
        method: 'POST',
        data: { name },
      });
      setGroupDrafts((current) => ({ ...current, [departmentId]: '' }));
      onRefresh();
    } catch (createError) {
      setError(
        createError instanceof Error ? createError.message : t('departmentsPanel.createError'),
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-lg font-semibold">{t('departmentsPanel.title')}</h2>
        <p className="text-sm text-muted-foreground">
          {isDoyen ? t('departmentsPanel.subtitleDoyen') : t('departmentsPanel.subtitleChef')}
        </p>
      </div>

      {error ? (
        <div
          role="alert"
          className="rounded-md border border-destructive/50 bg-destructive/10 p-3 text-sm text-destructive"
        >
          {error}
        </div>
      ) : null}

      {isDoyen ? (
        <form
          onSubmit={createDepartment}
          className="flex flex-wrap items-end gap-3 rounded-lg border bg-card p-4"
        >
          <div className="min-w-56 flex-1 space-y-2">
            <Label htmlFor="new-department">{t('departmentsPanel.newDepartment')}</Label>
            <Input
              id="new-department"
              value={departmentName}
              onChange={(event) => setDepartmentName(event.target.value)}
              placeholder={t('departmentsPanel.departmentName')}
              required
            />
          </div>
          <Button type="submit" disabled={busy}>
            {busy ? <Loader2 className="animate-spin" /> : <Plus />}
            {t('departmentsPanel.createDepartment')}
          </Button>
        </form>
      ) : null}

      <div className="grid gap-4 lg:grid-cols-2">
        {departments.map((department) => (
          <div key={department.id} className="space-y-4 rounded-lg border bg-card p-4">
            <div>
              <h3 className="font-semibold">{department.name}</h3>
              <p className="text-sm text-muted-foreground">
                {t('departmentsPanel.chef', {
                  name: department.chefName ?? t('departmentsPanel.noChef'),
                })}
              </p>
            </div>

            <div className="space-y-2">
              <p className="text-xs uppercase tracking-wide text-muted-foreground">
                {t('departmentsPanel.groups')}
              </p>
              <div className="flex flex-wrap gap-2">
                {department.groups.length > 0 ? (
                  department.groups.map((group) => (
                    <span
                      key={group.id}
                      className="rounded-full border bg-muted/40 px-2.5 py-0.5 text-xs"
                    >
                      {group.name}
                    </span>
                  ))
                ) : (
                  <span className="text-sm text-muted-foreground">
                    {t('departmentsPanel.noGroup')}
                  </span>
                )}
              </div>
            </div>

            <form
              onSubmit={(event) => createGroup(event, department.id)}
              className="flex flex-wrap items-end gap-2"
            >
              <div className="min-w-40 flex-1 space-y-1">
                <Label htmlFor={`group-${department.id}`}>{t('departmentsPanel.newGroup')}</Label>
                <Input
                  id={`group-${department.id}`}
                  value={groupDrafts[department.id] ?? ''}
                  onChange={(event) =>
                    setGroupDrafts((current) => ({
                      ...current,
                      [department.id]: event.target.value,
                    }))
                  }
                  placeholder={t('departmentsPanel.groupName')}
                  required
                />
              </div>
              <Button type="submit" variant="outline" disabled={busy}>
                <Plus /> {t('departmentsPanel.add')}
              </Button>
            </form>
          </div>
        ))}
        {departments.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            {t('departmentsPanel.noDepartmentAvailable')}
          </p>
        ) : null}
      </div>
    </div>
  );
}
