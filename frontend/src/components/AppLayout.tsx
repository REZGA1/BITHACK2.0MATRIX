import { Bell, ChevronDown, LogOut, Menu, UserRound, X } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom';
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
import { allGroupItems, groupHasRoute, navigationFor, type NavGroup } from '@/lib/navigation';
import { displayName, type AppUser } from '@/lib/types';
import { useNotificationSocket } from '@/lib/use-notification-socket';
import { cn } from '@/lib/utils';

function initials(user: AppUser): string {
  return `${user.firstName.charAt(0)}${user.lastName.charAt(0)}`.toUpperCase();
}

function Notice({ children }: { children: React.ReactNode }) {
  return (
    <div
      role="status"
      className="rounded-lg border border-amber-600/20 bg-amber-500/[0.06] px-4 py-3 text-sm text-amber-800 dark:text-amber-200"
    >
      {children}
    </div>
  );
}

function DesktopNavigation({
  groups,
  pathname,
  unread,
}: {
  groups: NavGroup[];
  pathname: string;
  unread: number;
}) {
  const { t } = useI18n();
  const [openMenu, setOpenMenu] = useState<string | null>(null);
  const navRef = useRef<HTMLElement>(null);
  const buttonRefs = useRef<Record<string, HTMLButtonElement | null>>({});

  useEffect(() => {
    function onPointerDown(event: PointerEvent) {
      if (!navRef.current?.contains(event.target as Node)) {
        setOpenMenu(null);
      }
    }
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape' && openMenu) {
        setOpenMenu(null);
        buttonRefs.current[openMenu]?.focus();
      }
    }
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [openMenu]);

  const itemClass = (active: boolean) =>
    cn(
      'inline-flex h-9 items-center gap-1.5 whitespace-nowrap rounded-md px-2.5 text-[13px] font-medium transition-colors xl:px-3',
      active ? 'bg-white/15 text-white' : 'text-white/75 hover:bg-white/10 hover:text-white',
    );

  return (
    <nav
      ref={navRef}
      aria-label={t('brand.space')}
      className="relative hidden min-w-0 items-center gap-0.5 lg:flex"
    >
      {groups.map((group) => {
        const items = allGroupItems(group);
        const active = groupHasRoute(group, pathname, '/app');
        const Icon = group.icon;
        const isOpen = openMenu === group.id;

        return (
          <div key={group.id} className="relative">
            {items.length === 1 ? (
              <NavLink to={items[0]!.to} className={({ isActive }) => itemClass(isActive)}>
                <Icon className="size-4" aria-hidden="true" />
                {t(items[0]!.labelKey)}
              </NavLink>
            ) : (
              <button
                ref={(element) => {
                  buttonRefs.current[group.id] = element;
                }}
                type="button"
                aria-expanded={isOpen}
                aria-controls={`nav-panel-${group.id}`}
                aria-haspopup="true"
                onMouseEnter={() => setOpenMenu(group.id)}
                onClick={() => setOpenMenu(group.id)}
                onKeyDown={(event) => {
                  if (event.key !== 'ArrowDown') {
                    return;
                  }
                  event.preventDefault();
                  setOpenMenu(group.id);
                  window.setTimeout(() => {
                    navRef.current?.querySelector<HTMLElement>(`#nav-panel-${group.id} a`)?.focus();
                  }, 0);
                }}
                className={itemClass(active || isOpen)}
              >
                <Icon className="size-4" aria-hidden="true" />
                {t(group.labelKey)}
                <ChevronDown
                  className={cn('size-3.5 transition-transform', isOpen && 'rotate-180')}
                  aria-hidden="true"
                />
              </button>
            )}

            {items.length > 1 && isOpen ? (
              <div
                className={cn(
                  'absolute start-0 top-full z-50 pt-3',
                  group.columns.length > 1
                    ? 'w-[min(40rem,calc(100vw-3rem))]'
                    : 'w-[min(22rem,calc(100vw-3rem))]',
                )}
              >
                <div
                  id={`nav-panel-${group.id}`}
                  className="mega-panel rounded-xl border border-border bg-card p-5 text-card-foreground shadow-panel"
                >
                  <div className="mb-4 flex items-center justify-between gap-4 border-b border-border/70 pb-3">
                    <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">
                      {t(group.labelKey)}
                    </p>
                    {group.id === 'account' && unread > 0 ? (
                      <span className="text-[11px] font-medium text-primary">
                        {t('nav.unread', { count: unread })}
                      </span>
                    ) : null}
                  </div>
                  <div
                    className="grid gap-6"
                    style={{
                      gridTemplateColumns: `repeat(${group.columns.length}, minmax(0, 1fr))`,
                    }}
                  >
                    {group.columns.map((column) => (
                      <div key={column.titleKey}>
                        {group.columns.length > 1 ? (
                          <p className="mb-2 text-[11px] font-semibold uppercase tracking-[0.12em] text-muted-foreground/80">
                            {t(column.titleKey)}
                          </p>
                        ) : null}
                        <ul className="space-y-0.5">
                          {column.items.map((entry) => (
                            <li key={entry.to}>
                              <NavLink
                                to={entry.to}
                                onClick={() => setOpenMenu(null)}
                                className={({ isActive }) =>
                                  cn(
                                    'block rounded-md border-s-2 px-3 py-2 transition-colors',
                                    isActive
                                      ? 'border-primary bg-primary/[0.05]'
                                      : 'border-transparent hover:bg-muted/70',
                                  )
                                }
                              >
                                <span className="block text-[13px] font-medium text-foreground">
                                  {t(entry.labelKey)}
                                </span>
                                <span className="mt-0.5 block text-[11px] leading-relaxed text-muted-foreground">
                                  {t(entry.descriptionKey)}
                                </span>
                              </NavLink>
                            </li>
                          ))}
                        </ul>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            ) : null}
          </div>
        );
      })}
    </nav>
  );
}

function UserMenu({
  me,
  unread,
  isSigningOut,
  onSignOut,
}: {
  me: AppUser;
  unread: number;
  isSigningOut: boolean;
  onSignOut: () => void;
}) {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function onPointerDown(event: PointerEvent) {
      if (!menuRef.current?.contains(event.target as Node)) {
        setOpen(false);
      }
    }
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        setOpen(false);
      }
    }
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, []);

  return (
    <div className="relative" ref={menuRef}>
      <button
        type="button"
        aria-expanded={open}
        aria-haspopup="true"
        aria-label={`${t('shell.userMenu')} — ${displayName(me)}`}
        onClick={() => setOpen((current) => !current)}
        className="inline-flex h-9 items-center gap-2 rounded-md px-1.5 text-start transition-colors hover:bg-white/10"
      >
        {me.image ? (
          <img
            src={me.image}
            alt=""
            className="size-7 rounded-full border border-white/25 object-cover"
            width={28}
            height={28}
          />
        ) : (
          <span className="flex size-7 items-center justify-center rounded-full bg-white/15 text-[11px] font-semibold text-white">
            {initials(me)}
          </span>
        )}
        <span className="hidden max-w-40 xl:block">
          <span className="block truncate text-[13px] font-medium leading-tight">
            {displayName(me)}
          </span>
          <span className="block truncate text-[11px] leading-tight text-white/65">
            {t(`role.${me.role}` as TranslationKey)}
          </span>
        </span>
        <ChevronDown className="hidden size-3.5 text-white/60 xl:block" aria-hidden="true" />
      </button>

      {open ? (
        <div className="fixed end-2 top-[4.25rem] z-50 w-[min(18rem,calc(100vw-1rem))] rounded-xl border border-border bg-card p-2 text-card-foreground shadow-panel sm:absolute sm:end-0 sm:top-full sm:mt-2 sm:w-72">
          <div className="border-b border-border/70 px-3 py-3">
            <p className="text-sm font-semibold">{displayName(me)}</p>
            <p className="mt-0.5 truncate text-xs text-muted-foreground">
              {me.role === 'STUDENT'
                ? `${t('shell.matricule')} ${me.registrationNumber ?? '—'}`
                : me.email}
            </p>
            <div className="mt-2 flex flex-wrap items-center gap-1.5">
              <RoleBadge role={me.role} />
              <StatusBadge status={me.status} />
            </div>
          </div>
          <Link
            to="profil"
            onClick={() => setOpen(false)}
            className="mt-1 flex items-center gap-2 rounded-md px-3 py-2 text-sm text-foreground hover:bg-muted"
          >
            <UserRound className="size-4 text-muted-foreground" aria-hidden="true" />
            {t('nav.profile')}
          </Link>
          <Link
            to="notifications"
            onClick={() => setOpen(false)}
            className="flex items-center justify-between gap-2 rounded-md px-3 py-2 text-sm text-foreground hover:bg-muted"
          >
            <span className="inline-flex items-center gap-2">
              <Bell className="size-4 text-muted-foreground" aria-hidden="true" />
              {t('nav.notifications')}
            </span>
            {unread > 0 ? (
              <span className="rounded-full bg-primary px-1.5 text-[10px] font-semibold text-primary-foreground">
                {unread > 99 ? '99+' : unread}
              </span>
            ) : null}
          </Link>
          <div className="my-1 border-t border-border/70" />
          <div className="hidden flex-wrap items-center gap-2 px-3 pb-2 lg:flex">
            <ThemeToggle />
          </div>
          <div className="my-1 border-t border-border/70" />
          <button
            type="button"
            onClick={onSignOut}
            disabled={isSigningOut}
            className="flex w-full items-center gap-2 rounded-md px-3 py-2 text-sm text-destructive hover:bg-destructive/[0.06] disabled:opacity-50"
          >
            <LogOut className="size-4" aria-hidden="true" />
            {t('shell.quit')}
          </button>
        </div>
      ) : null}
    </div>
  );
}

