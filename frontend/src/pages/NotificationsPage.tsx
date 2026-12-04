import { Bell, CheckCheck, Loader2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { apiRequest } from '@/lib/api';
import { formatDateTime } from '@/lib/format';
import type { AppNotification } from '@/lib/types';

type NotificationsResponse = {
  notifications: AppNotification[];
  unread: number;
};

export default function NotificationsPage() {
  const [data, setData] = useState<NotificationsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function load() {
    setLoading(true);
    setError(null);
    try {
      setData(await apiRequest<NotificationsResponse>('/api/notifications/me'));
    } catch (loadError) {
      setError(
        loadError instanceof Error ? loadError.message : 'Impossible de charger les notifications.',
      );
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load();
  }, []);

  async function markRead(id: string) {
    await apiRequest<void>(`/api/notifications/${id}/read`, { method: 'POST' });
    await load();
  }

  async function markAllRead() {
    setBusy(true);
    try {
      await apiRequest<void>('/api/notifications/read-all', { method: 'POST' });
      await load();
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold">Notifications</h2>
          <p className="text-sm text-muted-foreground">
            Emploi du temps, justificatifs et alertes d’absence.
          </p>
        </div>
        {(data?.unread ?? 0) > 0 ? (
          <Button type="button" size="sm" variant="outline" onClick={markAllRead} disabled={busy}>
            <CheckCheck /> Tout marquer comme lu
          </Button>
        ) : null}
      </div>

      {error ? (
        <div
          role="alert"
          className="rounded-md border border-destructive/50 bg-destructive/10 p-3 text-sm text-destructive"
        >
          {error}
        </div>
      ) : null}

      {loading ? (
        <div className="flex justify-center py-16">
          <Loader2 className="animate-spin text-muted-foreground" aria-label="Chargement" />
        </div>
      ) : (
        <div className="space-y-2">
          {(data?.notifications ?? []).map((notification) => (
            <article
              key={notification.id}
              className={`rounded-lg border p-4 ${
                notification.readAt ? 'bg-card' : 'border-primary/30 bg-primary/5'
              }`}
            >
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="flex items-start gap-2">
                  <Bell size={16} className="mt-0.5 shrink-0 text-muted-foreground" />
                  <div>
                    <p className="font-medium">{notification.title}</p>
                    <p className="text-sm text-muted-foreground">{notification.message}</p>
                    <p className="mt-1 text-xs text-muted-foreground">
                      {formatDateTime(notification.createdAt)}
                    </p>
                  </div>
                </div>
                {!notification.readAt ? (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => markRead(notification.id)}
                  >
                    Marquer lu
                  </Button>
                ) : null}
              </div>
            </article>
          ))}
          {(data?.notifications.length ?? 0) === 0 ? (
            <p className="rounded-lg border bg-card p-6 text-center text-sm text-muted-foreground">
              Aucune notification pour le moment.
            </p>
          ) : null}
        </div>
      )}
    </div>
  );
}
