import { useI18n } from '@/i18n/I18nProvider';
import type { TranslationKey } from '@/i18n/translations';
import type { Role, UserStatus } from '@/lib/types';
import { cn } from '@/lib/utils';

const roleDots: Record<Role, string> = {
  DOYEN: 'bg-primary',
  CHEF_DE_DEPARTEMENT: 'bg-sky-600',
  STAFF: 'bg-slate-500',
  TEACHER: 'bg-emerald-600',
  STUDENT: 'bg-amber-600',
  RECTORAT: 'bg-violet-600',
};

const statusClasses: Record<UserStatus, string> = {
  ACTIVE: 'border-emerald-600/20 bg-emerald-500/[0.07] text-emerald-700 dark:text-emerald-300',
  PENDING_APPROVAL: 'border-amber-600/25 bg-amber-500/[0.08] text-amber-700 dark:text-amber-300',
  INACTIVE: 'border-border bg-muted text-muted-foreground',
};

export function RoleBadge({ role, className }: { role: Role; className?: string }) {
  const { t } = useI18n();
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full border border-border bg-muted/60 px-2.5 py-0.5 text-[11px] font-medium text-muted-foreground',
        className,
      )}
    >
      <span className={cn('size-1.5 rounded-full', roleDots[role])} aria-hidden="true" />
      {t(`role.${role}` as TranslationKey)}
    </span>
  );
}

export function StatusBadge({ status, className }: { status: UserStatus; className?: string }) {
  const { t } = useI18n();
  return (
    <span
      className={cn(
        'inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-medium',
        statusClasses[status],
        className,
      )}
    >
      {t(`userStatus.${status}` as TranslationKey)}
    </span>
  );
}