function MobileDrawer({
  open,
  onClose,
  groups,
  me,
  pathname,
  isSigningOut,
  onSignOut,
}: {
  open: boolean;
  onClose: () => void;
  groups: NavGroup[];
  me: AppUser;
  pathname: string;
  isSigningOut: boolean;
  onSignOut: () => void;
}) {
  const { t } = useI18n();
  const drawerRef = useRef<HTMLElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const [expanded, setExpanded] = useState<string[]>([]);

  useEffect(() => {
    if (!open) {
      return;
    }
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const active = groups.find((group) => groupHasRoute(group, pathname, '/app'));
    setExpanded(active ? [active.id] : []);
    const timer = window.setTimeout(() => closeRef.current?.focus(), 20);

    function onKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        onClose();
        return;
      }
      if (event.key !== 'Tab' || !drawerRef.current) {
        return;
      }
      const focusable = drawerRef.current.querySelectorAll<HTMLElement>(
        'a[href], button:not([disabled]), select, input, [tabindex]:not([tabindex="-1"])',
      );
      if (focusable.length === 0) {
        return;
      }
      const first = focusable[0]!;
      const last = focusable[focusable.length - 1]!;
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    }

    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = previous;
      window.clearTimeout(timer);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open, onClose, groups, pathname]);

  if (!open) {
    return null;
  }

  return (
    <div className="fixed inset-0 z-50 lg:hidden">
      <div
        className="absolute inset-0 bg-foreground/35 backdrop-blur-[1px]"
        onClick={onClose}
        aria-hidden="true"
      />
      <aside
        ref={drawerRef}
        id="mobile-navigation"
        role="dialog"
        aria-modal="true"
        aria-label={t('shell.menu')}
        className="drawer-panel absolute inset-y-0 start-0 flex w-[min(21rem,88vw)] flex-col border-e border-border bg-card shadow-2xl"
      >
        <div className="flex items-center justify-between gap-3 border-b border-border/70 px-4 py-3">
          <Brand />
          <Button
            ref={closeRef}
            type="button"
            variant="ghost"
            size="icon"
            aria-label={t('shell.closeMenu')}
            onClick={onClose}
          >
            <X />
          </Button>
        </div>

        <div className="flex-1 overflow-y-auto overscroll-contain px-3 py-4">
          <nav aria-label={t('brand.space')} className="space-y-1">
            {groups.map((group) => {
              const items = allGroupItems(group);
              const Icon = group.icon;
              const active = groupHasRoute(group, pathname, '/app');

              if (items.length === 1) {
                const only = items[0]!;
                return (
                  <NavLink
                    key={group.id}
                    to={only.to}
                    onClick={onClose}
                    className={({ isActive }) =>
                      cn(
                        'flex items-center gap-2.5 rounded-md px-3 py-2.5 text-sm font-medium transition-colors',
                        isActive
                          ? 'bg-primary/[0.07] text-primary'
                          : 'text-foreground hover:bg-muted',
                      )
                    }
                  >
                    <Icon className="size-4 text-muted-foreground" aria-hidden="true" />
                    {t(only.labelKey)}
                  </NavLink>
                );
              }

              const isExpanded = expanded.includes(group.id);
              return (
                <div key={group.id}>
                  <button
                    type="button"
                    aria-expanded={isExpanded}
                    aria-controls={`mobile-group-${group.id}`}
                    onClick={() =>
                      setExpanded((current) =>
                        current.includes(group.id)
                          ? current.filter((id) => id !== group.id)
                          : [...current, group.id],
                      )
                    }
                    className={cn(
                      'flex w-full items-center gap-2.5 rounded-md px-3 py-2.5 text-sm font-medium transition-colors',
                      active ? 'bg-primary/[0.06] text-primary' : 'text-foreground hover:bg-muted',
                    )}
                  >
                    <Icon className="size-4 text-muted-foreground" aria-hidden="true" />
                    <span className="flex-1 text-start">{t(group.labelKey)}</span>
                    <ChevronDown
                      className={cn(
                        'size-4 text-muted-foreground transition-transform',
                        isExpanded && 'rotate-180',
                      )}
                      aria-hidden="true"
                    />
                  </button>
                  {isExpanded ? (
                    <div id={`mobile-group-${group.id}`} className="mt-0.5 space-y-1 ps-4">
                      {group.columns.map((column) => (
                        <div key={column.titleKey}>
                          {group.columns.length > 1 ? (
                            <p className="px-3 pb-0.5 pt-2 text-[10px] font-semibold uppercase tracking-[0.12em] text-muted-foreground/80">
                              {t(column.titleKey)}
                            </p>
                          ) : null}
                          {column.items.map((entry) => (
                            <NavLink
                              key={entry.to}
                              to={entry.to}
                              onClick={onClose}
                              className={({ isActive }) =>
                                cn(
                                  'block rounded-md border-s-2 px-3 py-2 text-[13px] transition-colors',
                                  isActive
                                    ? 'border-primary bg-primary/[0.05] font-medium text-primary'
                                    : 'border-transparent text-foreground/90 hover:bg-muted',
                                )
                              }
                            >
                              {t(entry.labelKey)}
                            </NavLink>
                          ))}
                        </div>
                      ))}
                    </div>
                  ) : null}
                </div>
              );
            })}
          </nav>
        </div>

        <div className="space-y-3 border-t border-border/70 px-4 py-4">
          <div className="flex flex-wrap items-center gap-2">
            <ThemeToggle />
            <LanguageSelector />
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <RoleBadge role={me.role} />
            <StatusBadge status={me.status} />
          </div>
          <Button
            type="button"
            variant="outline"
            className="w-full justify-start"
            onClick={onSignOut}
            disabled={isSigningOut}
          >
            {isSigningOut ? (
              <span className="size-4 animate-spin rounded-full border-2 border-current border-t-transparent" />
            ) : (
              <LogOut />
            )}
            {t('shell.quit')}
          </Button>
        </div>
      </aside>
    </div>
  );
}

