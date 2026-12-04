import { Loader2 } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select } from '@/components/ui/select';
import { useI18n } from '@/i18n/I18nProvider';
import type { TranslationKey } from '@/i18n/translations';
import { apiRequest } from '@/lib/api';
import type { AppUser, Department, Permission, Role, UserStatus } from '@/lib/types';

type UserFormProps = {
  actor: AppUser;
  departments: Department[];
  target?: AppUser;
  onSaved: () => void;
  onCancel: () => void;
};

const ALL_PERMISSIONS: Permission[] = ['timetable.read', 'room_availability.read'];
const EDITABLE_ROLES: Role[] = ['CHEF_DE_DEPARTEMENT', 'STAFF', 'TEACHER', 'STUDENT'];
const CREATE_ROLES: Role[] = ['CHEF_DE_DEPARTEMENT', 'STAFF', 'TEACHER', 'STUDENT'];

export default function UserForm({ actor, departments, target, onSaved, onCancel }: UserFormProps) {
  const { t } = useI18n();
  const isEdit = Boolean(target);
  const isDoyen = actor.role === 'DOYEN';
  const isChef = actor.role === 'CHEF_DE_DEPARTEMENT';

  const [firstName, setFirstName] = useState(target?.firstName ?? '');
  const [lastName, setLastName] = useState(target?.lastName ?? '');
  const [email, setEmail] = useState(target?.email ?? '');
  const [password, setPassword] = useState('');
  const [registrationNumber, setRegistrationNumber] = useState(target?.registrationNumber ?? '');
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
  const isStudent = role === 'STUDENT';
  const canSetGroup = isStudent;
  const canSetPermissions = role === 'STAFF';
  const needsDepartment =
    role === 'CHEF_DE_DEPARTEMENT' || (!isEdit && (role === 'TEACHER' || role === 'STUDENT'));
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
      setError(t('userForm.chefDepartmentRequired'));
      return;
    }
    if (!isEdit && isStudent) {
      if (!registrationNumber.trim()) {
        setError(t('userForm.registrationRequired'));
        return;
      }
      if (!groupId) {
        setError(t('userForm.groupRequired'));
        return;
      }
    }
    if (!isEdit && !isStudent && !email.trim()) {
      setError(t('userForm.required'));
      return;
    }
    if (!isEdit && !isStudent && role !== 'TEACHER' && password.length < 8) {
      setError(t('userForm.passwordMin'));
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
          role,
          permissions: canSetPermissions ? permissions : [],
        };
        if (isStudent) {
          body.registrationNumber = registrationNumber.trim();
          body.groupId = groupId;
          body.departmentId = departmentId || null;
        } else {
          body.email = email;
          if (password) {
            body.password = password;
          }
          if (isDoyen || role === 'TEACHER') {
            body.departmentId = departmentId || null;
          }
        }

        await apiRequest<{ user: AppUser }>('/api/users', {
          method: 'POST',
          data: body,
        });
      }

      onSaved();
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : t('userForm.saveError'));
    } finally {
      setIsSubmitting(false);
    }
  }

  async function handleApprove() {
    if (!target || !departmentId) {
      setError(t('userForm.approveDepartment'));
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
      setError(approveError instanceof Error ? approveError.message : t('userForm.approveError'));
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4 rounded-lg border bg-card p-4">
      <div className="flex items-center justify-between gap-3">
        <h3 className="font-semibold">{isEdit ? t('userForm.edit') : t('userForm.create')}</h3>
        <Button type="button" variant="ghost" size="sm" onClick={onCancel}>
          {t('common.cancel')}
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
          <Label htmlFor="account-first-name">{t('userForm.firstName')}</Label>
          <Input
            id="account-first-name"
            value={firstName}
            onChange={(event) => setFirstName(event.target.value)}
            required
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="account-last-name">{t('userForm.lastName')}</Label>
          <Input
            id="account-last-name"
            value={lastName}
            onChange={(event) => setLastName(event.target.value)}
            required
          />
        </div>
      </div>

      {!isEdit && !isStudent ? (
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-2">
            <Label htmlFor="account-email">{t('userForm.email')}</Label>
            <Input
              id="account-email"
              type="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              required
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="account-password">{t('userForm.password')}</Label>
            <Input
              id="account-password"
              type="password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              minLength={role === 'TEACHER' ? undefined : 8}
              required={role !== 'TEACHER'}
            />
            {role === 'TEACHER' ? (
              <p className="text-xs text-muted-foreground">{t('userForm.teacherPasswordHint')}</p>
            ) : null}
          </div>
        </div>
      ) : null}

      {!isEdit && isStudent ? (
        <div className="space-y-2">
          <Label htmlFor="account-registration">{t('userForm.registrationNumber')}</Label>
          <Input
            id="account-registration"
            value={registrationNumber}
            onChange={(event) => setRegistrationNumber(event.target.value)}
            required
          />
        </div>
      ) : null}

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-2">
          <Label htmlFor="account-role">{t('userForm.role')}</Label>
          <Select
            id="account-role"
            value={role}
            onChange={(event) => handleRoleChange(event.target.value as Role)}
            disabled={!isDoyen}
          >
            {roleOptions.map((option) => (
              <option key={option} value={option}>
                {t(`role.${option}` as TranslationKey)}
              </option>
            ))}
          </Select>
        </div>

        {isEdit && isDoyen ? (
          <div className="space-y-2">
            <Label htmlFor="account-status">{t('userForm.status')}</Label>
            <Select
              id="account-status"
              value={status}
              onChange={(event) => setStatus(event.target.value as UserStatus)}
            >
              {(['ACTIVE', 'PENDING_APPROVAL', 'INACTIVE'] as UserStatus[]).map((option) => (
                <option key={option} value={option}>
                  {t(`userStatus.${option}` as TranslationKey)}
                </option>
              ))}
            </Select>
          </div>
        ) : null}
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-2">
          <Label htmlFor="account-department">{t('userForm.department')}</Label>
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
            <option value="">{t('userForm.noDepartment')}</option>
            {departments.map((entry) => (
              <option key={entry.id} value={entry.id}>
                {entry.name}
              </option>
            ))}
          </Select>
        </div>

        {canSetGroup ? (
          <div className="space-y-2">
            <Label htmlFor="account-group">{t('userForm.group')}</Label>
            <Select
              id="account-group"
              value={groupId}
              onChange={(event) => setGroupId(event.target.value)}
              disabled={!isDoyen && !isChef}
            >
              <option value="">{t('userForm.noGroup')}</option>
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
          <Label>{t('userForm.permissions')}</Label>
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
                {t(`permission.${permission}` as TranslationKey)}
              </label>
            ))}
          </div>
        </div>
      ) : null}

      <div className="flex flex-wrap gap-2">
        <Button type="submit" disabled={isSubmitting}>
          {isSubmitting ? <Loader2 className="animate-spin" /> : null}
          {isEdit ? t('userForm.save') : t('userForm.createAccount')}
        </Button>
        {canApprove ? (
          <Button type="button" variant="outline" onClick={handleApprove} disabled={isSubmitting}>
            {t('userForm.approve')}
          </Button>
        ) : null}
      </div>
    </form>
  );
}
