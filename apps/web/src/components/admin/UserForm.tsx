import { Loader2 } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select } from '@/components/ui/select';
import { apiRequest } from '@/lib/api';
import {
  PERMISSION_LABELS,
  ROLE_LABELS,
  STATUS_LABELS,
  type AppUser,
  type Department,
  type Permission,
  type Role,
  type UserStatus,
} from '@/lib/types';

type UserFormProps = {
  actor: AppUser;
  departments: Department[];
  target?: AppUser;
  onSaved: () => void;
  onCancel: () => void;
};

const ALL_PERMISSIONS: Permission[] = ['timetable.read', 'room_availability.read'];
const EDITABLE_ROLES: Role[] = ['CHEF_DE_DEPARTEMENT', 'STAFF', 'TEACHER', 'STUDENT'];
const CREATE_ROLES: Role[] = ['CHEF_DE_DEPARTEMENT', 'STAFF'];

export default function UserForm({ actor, departments, target, onSaved, onCancel }: UserFormProps) {
  const isEdit = Boolean(target);
  const isDoyen = actor.role === 'DOYEN';
  const isChef = actor.role === 'CHEF_DE_DEPARTEMENT';

  const [firstName, setFirstName] = useState(target?.firstName ?? '');
  const [lastName, setLastName] = useState(target?.lastName ?? '');
  const [email, setEmail] = useState(target?.email ?? '');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState<Role>(target?.role ?? 'STAFF');
  const [status, setStatus] = useState<UserStatus>(target?.status ?? 'ACTIVE');
  const [departmentId, setDepartmentId] = useState(
    target?.departmentId ?? (isChef ? (actor.departmentId ?? '') : ''),
  );
  const [groupId, setGroupId] = useState(target?.groupId ?? '');
  const [permissions, setPermissions] = useState<Permission[]>(
    target?.permissions.length ? target.permissions : ['timetable.read'],
  );
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const roleOptions = isEdit && isDoyen ? EDITABLE_ROLES : isDoyen ? CREATE_ROLES : [role];
  const selectedDepartment = departments.find((entry) => entry.id === departmentId);
  const canSetGroup = role === 'STUDENT';
  const canSetPermissions = role === 'STAFF';
  const needsDepartment = role === 'CHEF_DE_DEPARTEMENT';
  const canApprove =
    isEdit && isDoyen && target?.role === 'TEACHER' && target.status === 'PENDING_APPROVAL';

  function handleRoleChange(nextRole: Role) {
    setRole(nextRole);
    if (nextRole !== 'STUDENT') {
      setGroupId('');
    }
    if (nextRole !== 'STAFF') {
      setPermissions([]);
    } else if (permissions.length === 0) {
      setPermissions(['timetable.read']);
    }
  }

  function togglePermission(permission: Permission, checked: boolean) {
    setPermissions((current) =>
      checked
        ? [...new Set([...current, permission])]
        : current.filter((item) => item !== permission),
    );
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);

    if (needsDepartment && !departmentId) {
      setError('Un Chef de département doit être rattaché à un département.');
      return;
    }
    if (!isEdit && password.length < 8) {
      setError('Le mot de passe doit contenir au moins 8 caractères.');
      return;
    }

    setIsSubmitting(true);
    try {
      if (isEdit && target) {
        const body: Record<string, unknown> = { firstName, lastName };

        if (isDoyen) {
          body.role = role;
          body.status = status;
          body.departmentId = departmentId || null;
          body.groupId = canSetGroup ? groupId || null : null;
          body.permissions = canSetPermissions ? permissions : [];
        } else if (isChef) {
          if (canSetPermissions) {
            body.permissions = permissions;
          }
          if (canSetGroup) {
            body.groupId = groupId || null;
          }
        }

        await apiRequest<{ user: AppUser }>(`/api/users/${target.id}`, {
          method: 'PATCH',
          data: body,
        });
      } else {
        const body: Record<string, unknown> = {
          firstName,
          lastName,
          email,
          password,
          role,
          permissions: canSetPermissions ? permissions : [],
        };
        if (isDoyen) {
          body.departmentId = departmentId || null;
        }

        await apiRequest<{ user: AppUser }>('/api/users', {
          method: 'POST',
          data: body,
        });
      }

      onSaved();
    } catch (submitError) {
      setError(
        submitError instanceof Error ? submitError.message : 'Impossible d’enregistrer ce compte.',
      );
    } finally {
      setIsSubmitting(false);
    }
  }

  async function handleApprove() {
    if (!target || !departmentId) {
      setError('Choisissez un département avant de valider cet enseignant.');
      return;
    }

    setError(null);
    setIsSubmitting(true);
    try {
      await apiRequest<{ user: AppUser }>(`/api/users/${target.id}/approve`, {
        method: 'POST',
        data: { departmentId },
      });
      onSaved();
    } catch (approveError) {
      setError(
        approveError instanceof Error
          ? approveError.message
          : 'Impossible de valider cet enseignant.',
      );
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4 rounded-lg border bg-card p-4">
      <div className="flex items-center justify-between gap-3">
        <h3 className="font-semibold">
          {isEdit ? `Modifier ${target?.firstName}` : 'Créer un compte'}
        </h3>
        <Button type="button" variant="ghost" size="sm" onClick={onCancel}>
          Annuler
        </Button>
      </div>

      {error ? (
        <div
          role="alert"
          className="rounded-md border border-destructive/50 bg-destructive/10 p-3 text-sm text-destructive"
        >
          {error}
        </div>
      ) : null}

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-2">
          <Label htmlFor="account-first-name">Prénom</Label>
          <Input
            id="account-first-name"
            value={firstName}
            onChange={(event) => setFirstName(event.target.value)}
            required
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="account-last-name">Nom</Label>
          <Input
            id="account-last-name"
            value={lastName}
            onChange={(event) => setLastName(event.target.value)}
            required
          />
        </div>
      </div>

      {!isEdit ? (
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-2">
            <Label htmlFor="account-email">Adresse e-mail</Label>
            <Input
              id="account-email"
              type="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              required
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="account-password">Mot de passe temporaire</Label>
            <Input
              id="account-password"
              type="password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              minLength={8}
              required
            />
          </div>
        </div>
      ) : null}

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-2">
          <Label htmlFor="account-role">Rôle</Label>
          <Select
            id="account-role"
            value={role}
            onChange={(event) => handleRoleChange(event.target.value as Role)}
            disabled={!isDoyen}
          >
            {roleOptions.map((option) => (
              <option key={option} value={option}>
                {ROLE_LABELS[option]}
              </option>
            ))}
          </Select>
        </div>

        {isEdit && isDoyen ? (
          <div className="space-y-2">
            <Label htmlFor="account-status">Statut</Label>
            <Select
              id="account-status"
              value={status}
              onChange={(event) => setStatus(event.target.value as UserStatus)}
            >
              {(['ACTIVE', 'PENDING_APPROVAL', 'INACTIVE'] as UserStatus[]).map((option) => (
                <option key={option} value={option}>
                  {STATUS_LABELS[option]}
                </option>
              ))}
            </Select>
          </div>
        ) : null}
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-2">
          <Label htmlFor="account-department">Département</Label>
          <Select
            id="account-department"
            value={departmentId}
            onChange={(event) => {
              setDepartmentId(event.target.value);
              setGroupId('');
            }}
            disabled={!isDoyen}
            required={needsDepartment}
          >
            <option value="">Aucun département</option>
            {departments.map((entry) => (
              <option key={entry.id} value={entry.id}>
                {entry.name}
              </option>
            ))}
          </Select>
        </div>

        {canSetGroup ? (
          <div className="space-y-2">
            <Label htmlFor="account-group">Groupe académique</Label>
            <Select
              id="account-group"
              value={groupId}
              onChange={(event) => setGroupId(event.target.value)}
              disabled={!isDoyen && !isChef}
            >
              <option value="">Aucun groupe</option>
              {selectedDepartment?.groups.map((group) => (
                <option key={group.id} value={group.id}>
                  {group.name}
                </option>
              ))}
            </Select>
          </div>
        ) : null}
      </div>

      {canSetPermissions ? (
        <div className="space-y-2">
          <Label>Permissions du personnel</Label>
          <div className="grid gap-2 sm:grid-cols-2">
            {ALL_PERMISSIONS.map((permission) => (
              <label
                key={permission}
                className="flex items-center gap-2 rounded-md border px-3 py-2 text-sm"
              >
                <input
                  type="checkbox"
                  checked={permissions.includes(permission)}
                  onChange={(event) => togglePermission(permission, event.target.checked)}
                />
                {PERMISSION_LABELS[permission]}
              </label>
            ))}
          </div>
        </div>
      ) : null}

      <div className="flex flex-wrap gap-2">
        <Button type="submit" disabled={isSubmitting}>
          {isSubmitting ? <Loader2 className="animate-spin" /> : null}
          {isEdit ? 'Enregistrer' : 'Créer le compte'}
        </Button>
        {canApprove ? (
          <Button type="button" variant="outline" onClick={handleApprove} disabled={isSubmitting}>
            Valider l’enseignant
          </Button>
        ) : null}
      </div>
    </form>
  );
}
