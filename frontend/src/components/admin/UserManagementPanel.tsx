import { Loader2, Pencil, Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { RoleBadge, StatusBadge } from '@/components/UserBadges';
import { useI18n } from '@/i18n/I18nProvider';
import type { TranslationKey } from '@/i18n/translations';
import { apiRequest } from '@/lib/api';
import { displayName, isAdminRole, type AppUser, type Department } from '@/lib/types';
import UserForm from './UserForm';

type UserManagementPanelProps = {
  actor: AppUser;
  users: AppUser[];
  departments: Department[];
  onRefresh: () => void;
};

export default function UserManagementPanel({
  actor,
  users,
  departments,
  onRefresh,
}: UserManagementPanelProps) {
  const { t } = useI18n();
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
    if (!window.confirm(t('userManagement.deleteConfirm', { name: displayName(target) }))) {
      return;
    }

    setError(null);
    setDeletingId(target.id);
    try {
      await apiRequest<void>(`/api/users/${target.id}`, { method: 'DELETE' });
      onRefresh();
    } catch (deleteError) {
      setError(
        deleteError instanceof Error ? deleteError.message : t('userManagement.deleteError'),
      );
    } finally {
      setDeletingId(null);
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold">{t('userManagement.title')}</h2>
          <p className="text-sm text-muted-foreground">
            {isDoyen ? t('userManagement.subtitleDoyen') : t('userManagement.subtitleChef')}
          </p>
        </div>
        {!creating && !editing ? (
          <Button type="button" onClick={() => setCreating(true)}>
            <Plus /> {t('userManagement.new')}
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
          <thead className="bg-muted/40 text-start text-xs uppercase tracking-wide text-muted-foreground">
            <tr>
              <th className="px-4 py-3">{t('userManagement.account')}</th>
              <th className="px-4 py-3">{t('userManagement.role')}</th>
              <th className="px-4 py-3">{t('userManagement.status')}</th>
              <th className="px-4 py-3">{t('common.department')}</th>
              <th className="px-4 py-3">{t('userManagement.supervisor')}</th>
              <th className="px-4 py-3">{t('userManagement.permissions')}</th>
              <th className="px-4 py-3 text-end">{t('common.actions')}</th>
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
                  {target.permissions.length === 0
                    ? '—'
                    : target.permissions
                        .map((permission) => t(`permission.${permission}` as TranslationKey))
                        .join(', ')}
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
                        <Pencil /> {t('userManagement.edit')}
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
                        {t('userManagement.delete')}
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
                        {t('userManagement.validate')}
                      </Button>
                    ) : null}
                  </div>
                </td>
              </tr>
            ))}
            {users.length === 0 ? (
              <tr>
                <td className="px-4 py-8 text-center text-muted-foreground" colSpan={7}>
                  {t('userManagement.none')}
                </td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </div>
    </div>
  );
}
