import { Loader2, LogOut } from 'lucide-react';
import { useEffect, useState } from 'react';
import { NavLink, Outlet } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { RoleBadge, StatusBadge } from '@/components/UserBadges';
import { apiRequest } from '@/lib/api';
import { authClient } from '@/lib/auth-client';
import { displayName, isAdminRole, type AppUser } from '@/lib/types';

type NavItem = {
  to: string;
  label: string;
};

function navigationFor(user: AppUser): NavItem[] {
  if (user.role === 'STUDENT') {
    return [
      { to: 'tableau-de-bord', label: 'Tableau de bord' },
      { to: 'emploi-du-temps', label: 'Emploi du temps' },
      { to: 'presences', label: 'Mes absences' },
      { to: 'pointage', label: 'Pointage QR' },
      { to: 'supports', label: 'Supports de cours' },
      { to: 'notes', label: 'Notes PROGRES' },
      { to: 'notifications', label: 'Notifications' },
      { to: 'profil', label: 'Profil' },
    ];
  }

  if (user.role === 'TEACHER') {
    return [
      { to: 'emploi-du-temps', label: 'Mon emploi du temps' },
      { to: 'presences', label: 'Feuilles de présence' },
      { to: 'supports', label: 'Mes supports' },
      { to: 'notifications', label: 'Notifications' },
      { to: 'profil', label: 'Profil' },
    ];
  }

  if (isAdminRole(user.role)) {
    return [
      { to: 'emploi-du-temps', label: 'Emploi du temps' },
      { to: 'presences', label: 'Présences' },
      { to: 'justificatifs', label: 'Justificatifs' },
      { to: 'supports', label: 'Supports' },
      { to: 'notes', label: 'Notes PROGRES' },
      { to: 'administration', label: 'Administration' },
      { to: 'notifications', label: 'Notifications' },
      { to: 'profil', label: 'Profil' },
    ];
  }

  return [
    { to: 'emploi-du-temps', label: 'Emploi du temps' },
    { to: 'supports', label: 'Supports' },
    { to: 'notifications', label: 'Notifications' },
    { to: 'profil', label: 'Profil' },
  ];
}

function Notice({ children }: { children: React.ReactNode }) {
  return (
    <div className="rounded-md border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
      {children}
    </div>
  );
}

export default function AppLayout() {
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
            loadError instanceof Error ? loadError.message : 'Impossible de charger votre compte.',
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
  }, [refreshKey]);

  function refreshMe() {
    setRefreshKey((value) => value + 1);
  }

  async function handleSignOut() {
    setIsSigningOut(true);
    try {
      await authClient.signOut();
    } finally {
      // A full reload discards any cached session state; navigating inside the
      // SPA could race with the session hook and bounce the user back into the
      // authenticated layout.
      window.location.assign('/connexion');
    }
  }

  if (loading && !me) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <Loader2 className="animate-spin text-muted-foreground" aria-label="Chargement" />
      </div>
    );
  }

  if (!me) {
    return (
      <div className="flex min-h-screen items-center justify-center p-4">
        <Card className="w-full max-w-md">
          <CardHeader>
            <CardTitle className="text-xl">Compte indisponible</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <p className="text-sm text-destructive">{error ?? 'Veuillez vous reconnecter.'}</p>
            <Button type="button" variant="outline" onClick={handleSignOut} disabled={isSigningOut}>
              {isSigningOut ? <Loader2 className="animate-spin" /> : <LogOut />}
              Se déconnecter
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  const navItems = navigationFor(me);

  return (
    <div className="min-h-screen">
      <header className="border-b bg-background">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3">
          <div>
            <p className="text-xs uppercase tracking-wider text-muted-foreground">
              PUI · R2 Pédagogie
            </p>
            <h1 className="text-lg font-semibold">Espace pédagogique</h1>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <div className="text-right">
              <p className="text-sm font-medium">{displayName(me)}</p>
              <p className="text-xs text-muted-foreground">
                {me.role === 'STUDENT' ? `Matricule ${me.registrationNumber ?? '—'}` : me.email}
              </p>
            </div>
            <RoleBadge role={me.role} />
            <StatusBadge status={me.status} />
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={handleSignOut}
              disabled={isSigningOut}
            >
              {isSigningOut ? <Loader2 className="animate-spin" /> : <LogOut />}
              Quitter
            </Button>
          </div>
        </div>
        <nav className="mx-auto flex max-w-7xl gap-1 overflow-x-auto px-4 pb-2">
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
              {item.label}
            </NavLink>
          ))}
        </nav>
      </header>

      <main className="mx-auto max-w-7xl space-y-4 px-4 py-5">
        {error ? (
          <div
            role="alert"
            className="rounded-md border border-destructive/50 bg-destructive/10 p-3 text-sm text-destructive"
          >
            {error}
          </div>
        ) : null}

        {me.status === 'PENDING_APPROVAL' ? (
          <Notice>
            Votre compte enseignant est en attente de validation par le Doyen. Les fonctions
            pédagogiques seront disponibles après approbation et affectation à un département.
          </Notice>
        ) : null}

        {me.role === 'STUDENT' && (!me.departmentId || !me.groupId) ? (
          <Notice>
            Votre département ou votre groupe académique n’est pas encore renseigné. Contactez
            l’administration pour accéder à votre emploi du temps.
          </Notice>
        ) : null}

        {me.role === 'STAFF' && me.permissions.length === 0 ? (
          <Notice>
            Aucune permission ne vous a été attribuée. Contactez le Doyen ou votre supérieur.
          </Notice>
        ) : null}

        <Outlet context={{ me, refreshMe }} />
      </main>
    </div>
  );
}
