import { Loader2, Pencil, Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { RoleBadge, StatusBadge } from '@/components/UserBadges';
import { apiRequest } from '@/lib/api';
import {
  displayName,
  isAdminRole,
  PERMISSION_LABELS,
  type AppUser,
  type Department,
  type Permission,
} from '@/lib/types';
import UserForm from './UserForm';

type UserManagementPanelProps = {
  actor: AppUser;
  users: AppUser[];
  departments: Department[];
  onRefresh: () => void;
};

function permissionsLabel(permissions: Permission[]): string {
  if (permissions.length === 0) {
    return '—';
  }
  return permissions.map((permission) => PERMISSION_LABELS[permission]).join(', ');
}

export default function UserManagementPanel({
  actor,
  users,
  departments,
  onRefresh,
}: UserManagementPanelProps) {
  const [creating, setCreating] = useState(false);
  const [editing, setEditing] = useState<AppUser | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const isDoyen = actor.role === 'DOYEN';

  function closeForm() {
    setCreating(false);
    setEditing(null);
  }

  function handleSaved() {
    closeForm();
    onRefresh();
  }

  function canEdit(target: AppUser): boolean {
    if (!isAdminRole(actor.role)) {
      return false;
    }
    if (isDoyen) {
      return target.role !== 'DOYEN';
    }
    return target.id !== actor.id && target.role !== 'CHEF_DE_DEPARTEMENT';
  }

  function canDelete(target: AppUser): boolean {
    if (isDoyen) {
      return target.id !== actor.id && target.role !== 'DOYEN';
    }
    return target.role === 'STAFF' && target.supervisorId === actor.id;
  }

  async function handleDelete(target: AppUser) {
    if (!window.confirm(`Supprimer ${displayName(target)} (${target.email}) ?`)) {
      return;
    }

    setError(null);
    setDeletingId(target.id);
    try {
      await apiRequest<void>(`/api/users/${target.id}`, { method: 'DELETE' });
      onRefresh();
    } catch (deleteError) {
      setError(
        deleteError instanceof Error ? deleteError.message : 'Impossible de supprimer ce compte.',
      );
    } finally {
      setDeletingId(null);
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold">Gestion des comptes</h2>
          <p className="text-sm text-muted-foreground">
            {isDoyen
              ? 'Gérez tous les comptes, rôles, départements et permissions du personnel.'
              : 'Gérez le personnel, les étudiants et les enseignants de votre département.'}
          </p>
        </div>
        {!creating && !editing ? (
          <Button type="button" onClick={() => setCreating(true)}>
            <Plus /> Nouveau compte
          </Button>
        ) : null}
      </div>

      {error ? (
        <div
          role="alert"
          className="rounded-md border border-destructive/50 bg-destructive/10 p-3 text-sm text-destructive"
        >
          {error}
        </div>
      ) : null}

      {creating ? (
        <UserForm
          actor={actor}
          departments={departments}
          onSaved={handleSaved}
          onCancel={closeForm}
        />
      ) : null}

      {editing ? (
        <UserForm
          actor={actor}
          departments={departments}
          target={editing}
          onSaved={handleSaved}
          onCancel={closeForm}
        />
      ) : null}

      <div className="overflow-x-auto rounded-lg border bg-card">
        <table className="min-w-full divide-y text-sm">
          <thead className="bg-muted/40 text-left text-xs uppercase tracking-wide text-muted-foreground">
            <tr>
              <th className="px-4 py-3">Compte</th>
              <th className="px-4 py-3">Rôle</th>
              <th className="px-4 py-3">Statut</th>
              <th className="px-4 py-3">Département</th>
              <th className="px-4 py-3">Supérieur</th>
              <th className="px-4 py-3">Permissions</th>
              <th className="px-4 py-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y">
            {users.map((target) => (
              <tr key={target.id}>
                <td className="px-4 py-3">
                  <p className="font-medium">{displayName(target)}</p>
                  <p className="text-xs text-muted-foreground">{target.email}</p>
                </td>
                <td className="px-4 py-3">
                  <RoleBadge role={target.role} />
                </td>
                <td className="px-4 py-3">
                  <StatusBadge status={target.status} />
                </td>
                <td className="px-4 py-3">{target.departmentName ?? '—'}</td>
                <td className="px-4 py-3">{target.supervisorName ?? '—'}</td>
                <td className="max-w-52 px-4 py-3 text-xs text-muted-foreground">
                  {permissionsLabel(target.permissions)}
                </td>
                <td className="px-4 py-3">
                  <div className="flex justify-end gap-1">
                    {canEdit(target) ? (
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => {
                          setCreating(false);
                          setEditing(target);
                        }}
                      >
                        <Pencil /> Modifier
                      </Button>
                    ) : null}
                    {canDelete(target) ? (
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => handleDelete(target)}
                        disabled={deletingId === target.id}
                      >
                        {deletingId === target.id ? (
                          <Loader2 className="animate-spin" />
                        ) : (
                          <Trash2 />
                        )}
                        Supprimer
                      </Button>
                    ) : null}
                    {target.role === 'TEACHER' &&
                    target.status === 'PENDING_APPROVAL' &&
                    isDoyen ? (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => setEditing(target)}
                      >
                        Valider
                      </Button>
                    ) : null}
                  </div>
                </td>
              </tr>
            ))}
            {users.length === 0 ? (
              <tr>
                <td className="px-4 py-8 text-center text-muted-foreground" colSpan={7}>
                  Aucun compte trouvé.
                </td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </div>
    </div>
  );
}
