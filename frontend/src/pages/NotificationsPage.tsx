import { Bell, CheckCheck, ExternalLink, Loader2, Mail } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { ErrorAlert } from '@/components/ui/error-alert';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { EmptyState, PageHeader } from '@/components/ui/page';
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
    <div className="space-y-8">
      <PageHeader
        title={t('notifications.title')}
        description={t('notifications.subtitle')}
        actions={
          (data?.unread ?? 0) > 0 ? (
            <Button type="button" size="sm" variant="outline" onClick={markAllRead} disabled={busy}>
              <CheckCheck /> {t('notifications.markAll')}
            </Button>
          ) : null
        }
      />

      {error ? <ErrorAlert message={error} /> : null}

      <div className="grid gap-8 xl:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)] xl:gap-10">
        <section aria-label={t('notifications.title')}>
          {loading ? (
            <div className="flex justify-center py-16">
              <Loader2
                className="animate-spin text-muted-foreground"
                aria-label={t('common.loading')}
              />
            </div>
          ) : (data?.notifications.length ?? 0) === 0 ? (
            <EmptyState icon={<Bell size={22} />} title={t('notifications.none')} />
          ) : (
            <div className="divide-y divide-border overflow-hidden rounded-xl border bg-card">
              {(data?.notifications ?? []).map((notification) => {
                const titleKey = `notification.${notification.type}` as TranslationKey;
                const translatedTitle = t(titleKey);
                const title = translatedTitle === titleKey ? notification.title : translatedTitle;
                const link = notificationLink(notification);
                const unread = !notification.readAt;
                return (
                  <article
                    key={notification.id}
                    className={`relative px-4 py-4 sm:px-5 ${unread ? 'bg-primary/[0.035]' : ''}`}
                  >
                    {unread ? (
                      <span
                        className="absolute inset-y-4 start-0 w-0.5 rounded-full bg-primary"
                        aria-hidden="true"
                      />
                    ) : null}
                    <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                      <div className="flex min-w-0 items-start gap-3">
                        <span
                          className={`mt-1.5 size-1.5 shrink-0 rounded-full ${
                            unread ? 'bg-primary' : 'bg-border'
                          }`}
                          aria-hidden="true"
                        />
                        <div className="min-w-0">
                          <p className={`text-sm ${unread ? 'font-semibold' : 'font-medium'}`}>
                            {title}
                          </p>
                          <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
                            {notification.message}
                          </p>
                          <p className="mt-1.5 text-[11px] text-muted-foreground">
                            {formatDateTime(notification.createdAt)}
                          </p>
                        </div>
                      </div>
                      <div className="flex shrink-0 flex-wrap gap-1 ps-5 sm:ps-0">
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          onClick={() => navigate(link)}
                        >
                          <ExternalLink /> {t('notifications.open')}
                        </Button>
                        {unread ? (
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
            </div>
          )}
        </section>

        {preferences ? (
          <aside>
            <section className="rounded-xl border bg-card">
              <div className="flex items-center gap-2 border-b border-border/70 px-5 py-4">
                <Mail size={16} className="text-muted-foreground" aria-hidden="true" />
                <h2 className="text-sm font-semibold">{t('notifications.preferences')}</h2>
              </div>
              <div className="space-y-4 p-5">
                <div className="space-y-1.5">
                  <Label htmlFor="notification-email">{t('notifications.emailAddress')}</Label>
                  <div className="flex flex-wrap gap-2">
                    <Input
                      id="notification-email"
                      type="email"
                      inputMode="email"
                      autoComplete="email"
                      value={emailDraft}
                      onChange={(event) => setEmailDraft(event.target.value)}
                      placeholder="prenom.nom@exemple.dz"
                      className="min-w-0 flex-1"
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
                  <p className="text-xs leading-relaxed text-muted-foreground">
                    {t('notifications.emailAddressHint')}
                  </p>
                </div>

                <label className="flex items-start justify-between gap-4 border-t border-border/70 pt-4 text-sm">
                  <span className="min-w-0">
                    <span className="block font-medium">{t('notifications.email')}</span>
                    <span className="mt-0.5 block text-xs leading-relaxed text-muted-foreground">
                      {t('notifications.emailToggle')} · {t('notifications.inAppAlways')}
                    </span>
                  </span>
                  <input
                    type="checkbox"
                    checked={preferences.emailEnabled}
                    onChange={() => void savePreferences(!preferences.emailEnabled)}
                    disabled={busy || !hasDeliveryAddress}
                    aria-label={t('notifications.emailToggle')}
                    aria-describedby="notification-email-status"
                    className="mt-0.5 size-4 shrink-0 rounded border-input accent-primary"
                  />
                </label>

                {!preferences.emailConfigured ? (
                  <p
                    id="notification-email-status"
                    className="text-xs leading-relaxed text-muted-foreground"
                  >
                    {t('notifications.emailNotConfigured')} {t('notifications.emailSavedAnyway')}
                  </p>
                ) : null}
                {preferenceMessage ? (
                  <p className="text-xs text-emerald-700 dark:text-emerald-300">
                    {preferenceMessage}
                  </p>
                ) : null}
              </div>
            </section>
          </aside>
        ) : null}
      </div>
    </div>
  );
}
