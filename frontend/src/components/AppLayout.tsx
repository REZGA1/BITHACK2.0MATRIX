import { Loader2, LogOut } from 'lucide-react';
import { useEffect, useState } from 'react';
import { NavLink, Outlet } from 'react-router-dom';
import Brand from '@/components/Brand';
import LanguageSelector from '@/components/LanguageSelector';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { RoleBadge, StatusBadge } from '@/components/UserBadges';
import { useI18n } from '@/i18n/I18nProvider';
import type { TranslationKey } from '@/i18n/translations';
import { apiRequest } from '@/lib/api';
import { authClient } from '@/lib/auth-client';
import { displayName, type AppUser } from '@/lib/types';

type NavItem = {
  to: string;
  label: string;
  labelKey?: TranslationKey;
};

function navigationFor(user: AppUser): NavItem[] {
  if (user.role === 'STUDENT') {
    return [
      { to: 'tableau-de-bord', label: '', labelKey: 'nav.dashboard' },
      { to: 'emploi-du-temps', label: '', labelKey: 'nav.timetable' },
      { to: 'presences', label: '', labelKey: 'nav.myAbsences' },
      { to: 'pointage', label: '', labelKey: 'nav.qrScan' },
      { to: 'supports', label: '', labelKey: 'nav.materials' },
      { to: 'notes', label: '', labelKey: 'nav.grades' },
      { to: 'notifications', label: '', labelKey: 'nav.notifications' },
      { to: 'profil', label: '', labelKey: 'nav.profile' },
    ];
  }

  if (user.role === 'TEACHER') {
    return [
      { to: 'emploi-du-temps', label: '', labelKey: 'nav.myTimetable' },
      { to: 'mes-voeux', label: '', labelKey: 'nav.workloadPreferences' },
      { to: 'presences', label: '', labelKey: 'nav.attendance' },
      { to: 'supports', label: '', labelKey: 'nav.myMaterials' },
      { to: 'notifications', label: '', labelKey: 'nav.notifications' },
      { to: 'profil', label: '', labelKey: 'nav.profile' },
    ];
  }

  // Chef must be checked before the general admin roles.
  if (user.role === 'CHEF_DE_DEPARTEMENT') {
    return [
      { to: 'tableau-de-bord-departement', label: '', labelKey: 'nav.departmentDashboard' },
      { to: 'charge-departement', label: 'Gestion du département' },
      { to: 'absences-enseignants', label: 'Absences des enseignants' },
      { to: 'emploi-du-temps', label: '', labelKey: 'nav.timetable' },
      { to: 'presences', label: '', labelKey: 'nav.attendanceAdmin' },
      { to: 'justificatifs', label: '', labelKey: 'nav.justifications' },
      { to: 'supports', label: '', labelKey: 'nav.materialsAdmin' },
      { to: 'notes', label: '', labelKey: 'nav.grades' },
      { to: 'administration', label: '', labelKey: 'nav.admin' },
      { to: 'notifications', label: '', labelKey: 'nav.notifications' },
      { to: 'profil', label: '', labelKey: 'nav.profile' },
    ];
  }

  if (user.role === 'DOYEN') {
    return [
      { to: 'emploi-du-temps', label: '', labelKey: 'nav.timetable' },
      { to: 'presences', label: '', labelKey: 'nav.attendanceAdmin' },
      { to: 'justificatifs', label: '', labelKey: 'nav.justifications' },
      { to: 'supports', label: '', labelKey: 'nav.materialsAdmin' },
      { to: 'notes', label: '', labelKey: 'nav.grades' },
      { to: 'administration', label: '', labelKey: 'nav.admin' },
      { to: 'notifications', label: '', labelKey: 'nav.notifications' },
      { to: 'profil', label: '', labelKey: 'nav.profile' },
    ];
  }

  if (user.role === 'STAFF') {
    // A3 ATS: timetable consultation for logistical support only.
    return [{ to: 'emploi-du-temps', label: '', labelKey: 'nav.timetable' }];
  }

  return [];
}

function Notice({ children }: { children: React.ReactNode }) {
  return (
    <div className="rounded-md border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
      {children}
    </div>
  );
}

