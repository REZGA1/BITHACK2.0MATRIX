import { ChevronLeft, ChevronRight, Loader2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { ErrorAlert } from '@/components/ui/error-alert';
import { Select } from '@/components/ui/select';
import { useI18n } from '@/i18n/I18nProvider';
import type { TranslationKey } from '@/i18n/translations';
import { apiRequest } from '@/lib/api';
import { useAppContext } from '@/lib/app-context';
import { addDays, formatShortDate, formatTime, startOfWeek } from '@/lib/format';
import type { Room, RoomOccupancy } from '@/lib/types';

export default function RoomsPage() {
  const { me } = useAppContext();
  const { t } = useI18n();
  const [rooms, setRooms] = useState<Room[]>([]);
  const [selectedRoomId, setSelectedRoomId] = useState('');
  const [weekStart, setWeekStart] = useState(() => startOfWeek());
  const [occupancy, setOccupancy] = useState<RoomOccupancy | null>(null);
  const [loading, setLoading] = useState(true);
  const [occupancyLoading, setOccupancyLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const allowed = me.role === 'STAFF' || me.role === 'DOYEN' || me.role === 'RECTORAT';

  useEffect(() => {
    if (!allowed) {
      setLoading(false);
      return;
    }

    let cancelled = false;
    async function loadRooms() {
      setLoading(true);
      setError(null);
      try {
        const result = await apiRequest<{ rooms: Room[] }>('/api/rooms');
        if (!cancelled) {
          setRooms(result.rooms);
          setSelectedRoomId((current) => current || result.rooms[0]?.id || '');
        }
      } catch (loadError) {
        if (!cancelled) {
          setError(loadError instanceof Error ? loadError.message : t('rooms.loadError'));
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    void loadRooms();
    return () => {
      cancelled = true;
    };
  }, [allowed, t]);

  useEffect(() => {
    if (!selectedRoomId) {
      setOccupancy(null);
      return;
    }

    let cancelled = false;
    async function loadOccupancy() {
      setOccupancyLoading(true);
      setError(null);
      try {
        const params = new URLSearchParams({ weekStart: weekStart.toISOString() });
        const result = await apiRequest<RoomOccupancy>(
          `/api/rooms/${selectedRoomId}/occupancy?${params.toString()}`,
        );
        if (!cancelled) {
          setOccupancy(result);
        }
      } catch (loadError) {
        if (!cancelled) {
          setError(loadError instanceof Error ? loadError.message : t('rooms.occupancyError'));
          setOccupancy(null);
        }
      } finally {
        if (!cancelled) {
          setOccupancyLoading(false);
        }
      }
    }

    void loadOccupancy();
    return () => {
      cancelled = true;
    };
  }, [selectedRoomId, weekStart, t]);

  if (!allowed) {
    return <ErrorAlert message={t('rooms.restricted')} />;
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold">{t('rooms.title')}</h2>
          <p className="text-sm text-muted-foreground">{t('rooms.subtitle')}</p>
        </div>
      </div>

      <ErrorAlert message={error} />

      {loading ? (
        <div className="flex justify-center py-10">
          <Loader2
            className="animate-spin text-muted-foreground"
            aria-label={t('common.loading')}
          />
        </div>
      ) : rooms.length === 0 ? (
        <p className="rounded-lg border bg-card p-6 text-center text-sm text-muted-foreground">
          {t('rooms.none')}
        </p>
      ) : (
        <Card>
          <CardHeader>
            <CardTitle>{t('rooms.listTitle')}</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b text-left">
                    <th className="px-2 py-2">{t('common.room')}</th>
                    <th className="px-2 py-2">{t('rooms.building')}</th>
                    <th className="px-2 py-2">{t('common.type')}</th>
                    <th className="px-2 py-2">{t('rooms.capacity')}</th>
                    <th className="px-2 py-2">{t('common.status')}</th>
                    <th className="px-2 py-2">{t('common.department')}</th>
                    <th className="px-2 py-2">{t('rooms.attributedBy')}</th>
                  </tr>
                </thead>
                <tbody>
                  {rooms.map((room) => (
                    <tr key={room.id} className="border-b last:border-0">
                      <td className="px-2 py-2 font-medium">{room.name}</td>
                      <td className="px-2 py-2">{room.building ?? '—'}</td>
                      <td className="px-2 py-2">
                        {t(`rooms.type.${room.type}` as TranslationKey)}
                      </td>
                      <td className="px-2 py-2">{room.capacity ?? '—'}</td>
                      <td className="px-2 py-2">
                        <span
                          className={`inline-flex rounded-full border px-2 py-0.5 text-xs font-medium ${
                            room.status === 'MAINTENANCE'
                              ? 'border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-300'
                              : 'border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                          }`}
                        >
                          {t(`rooms.status.${room.status}` as TranslationKey)}
                        </span>
                      </td>
                      <td className="px-2 py-2">{room.departmentName ?? t('rooms.shared')}</td>
                      <td className="px-2 py-2">
                        {room.attributedByName ?? '—'}
                        {room.attributedAt ? (
                          <span className="block text-xs text-muted-foreground">
                            {formatShortDate(room.attributedAt)}
                          </span>
                        ) : null}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader>
          <CardTitle>{t('rooms.occupancyTitle')}</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex flex-wrap items-end gap-3">
            <div className="min-w-48 space-y-1">
              <label className="text-xs font-medium text-muted-foreground" htmlFor="occupancy-room">
                {t('common.room')}
              </label>
              <Select
                id="occupancy-room"
                value={selectedRoomId}
                onChange={(event) => setSelectedRoomId(event.target.value)}
              >
                {rooms.map((room) => (
                  <option key={room.id} value={room.id}>
                    {room.name}
                  </option>
                ))}
              </Select>
            </div>
            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setWeekStart(addDays(weekStart, -7))}
              >
                <ChevronLeft className="rtl-flip" />
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setWeekStart(startOfWeek())}
              >
                {t('rooms.thisWeek')}
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setWeekStart(addDays(weekStart, 7))}
              >
                <ChevronRight className="rtl-flip" />
              </Button>
            </div>
            <p className="text-sm text-muted-foreground">
              {formatShortDate(weekStart)} — {formatShortDate(addDays(weekStart, 5))}
            </p>
          </div>

          {occupancyLoading ? (
            <div className="flex justify-center py-8">
              <Loader2
                className="animate-spin text-muted-foreground"
                aria-label={t('common.loading')}
              />
            </div>
          ) : occupancy ? (
            <>
              <div className="flex flex-wrap items-center gap-4 rounded-lg border bg-muted/30 p-3 text-sm">
                <p>
                  <span className="text-muted-foreground">{t('common.rate')} : </span>
                  <span className="text-lg font-semibold">{occupancy.occupancyRate} %</span>
                </p>
                <p className="text-muted-foreground">
                  {t('rooms.occupied')} :{' '}
                  <span className="font-medium text-foreground">{occupancy.occupiedSlots}</span> /{' '}
                  {occupancy.totalSlots} · {t('rooms.free')} :{' '}
                  <span className="font-medium text-foreground">{occupancy.freeSlots}</span>
                </p>
                <p className="text-muted-foreground">
                  {t('rooms.room')} :{' '}
                  <span className="font-medium text-foreground">{occupancy.room.name}</span>
                </p>
              </div>

              <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
                {occupancy.days.map((day) => (
                  <section key={day.date} className="rounded-lg border bg-card p-2">
                    <h3 className="border-b pb-1 text-xs font-semibold capitalize">{day.label}</h3>
                    {day.blockedBy ? (
                      <p className="mt-1 rounded bg-amber-500/10 px-2 py-1 text-[11px] text-amber-700 dark:text-amber-300">
                        {t('rooms.blockedBy', { name: day.blockedBy })}
                      </p>
                    ) : null}
                    <div className="mt-1 space-y-1">
                      {day.slots.map((slot) => (
                        <div
                          key={`${day.date}-${slot.start}`}
                          className={`rounded border px-1.5 py-1 text-[11px] ${
                            slot.entries.length > 0
                              ? 'border-primary/30 bg-primary/5'
                              : 'border-dashed text-muted-foreground'
                          }`}
                        >
                          <p className="font-medium">
                            {slot.start}–{slot.end}
                          </p>
                          {slot.entries.length === 0 ? (
                            <p>{t('rooms.slotFree')}</p>
                          ) : (
                            slot.entries.map((entry) => (
                              <p key={`${entry.kind}-${entry.id}-${slot.start}`} className="mt-0.5">
                                <span className="me-1 rounded bg-muted px-1">
                                  {entry.kind === 'COURSE' ? t('rooms.course') : t('rooms.exam')}
                                </span>
                                {formatTime(entry.startsAt)} {entry.title}
                                <span className="block text-muted-foreground">
                                  {entry.groupName}
                                  {entry.teacherName ? ` · ${entry.teacherName}` : ''}
                                </span>
                              </p>
                            ))
                          )}
                        </div>
                      ))}
                    </div>
                  </section>
                ))}
              </div>
              <p className="text-xs text-muted-foreground">{t('rooms.occupancyHint')}</p>
            </>
          ) : null}
        </CardContent>
      </Card>
    </div>
  );
}
