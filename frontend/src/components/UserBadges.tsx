import { useI18n } from '@/i18n/I18nProvider';
import type { TranslationKey } from '@/i18n/translations';
import type { Role, UserStatus } from '@/lib/types';
import { cn } from '@/lib/utils';

const roleClasses: Record<Role, string> = {
  DOYEN: 'border-primary/25 bg-primary/10 text-primary',
  CHEF_DE_DEPARTEMENT: 'border-blue-500/30 bg-blue-500/10 text-blue-700 dark:text-blue-300',
  STAFF: 'border-border bg-muted text-muted-foreground',
  TEACHER: 'border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300',
  STUDENT: 'border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300',
  RECTORAT: 'border-purple-500/30 bg-purple-500/10 text-purple-700 dark:text-purple-300',
};

const statusClasses: Record<UserStatus, string> = {
  ACTIVE: 'border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300',
  PENDING_APPROVAL: 'border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300',
  INACTIVE: 'border-border bg-muted text-muted-foreground',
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
