import { useI18n } from '@/i18n/I18nProvider';
import type { TranslationKey } from '@/i18n/translations';
import type { Role, UserStatus } from '@/lib/types';
import { cn } from '@/lib/utils';

const roleClasses: Record<Role, string> = {
  DOYEN: 'border-primary/25 bg-primary/10 text-primary',
  CHEF_DE_DEPARTEMENT: 'border-blue-200 bg-blue-50 text-blue-800',
  STAFF: 'border-slate-200 bg-slate-100 text-slate-700',
  TEACHER: 'border-emerald-200 bg-emerald-50 text-emerald-700',
  STUDENT: 'border-amber-200 bg-amber-50 text-amber-800',
  RECTORAT: 'border-purple-200 bg-purple-50 text-purple-800',
};

const statusClasses: Record<UserStatus, string> = {
  ACTIVE: 'border-emerald-200 bg-emerald-50 text-emerald-700',
  PENDING_APPROVAL: 'border-amber-200 bg-amber-50 text-amber-800',
  INACTIVE: 'border-slate-200 bg-slate-100 text-slate-600',
};

export function RoleBadge({ role, className }: { role: Role; className?: string }) {
  const { t } = useI18n();
  return (
    <span
      className={cn(
        'inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium',
        roleClasses[role],
        className,
      )}
    >
      {t(`role.${role}` as TranslationKey)}
    </span>
  );
}

export function StatusBadge({ status, className }: { status: UserStatus; className?: string }) {
  const { t } = useI18n();
  return (
    <span
      className={cn(
        'inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium',
        statusClasses[status],
        className,
      )}
    >
      {t(`userStatus.${status}` as TranslationKey)}
    </span>
  );
}
