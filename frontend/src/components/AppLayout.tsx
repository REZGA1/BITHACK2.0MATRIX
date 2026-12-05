import { Loader2, LogOut } from 'lucide-react';
import { useEffect, useState } from 'react';
import { NavLink, Outlet } from 'react-router-dom';
import Brand from '@/components/Brand';
import LanguageSelector from '@/components/LanguageSelector';
import ThemeToggle from '@/components/ThemeToggle';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { RoleBadge, StatusBadge } from '@/components/UserBadges';
import { useI18n } from '@/i18n/I18nProvider';
import type { TranslationKey } from '@/i18n/translations';
import { apiRequest } from '@/lib/api';
import { authClient } from '@/lib/auth-client';
import { displayName, type AppUser } from '@/lib/types';
import { useNotificationSocket } from '@/lib/use-notification-socket';

type NavItem = {
  to: string;
  labelKey: TranslationKey;
};

function navigationFor(user: AppUser): NavItem[] {
  if (user.role === 'STUDENT') {
    return [
      { to: 'tableau-de-bord', labelKey: 'nav.dashboard' },
      { to: 'emploi-du-temps', labelKey: 'nav.timetable' },
      { to: 'examens', labelKey: 'nav.exams' },
      { to: 'presences', labelKey: 'nav.myAbsences' },
      { to: 'pointage', labelKey: 'nav.qrScan' },
      { to: 'justificatifs', labelKey: 'nav.myJustifications' },
      { to: 'dettes', labelKey: 'nav.debts' },
      { to: 'supports', labelKey: 'nav.materials' },
      { to: 'notes', labelKey: 'nav.grades' },
      { to: 'notifications', labelKey: 'nav.notifications' },
      { to: 'profil', labelKey: 'nav.profile' },
    ];
  }

  if (user.role === 'TEACHER') {
    return [
      { to: 'enseignement', labelKey: 'nav.teaching' },
      { to: 'emploi-du-temps', labelKey: 'nav.myTimetable' },
      { to: 'surveillances', labelKey: 'nav.teacherExams' },
      { to: 'presences', labelKey: 'nav.attendance' },
      { to: 'mes-absences-enseignant', labelKey: 'nav.teacherAbsences' },
      { to: 'supports', labelKey: 'nav.myMaterials' },
      { to: 'notifications', labelKey: 'nav.notifications' },
      { to: 'profil', labelKey: 'nav.profile' },
    ];
  }

  if (user.role === 'CHEF_DE_DEPARTEMENT') {
    return [
      { to: 'pilotage', labelKey: 'nav.dashboardAdmin' },
      { to: 'emploi-du-temps', labelKey: 'nav.timetable' },
      { to: 'examens-admin', labelKey: 'nav.examAdmin' },
      { to: 'presences', labelKey: 'nav.attendanceAdmin' },
      { to: 'justificatifs', labelKey: 'nav.justifications' },
      { to: 'supports', labelKey: 'nav.materialsAdmin' },
      { to: 'notes', labelKey: 'nav.grades' },
      { to: 'administration', labelKey: 'nav.admin' },
      { to: 'notifications', labelKey: 'nav.notifications' },
      { to: 'profil', labelKey: 'nav.profile' },
    ];
  }

  if (user.role === 'DOYEN') {
    return [
      { to: 'pilotage', labelKey: 'nav.dashboardAdmin' },
      { to: 'emploi-du-temps', labelKey: 'nav.timetable' },
      { to: 'examens-admin', labelKey: 'nav.examAdmin' },
      { to: 'presences', labelKey: 'nav.attendanceAdmin' },
      { to: 'supports', labelKey: 'nav.materialsAdmin' },
      { to: 'notes', labelKey: 'nav.grades' },
      { to: 'administration', labelKey: 'nav.admin' },
      { to: 'notifications', labelKey: 'nav.notifications' },
      { to: 'profil', labelKey: 'nav.profile' },
    ];
  }

  if (user.role === 'RECTORAT') {
    return [
      { to: 'pilotage', labelKey: 'nav.dashboardAdmin' },
      { to: 'calendrier', labelKey: 'nav.calendar' },
      { to: 'emploi-du-temps', labelKey: 'nav.timetable' },
      { to: 'notifications', labelKey: 'nav.notifications' },
      { to: 'profil', labelKey: 'nav.profile' },
    ];
  }

  // A3 — Personnel ATS: logistics read-only views.
  return [
    { to: 'emploi-du-temps', labelKey: 'nav.timetable' },
    { to: 'planning-emd', labelKey: 'nav.emdPlanning' },
    { to: 'salles', labelKey: 'nav.rooms' },
    { to: 'calendrier', labelKey: 'nav.calendar' },
    { to: 'notifications', labelKey: 'nav.notifications' },
    { to: 'profil', labelKey: 'nav.profile' },
  ];
}

function Notice({ children }: { children: React.ReactNode }) {
  return (
    <div className="rounded-md border border-amber-500/30 bg-amber-500/10 p-3 text-sm text-amber-700 dark:text-amber-300">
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
  const { unread, live } = useNotificationSocket();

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
          setError(loadError instanceof Error ? loadError.message : t('common.error'));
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
      const { error: signOutError } = await authClient.signOut();
      if (signOutError && signOutError.status !== 401) {
        setError(signOutError.message ?? t('common.error'));
        setIsSigningOut(false);
        return;
      }
    } catch {
      // Proceed to /connexion if sign-out fails at the network layer.
    }
    // A full reload discards any cached session state; navigating inside the
    // SPA could race with the session hook and bounce the user back into the
    // authenticated layout.
    window.location.assign('/connexion');
  }

  if (loading && !me) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <Loader2 className="animate-spin text-muted-foreground" aria-label={t('common.loading')} />
      </div>
    );
  }

  if (!me) {
    return (
      <div className="flex min-h-screen items-center justify-center p-4">
        <Card className="w-full max-w-md">
          <CardHeader>
            <CardTitle className="text-xl">{t('shell.accountUnavailable')}</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <p className="text-sm text-destructive">{error ?? t('shell.reconnect')}</p>
            <Button type="button" variant="outline" onClick={handleSignOut} disabled={isSigningOut}>
              {isSigningOut ? <Loader2 className="animate-spin" /> : <LogOut />}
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
            <ThemeToggle />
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
              {live ? (
                <span
                  className="h-2 w-2 rounded-full bg-emerald-500"
                  title={t('notifications.liveOn')}
                  aria-label={t('notifications.liveOn')}
                />
              ) : null}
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
              {isSigningOut ? <Loader2 className="animate-spin" /> : <LogOut />}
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
              {t(item.labelKey)}
              {item.to === 'notifications' && unread > 0 ? (
                <span
                  className="ms-1 inline-flex min-w-5 items-center justify-center rounded-full bg-destructive px-1.5 text-[10px] font-semibold text-destructive-foreground"
                  aria-label={t('dashboard.notifications')}
                >
                  {unread > 99 ? '99+' : unread}
                </span>
              ) : null}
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

        {me.status === 'PENDING_APPROVAL' ? <Notice>{t('shell.pendingTeacher')}</Notice> : null}

        {me.role === 'STUDENT' && (!me.departmentId || !me.groupId) ? (
          <Notice>{t('shell.missingAssignment')}</Notice>
        ) : null}

        {me.role === 'STAFF' && me.permissions.length === 0 ? (
          <Notice>{t('shell.noPermissions')}</Notice>
        ) : null}

        <Outlet context={{ me, refreshMe }} />
      </main>
    </div>
  );
}