export default function AppLayout() {
  const { t } = useI18n();
  const [me, setMe] = useState<AppUser | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);
  const [isSigningOut, setIsSigningOut] = useState(false);

  useEffect(() => {
    let cancelled = false;

    async function load() {
      setLoading(true);
      setError(null);

      try {
        const result = await apiRequest<{ user: AppUser }>('/api/me');

        if (!cancelled) {
          setMe(result.user);
        }
      } catch (loadError) {
        if (!cancelled) {
          setError(
            loadError instanceof Error
              ? loadError.message
              : t('common.error'),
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
  }, [refreshKey, t]);

  function refreshMe() {
    setRefreshKey((value) => value + 1);
  }

  async function handleSignOut() {
    setIsSigningOut(true);

    try {
      await authClient.signOut();
    } finally {
      window.location.assign('/connexion');
    }
  }

  if (loading && !me) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <Loader2
          className="animate-spin text-muted-foreground"
          aria-label={t('common.loading')}
        />
      </div>
    );
  }

  if (!me) {
    return (
      <div className="flex min-h-screen items-center justify-center p-4">
        <Card className="w-full max-w-md">
          <CardHeader>
            <CardTitle className="text-xl">
              {t('shell.accountUnavailable')}
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <p className="text-sm text-destructive">
              {error ?? t('shell.reconnect')}
            </p>
            <Button
              type="button"
              variant="outline"
              onClick={handleSignOut}
              disabled={isSigningOut}
            >
              {isSigningOut ? (
                <Loader2 className="animate-spin" />
              ) : (
                <LogOut />
              )}
              {t('shell.logout')}
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  const navItems = navigationFor(me);

  return (
    <div className="min-h-screen brand-surface">
      <a href="#main" className="skip-link">
        {t('shell.skipToContent')}
      </a>

      <div className="h-1 brand-gradient" aria-hidden="true" />

      <header className="sticky top-0 z-40 border-b bg-background/95 backdrop-blur">
        <div className="mx-auto flex max-w-7xl flex-col gap-3 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
          <Brand />

          <div className="flex flex-wrap items-center gap-2 sm:gap-3">
            <LanguageSelector />

            <div className="hidden text-end md:block">
              <p className="text-sm font-medium">{displayName(me)}</p>
              <p className="text-xs text-muted-foreground">
                {me.role === 'STUDENT'
                  ? `${t('shell.matricule')} ${me.registrationNumber ?? '—'}`
                  : me.email}
              </p>
            </div>

            <div className="flex items-center gap-1.5">
              <RoleBadge role={me.role} />
              <span className="hidden sm:inline-flex">
                <StatusBadge status={me.status} />
              </span>
            </div>

            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handleSignOut}
              disabled={isSigningOut}
            >
              {isSigningOut ? (
                <Loader2 className="animate-spin" />
              ) : (
                <LogOut />
              )}
              <span className="hidden sm:inline">{t('shell.quit')}</span>
            </Button>
          </div>
        </div>

        <nav
          className="mx-auto flex max-w-7xl gap-1 overflow-x-auto px-4 pb-2"
          aria-label={t('brand.space')}
        >
          {navItems.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              className={({ isActive }) =>
                `whitespace-nowrap rounded-md px-3 py-1.5 text-sm font-medium transition-colors ${
                  isActive
                    ? 'bg-primary text-primary-foreground'
                    : 'text-muted-foreground hover:bg-accent hover:text-accent-foreground'
                }`
              }
            >
              {item.labelKey ? t(item.labelKey) : item.label}
            </NavLink>
          ))}
        </nav>
      </header>

      <main id="main" className="mx-auto max-w-7xl space-y-4 px-4 py-5">
        {error ? (
          <div
            role="alert"
            className="rounded-md border border-destructive/50 bg-destructive/10 p-3 text-sm text-destructive"
          >
            {error}
          </div>
        ) : null}

        {me.status === 'PENDING_APPROVAL' ? (
          <Notice>{t('shell.pendingTeacher')}</Notice>
        ) : null}

        {me.role === 'STUDENT' && (!me.departmentId || !me.groupId) ? (
          <Notice>{t('shell.missingAssignment')}</Notice>
        ) : null}

        {me.role === 'STAFF' && !me.permissions.includes('timetable.read') ? (
          <Notice>{t('shell.noPermissions')}</Notice>
        ) : null}

        <Outlet context={{ me, refreshMe }} />
      </main>
    </div>
  );
}