export default function AppLayout() {
  const { t } = useI18n();
  const location = useLocation();
  const [me, setMe] = useState<AppUser | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);
  const [isSigningOut, setIsSigningOut] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const menuButtonRef = useRef<HTMLButtonElement>(null);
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
    // Language changes must not remount the shell or close the mobile drawer.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [refreshKey]);

  function refreshMe() {
    setRefreshKey((value) => value + 1);
  }

  const closeMobile = useCallback(() => {
    setMobileOpen(false);
    window.setTimeout(() => menuButtonRef.current?.focus(), 20);
  }, []);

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

  const groups = useMemo(() => (me ? navigationFor(me) : []), [me]);

  if (loading && !me) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <span className="size-6 animate-spin rounded-full border-2 border-primary border-t-transparent" />
      </div>
    );
  }

  if (!me) {
    return (
      <div className="flex min-h-screen items-center justify-center p-4">
        <Card className="w-full max-w-md">
          <CardHeader>
            <CardTitle>{t('shell.accountUnavailable')}</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <p className="text-sm text-destructive">{error ?? t('shell.reconnect')}</p>
            <Button type="button" variant="outline" onClick={handleSignOut} disabled={isSigningOut}>
              {isSigningOut ? (
                <span className="size-4 animate-spin rounded-full border-2 border-current border-t-transparent" />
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

  return (
    <div className="flex min-h-screen flex-col bg-background">
      <a href="#main" className="skip-link">
        {t('shell.skipToContent')}
      </a>
      <div className="h-[3px] bg-primary" aria-hidden="true" />

      <header className="brand-gradient sticky top-0 z-40 border-b border-white/10 text-white">
        <div className="mx-auto flex h-16 max-w-7xl items-center gap-2 px-4 sm:gap-3 sm:px-6 lg:px-8">
          <Brand tone="inverse" className="shrink-0" nameClassName="hidden xl:block" />

          <DesktopNavigation groups={groups} pathname={location.pathname} unread={unread} />

          <div className="ms-auto flex shrink-0 items-center gap-1 sm:gap-1.5">
            <NavLink
              to="notifications"
              aria-label={t('nav.notifications')}
              className={({ isActive }) =>
                cn(
                  'relative inline-flex size-9 items-center justify-center rounded-md transition-colors',
                  isActive
                    ? 'bg-white/15 text-white'
                    : 'text-white/75 hover:bg-white/10 hover:text-white',
                )
              }
            >
              <Bell className="size-[18px]" aria-hidden="true" />
              {unread > 0 ? (
                <span
                  className="absolute end-1 top-1 inline-flex min-w-4 items-center justify-center rounded-full bg-primary-foreground px-1 text-[9px] font-semibold leading-4 text-primary"
                  aria-hidden="true"
                >
                  {unread > 99 ? '99+' : unread}
                </span>
              ) : null}
              {live ? (
                <span
                  className="absolute bottom-1.5 end-1.5 size-1.5 rounded-full bg-emerald-600 ring-2 ring-white/20"
                  aria-hidden="true"
                />
              ) : null}
            </NavLink>

            <LanguageSelector variant="icon" />

            <UserMenu
              me={me}
              unread={unread}
              isSigningOut={isSigningOut}
              onSignOut={() => void handleSignOut()}
            />

            <Button
              ref={menuButtonRef}
              type="button"
              variant="ghost"
              size="icon"
              className="text-white hover:bg-white/10 hover:text-white lg:hidden"
              aria-label={t('shell.menu')}
              aria-expanded={mobileOpen}
              aria-controls="mobile-navigation"
              onClick={() => setMobileOpen(true)}
            >
              <Menu />
            </Button>
          </div>
        </div>
      </header>

      <main id="main" className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6 sm:py-8 lg:px-8">
        <div className="space-y-4">
          {error ? (
            <div
              role="alert"
              className="rounded-lg border border-destructive/25 bg-destructive/[0.06] px-4 py-3 text-sm text-destructive"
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
        </div>
      </main>

      <footer className="brand-gradient-muted mt-8 border-t border-white/10 text-white">
        <div className="mx-auto grid max-w-7xl gap-6 px-4 py-8 sm:grid-cols-2 sm:px-6 lg:grid-cols-[2fr_1fr_1fr] lg:px-8">
          <div>
            <p className="font-display text-sm font-semibold text-white">
              {t('common.university')}
            </p>
            <p className="mt-2 max-w-md text-xs leading-relaxed text-white/70">
              {t('footer.description')}
            </p>
          </div>
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-white/55">
              {t('footer.quickLinks')}
            </p>
            <div className="mt-2 space-y-1.5 text-xs">
              <Link to="notifications" className="block text-white/70 hover:text-white">
                {t('nav.notifications')}
              </Link>
              <Link to="profil" className="block text-white/70 hover:text-white">
                {t('nav.profile')}
              </Link>
            </div>
          </div>
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-white/55">
              {t('footer.platform')}
            </p>
            <p className="mt-2 text-xs leading-relaxed text-white/70">{t('brand.portal')}</p>
            <p className="mt-1 text-xs leading-relaxed text-white/70">{t('footer.accessNote')}</p>
          </div>
        </div>
        <div className="border-t border-white/10">
          <div className="mx-auto flex max-w-7xl flex-col gap-1 px-4 py-3 text-[11px] text-white/60 sm:flex-row sm:items-center sm:justify-between sm:px-6 lg:px-8">
            <span>{t('footer.rights', { year: new Date().getFullYear() })}</span>
            <span>{t('brand.space')}</span>
          </div>
        </div>
      </footer>

      <MobileDrawer
        open={mobileOpen}
        onClose={closeMobile}
        groups={groups}
        me={me}
        pathname={location.pathname}
        isSigningOut={isSigningOut}
        onSignOut={() => void handleSignOut()}
      />
    </div>
  );
}
