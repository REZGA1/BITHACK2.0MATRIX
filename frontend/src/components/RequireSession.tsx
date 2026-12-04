import { Loader2 } from 'lucide-react';
import { Navigate, Outlet } from 'react-router-dom';
import { authClient } from '@/lib/auth-client';
import { useI18n } from '@/i18n/I18nProvider';

export default function RequireSession() {
  const { data: session, isPending } = authClient.useSession();
  const { t } = useI18n();

  if (isPending) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <Loader2 className="animate-spin text-muted-foreground" aria-label={t('common.loading')} />
      </div>
    );
  }

  if (!session) {
    return <Navigate to="/connexion" replace />;
  }

  return <Outlet />;
}
