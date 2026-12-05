import { Bell, CheckCheck, ExternalLink, Loader2, Mail } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { useI18n } from '@/i18n/I18nProvider';
import type { TranslationKey } from '@/i18n/translations';
import { apiRequest } from '@/lib/api';
import { formatDateTime } from '@/lib/format';
import type { AppNotification, NotificationPreferences } from '@/lib/types';
import { notificationLink } from '@/lib/use-notification-socket';

type NotificationsResponse = {
  notifications: AppNotification[];
  unread: number;
};

export default function NotificationsPage() {
  const { t } = useI18n();
  const navigate = useNavigate();
  const [data, setData] = useState<NotificationsResponse | null>(null);
  const [preferences, setPreferences] = useState<NotificationPreferences | null>(null);
  const [emailDraft, setEmailDraft] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [preferenceMessage, setPreferenceMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function load() {
    setLoading(true);
    setError(null);
    try {
      const [notifications, prefs] = await Promise.all([
        apiRequest<NotificationsResponse>('/api/notifications/me'),
        apiRequest<NotificationPreferences>('/api/notifications/preferences'),
      ]);
      setData(notifications);
      setPreferences(prefs);
      // Keep an address the user is currently typing: a background notification
      // refresh must not wipe the draft field.
      setEmailDraft((current) => current || (prefs.email ?? ''));
      window.dispatchEvent(new CustomEvent('app:unread', { detail: notifications.unread }));
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : t('notifications.loadError'));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load();
    function onNotification(event: Event) {
      const notification = (event as CustomEvent<AppNotification>).detail;
      setData((current) =>
        current
          ? {
              unread: current.unread + 1,
              notifications: [
                notification,
                ...current.notifications.filter((entry) => entry.id !== notification.id),
              ],
            }
          : current,
      );
    }
    window.addEventListener('app:notification', onNotification);
    window.addEventListener('app:notifications-refresh', load);
    return () => {
      window.removeEventListener('app:notification', onNotification);
      window.removeEventListener('app:notifications-refresh', load);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function markRead(id: string) {
    await apiRequest<void>(`/api/notifications/${id}/read`, { method: 'POST' });
    setData((current) => {
      if (!current) {
        return current;
      }
      const unread = Math.max(0, current.unread - 1);
      window.dispatchEvent(new CustomEvent('app:unread', { detail: unread }));
      return {
        unread,
        notifications: current.notifications.map((entry) =>
          entry.id === id ? { ...entry, readAt: new Date().toISOString() } : entry,
        ),
      };
    });
  }

  async function markAllRead() {
    setBusy(true);
    try {
      await apiRequest<void>('/api/notifications/read-all', { method: 'POST' });
      window.dispatchEvent(new CustomEvent('app:unread', { detail: 0 }));
      setData((current) =>
        current
          ? {
              unread: 0,
              notifications: current.notifications.map((entry) => ({
                ...entry,
                readAt: entry.readAt ?? new Date().toISOString(),
              })),
            }
          : current,
      );
    } finally {
      setBusy(false);
    }
  }

  async function savePreferences(emailEnabled: boolean) {
    setBusy(true);
    setPreferenceMessage(null);
    setError(null);
    try {
      const updated = await apiRequest<NotificationPreferences>('/api/notifications/preferences', {
        method: 'PUT',
        data: { emailEnabled, email: emailDraft.trim() || null },
      });
      setPreferences(updated);
      setEmailDraft(updated.email ?? '');
      setPreferenceMessage(t('notifications.preferencesSaved'));
    } catch (toggleError) {
      setError(
        toggleError instanceof Error ? toggleError.message : t('notifications.preferencesError'),
      );
    } finally {
      setBusy(false);
    }
  }

  const hasDeliveryAddress = Boolean(preferences?.email || emailDraft.trim());

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold">{t('notifications.title')}</h2>
          <p className="text-sm text-muted-foreground">{t('notifications.subtitle')}</p>
        </div>
        {(data?.unread ?? 0) > 0 ? (
          <Button type="button" size="sm" variant="outline" onClick={markAllRead} disabled={busy}>
            <CheckCheck /> {t('notifications.markAll')}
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

      {preferences ? (
        <section className="space-y-4 rounded-lg border bg-card p-4">
          <h3 className="flex items-center gap-2 font-semibold">
            <Mail size={17} /> {t('notifications.preferences')}
          </h3>
          <div className="space-y-2 text-sm">
            <label htmlFor="notification-email" className="font-medium">
              {t('notifications.emailAddress')}
            </label>
            <div className="flex flex-wrap gap-2">
              <input
                id="notification-email"
                type="email"
                inputMode="email"
                autoComplete="email"
                value={emailDraft}
                onChange={(event) => setEmailDraft(event.target.value)}
                placeholder="prenom.nom@exemple.dz"
                className="min-w-0 flex-1 rounded-md border border-input bg-background px-3 py-2 text-sm"
              />
              <Button
                type="button"
                size="sm"
                onClick={() => void savePreferences(preferences.emailEnabled)}
                disabled={busy}
              >
                {t('common.save')}
              </Button>
            </div>
            <p className="text-xs text-muted-foreground">{t('notifications.emailAddressHint')}</p>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3 border-t pt-3 text-sm">
            <div>
              <p className="font-medium">{t('notifications.email')}</p>
              <p className="text-xs text-muted-foreground">{t('notifications.inAppAlways')}</p>
            </div>
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={preferences.emailEnabled}
                onChange={() => void savePreferences(!preferences.emailEnabled)}
                disabled={busy || !hasDeliveryAddress}
                aria-describedby="notification-email-status"
                className="h-4 w-4"
              />
              <span>{t('notifications.emailToggle')}</span>
            </label>
          </div>
          <p id="notification-email-status" className="text-xs text-muted-foreground">
            {preferences.emailConfigured
              ? null
              : `${t('notifications.emailNotConfigured')} ${t('notifications.emailSavedAnyway')}`}
          </p>
          {preferenceMessage ? (
            <p className="text-xs text-emerald-700 dark:text-emerald-300">{preferenceMessage}</p>
          ) : null}
        </section>
      ) : null}

      {loading ? (
        <div className="flex justify-center py-16">
          <Loader2
            className="animate-spin text-muted-foreground"
            aria-label={t('common.loading')}
          />
        </div>
      ) : (
        <div className="space-y-2">
          {(data?.notifications ?? []).map((notification) => {
            const titleKey = `notification.${notification.type}` as TranslationKey;
            const translatedTitle = t(titleKey);
            const title = translatedTitle === titleKey ? notification.title : translatedTitle;
            const link = notificationLink(notification);
            return (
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
                      <p className="font-medium">{title}</p>
                      <p className="text-sm text-muted-foreground">{notification.message}</p>
                      <p className="mt-1 text-xs text-muted-foreground">
                        {formatDateTime(notification.createdAt)}
                      </p>
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-1">
                    <Button type="button" variant="ghost" size="sm" onClick={() => navigate(link)}>
                      <ExternalLink /> {t('notifications.open')}
                    </Button>
                    {!notification.readAt ? (
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => markRead(notification.id)}
                      >
                        {t('notifications.markRead')}
                      </Button>
                    ) : null}
                  </div>
                </div>
              </article>
            );
          })}
          {(data?.notifications.length ?? 0) === 0 ? (
            <p className="rounded-lg border bg-card p-6 text-center text-sm text-muted-foreground">
              {t('notifications.none')}
            </p>
          ) : null}
        </div>
      )}
    </div>
  );
}
