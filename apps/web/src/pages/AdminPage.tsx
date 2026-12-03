import { Loader2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import DepartmentsPanel from '@/components/admin/DepartmentsPanel';
import ResourcesPanel from '@/components/admin/ResourcesPanel';
import UserManagementPanel from '@/components/admin/UserManagementPanel';
import { apiRequest } from '@/lib/api';
import { useAppContext } from '@/lib/app-context';
import { isAdminRole, type AppUser, type Department } from '@/lib/types';

type Tab = 'users' | 'departments' | 'resources';

const tabLabels: Record<Tab, string> = {
  users: 'Comptes',
  departments: 'Départements',
  resources: 'Cours et salles',
};

export default function AdminPage() {
  const { me } = useAppContext();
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
          setError(
            loadError instanceof Error
              ? loadError.message
              : 'Impossible de charger les données d’administration.',
          );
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
  }, [me.role, refreshKey]);

  if (!isAdminRole(me.role)) {
    return (
      <div className="rounded-lg border bg-card p-6 text-sm text-muted-foreground">
        Cette section est réservée au Doyen et aux Chefs de département.
      </div>
    );
  }

  function refresh() {
    setRefreshKey((value) => value + 1);
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2 border-b pb-2">
        {(Object.keys(tabLabels) as Tab[]).map((entry) => (
          <button
            key={entry}
            type="button"
            onClick={() => setTab(entry)}
            className={`rounded-md px-3 py-1.5 text-sm font-medium transition-colors ${
              tab === entry
                ? 'bg-primary text-primary-foreground'
                : 'text-muted-foreground hover:bg-accent hover:text-accent-foreground'
            }`}
          >
            {tabLabels[entry]}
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
          <Loader2 className="animate-spin text-muted-foreground" aria-label="Chargement" />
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
