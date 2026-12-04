import { useEffect, useState } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { RoleBadge, StatusBadge } from '@/components/UserBadges';
import { useI18n } from '@/i18n/I18nProvider';
import type { TranslationKey } from '@/i18n/translations';
import { useAppContext } from '@/lib/app-context';
import { displayName, type Permission } from '@/lib/types';

function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  return (parts[0]?.[0] ?? '?') + (parts[1]?.[0] ?? '');
}

function Info({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="rounded-md border bg-muted/20 px-3 py-2">
      <p className="text-xs uppercase tracking-wide text-muted-foreground">{label}</p>
      <div className="mt-1 text-sm font-medium">{children}</div>
    </div>
  );
}

export default function ProfilePage() {
  const { me: user } = useAppContext();
  const { t } = useI18n();
  const [imageFailed, setImageFailed] = useState(false);

  useEffect(() => {
    setImageFailed(false);
  }, [user.image]);

  const name = displayName(user);
  const showImage = Boolean(user.image) && !imageFailed;

  return (
    <Card className="w-full">
      <CardHeader>
        <CardTitle className="text-xl">{t('profile.title')}</CardTitle>
        <CardDescription>
          {user.role === 'STUDENT'
            ? t('profile.matricule', { number: user.registrationNumber ?? '—' })
            : t('profile.connectedWith', { email: user.email })}
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-5">
        <div className="flex flex-wrap items-center gap-4">
          <div className="flex h-20 w-20 shrink-0 items-center justify-center overflow-hidden rounded-full bg-muted text-xl font-semibold text-muted-foreground">
            {showImage ? (
              <img
                src={user.image ?? undefined}
                alt={t('profile.photoAlt', { name })}
                className="h-full w-full object-cover"
                referrerPolicy="no-referrer"
                onError={() => setImageFailed(true)}
              />
            ) : (
              initials(name)
            )}
          </div>
          <div className="min-w-0 space-y-2">
            <p className="truncate text-lg font-semibold">{name}</p>
            <div className="flex flex-wrap gap-2">
              <RoleBadge role={user.role} />
              <StatusBadge status={user.status} />
            </div>
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <Info label={t('profile.department')}>
            {user.departmentName ?? t('common.notAssigned')}
          </Info>
          <Info label={t('profile.group')}>{user.groupName ?? t('common.notAssigned')}</Info>
          {user.role === 'STUDENT' ? (
            <>
              <Info label={t('profile.registration')}>{user.registrationNumber ?? '—'}</Info>
              <Info label={t('profile.faculty')}>{user.faculty ?? '—'}</Info>
              <Info label={t('profile.specialization')}>{user.specialization ?? '—'}</Info>
              <Info label={t('profile.level')}>{user.level ?? '—'}</Info>
              <Info label={t('profile.section')}>{user.section ?? '—'}</Info>
              {user.subgroup ? <Info label={t('profile.subgroup')}>{user.subgroup}</Info> : null}
            </>
          ) : null}
          {user.supervisorName ? (
            <Info label={t('profile.supervisor')}>{user.supervisorName}</Info>
          ) : null}
          {user.role === 'STAFF' ? (
            <Info label={t('profile.permissions')}>
              {user.permissions.length > 0
                ? user.permissions
                    .map((permission: Permission) =>
                      t(`permission.${permission}` as TranslationKey),
                    )
                    .join(', ')
                : t('profile.noPermission')}
            </Info>
          ) : null}
        </div>

        <p className="rounded-md border border-dashed bg-muted/20 p-3 text-xs text-muted-foreground">
          {t('profile.photoReadOnly')}
        </p>
      </CardContent>
    </Card>
  );
}
