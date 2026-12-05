import { Loader2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import DepartmentsPanel from '@/components/admin/DepartmentsPanel';
import ResourcesPanel from '@/components/admin/ResourcesPanel';
import UserManagementPanel from '@/components/admin/UserManagementPanel';
import { PageHeader } from '@/components/ui/page';
import { useI18n } from '@/i18n/I18nProvider';
import type { TranslationKey } from '@/i18n/translations';
import { apiRequest } from '@/lib/api';
import { useAppContext } from '@/lib/app-context';
import { isAdminRole, type AppUser, type Department } from '@/lib/types';

type Tab = 'users' | 'departments' | 'resources';

const tabLabels: Record<Tab, TranslationKey> = {
  users: 'admin.accounts',
  departments: 'admin.departments',
  resources: 'admin.resources',
};

export default function AdminPage() {
  const { me } = useAppContext();
  const { t } = useI18n();
  const [users, setUsers] = useState<AppUser[]>([]);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [tab, setTab] = useState<Tab>('users');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);

  useEffect(() => {
    if (!isAdminRole(me.role)) {
      return;
    }

    let cancelled = false;

    async function load() {
      setLoading(true);
      setError(null);
      try {
        const [usersResult, departmentsResult] = await Promise.all([
          apiRequest<{ users: AppUser[] }>('/api/users'),
          apiRequest<{ departments: Department[] }>('/api/departments'),
        ]);
        if (!cancelled) {
          setUsers(usersResult.users);
          setDepartments(departmentsResult.departments);
        }
      } catch (loadError) {
        if (!cancelled) {
          setError(loadError instanceof Error ? loadError.message : t('admin.loadError'));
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
  }, [me.role, refreshKey, t]);

  if (!isAdminRole(me.role)) {
    return (
      <div className="rounded-lg border bg-card p-6 text-sm text-muted-foreground">
        {t('admin.restricted')}
      </div>
    );
  }

  function refresh() {
    setRefreshKey((value) => value + 1);
  }

  return (
    <div className="space-y-6">
      <PageHeader title={t('admin.title')} />
      <div className="flex flex-wrap gap-2 border-b pb-2">
        {(Object.keys(tabLabels) as Tab[]).map((entry) => (
          <button
            key={entry}
            type="button"
            onClick={() => setTab(entry)}
            aria-pressed={tab === entry}
            className={`rounded-md px-3 py-1.5 text-sm font-medium transition-colors ${
              tab === entry
                ? 'bg-primary text-primary-foreground'
                : 'text-muted-foreground hover:bg-accent hover:text-accent-foreground'
            }`}
          >
            {t(tabLabels[entry])}
          </button>
        ))}
      </div>

      {error ? (
        <div
          role="alert"
          className="rounded-md border border-destructive/50 bg-destructive/10 p-3 text-sm text-destructive"
        >
          {error}
        </div>
      ) : null}

      {loading ? (
        <div className="flex justify-center py-10">
          <Loader2
            className="animate-spin text-muted-foreground"
            aria-label={t('common.loading')}
          />
        </div>
      ) : (
        <>
          {tab === 'users' ? (
            <UserManagementPanel
              actor={me}
              users={users}
              departments={departments}
              onRefresh={refresh}
            />
          ) : null}
          {tab === 'departments' ? (
            <DepartmentsPanel actor={me} departments={departments} onRefresh={refresh} />
          ) : null}
          {tab === 'resources' ? <ResourcesPanel actor={me} departments={departments} /> : null}
        </>
      )}
    </div>
  );
}
