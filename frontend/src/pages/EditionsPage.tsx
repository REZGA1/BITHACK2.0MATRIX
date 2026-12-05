import { Download, Loader2 } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { ErrorAlert } from '@/components/ui/error-alert';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { PageHeader, SectionHeader, Stat, StatGrid } from '@/components/ui/page';
import { Select } from '@/components/ui/select';
import { useI18n } from '@/i18n/I18nProvider';
import { apiDownload, apiRequest } from '@/lib/api';
import { useAppContext } from '@/lib/app-context';
import { dateInputValue, formatDate, startOfWeek } from '@/lib/format';
import type { Department, Room, RoomOccupancy } from '@/lib/types';

type TeacherOption = {
  id: string;
  name: string;
  grade: string | null;
  teacherStatus: string | null;
  departmentName?: string | null;
};

function safeFileName(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9._-]+/g, '-')
    .toLowerCase();
}

async function downloadPdf(path: string, fileName: string): Promise<void> {
  const blob = await apiDownload(path);
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = fileName;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}

export default function EditionsPage() {
  const { me } = useAppContext();
  const { t } = useI18n();
  const isDoyen = me.role === 'DOYEN';
  const allowed = me.role === 'CHEF_DE_DEPARTEMENT' || isDoyen || me.role === 'RECTORAT';

  const [departments, setDepartments] = useState<Department[]>([]);
  const [teachers, setTeachers] = useState<TeacherOption[]>([]);
  const [rooms, setRooms] = useState<Room[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [downloading, setDownloading] = useState<string | null>(null);

  const [specialization, setSpecialization] = useState('');
  const [section, setSection] = useState('');
  const [semester, setSemester] = useState<'S1' | 'S2' | ''>('');
  const [teacherId, setTeacherId] = useState('');
  const [roomId, setRoomId] = useState('');
  const [weekStart, setWeekStart] = useState(() => dateInputValue(startOfWeek()));
  const [occupancy, setOccupancy] = useState<RoomOccupancy | null>(null);
  const [occupancyLoading, setOccupancyLoading] = useState(false);

  useEffect(() => {
    if (!allowed) {
      setLoading(false);
      return;
    }
    let cancelled = false;
    async function load() {
      setLoading(true);
      setError(null);
      try {
        const [departmentsResult, teachersResult, roomsResult] = await Promise.all([
          apiRequest<{ departments: Department[] }>('/api/departments'),
          apiRequest<{ teachers: TeacherOption[] }>('/api/editions/teachers'),
          apiRequest<{ rooms: Room[] }>('/api/rooms'),
        ]);
        if (cancelled) return;
        setDepartments(departmentsResult.departments);
        setTeachers(teachersResult.teachers);
        setRooms(roomsResult.rooms);
      } catch (loadError) {
        if (!cancelled) {
          setError(loadError instanceof Error ? loadError.message : t('editions.loadError'));
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    void load();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [allowed]);

  const groups = useMemo(() => departments.flatMap((entry) => entry.groups), [departments]);
  const specializations = useMemo(
    () =>
      [
        ...new Set(
          groups
            .map((entry) => entry.specialization)
            .filter((value): value is string => Boolean(value)),
        ),
      ].sort((a, b) => a.localeCompare(b, 'fr')),
    [groups],
  );
  const sections = useMemo(
    () =>
      [
        ...new Set(
          groups
            .filter((entry) => !specialization || entry.specialization === specialization)
            .map((entry) => entry.section)
            .filter((value): value is string => Boolean(value)),
        ),
      ].sort((a, b) => a.localeCompare(b, 'fr')),
    [groups, specialization],
  );
  const availableRooms = useMemo(() => {
    if (isDoyen || me.role === 'RECTORAT') return rooms;
    return rooms.filter((room) => room.departmentId === me.departmentId);
  }, [rooms, isDoyen, me.role, me.departmentId]);

  async function download(key: string, path: string, fileName: string) {
    setDownloading(key);
    setError(null);
    try {
      await downloadPdf(path, fileName);
    } catch (downloadError) {
      setError(
        downloadError instanceof Error ? downloadError.message : t('editions.downloadError'),
      );
    } finally {
      setDownloading(null);
    }
  }

  function specialtyDownload(kind: 'timetable' | 'emd') {
    if (!specialization) {
      setError(t('editions.required'));
      return;
    }
    const params = new URLSearchParams({ specialization });
    if (section) params.set('section', section);
    if (semester) params.set('semester', semester);
    void download(
      kind,
      `/api/editions/${kind}.pdf?${params.toString()}`,
      `${kind === 'timetable' ? 'EDT' : 'EMD'}-${safeFileName(specialization)}.pdf`,
    );
  }

  function teacherDownload(kind: 'teacher-timetable' | 'teacher-workload') {
    if (!teacherId) {
      setError(t('editions.teacherRequired'));
      return;
    }
    const params = new URLSearchParams({ teacherId });
    void download(
      kind,
      `/api/editions/${kind}.pdf?${params.toString()}`,
      `${kind}-${teacherId.slice(0, 8)}.pdf`,
    );
  }

  useEffect(() => {
    if (!roomId) {
      setOccupancy(null);
      return;
    }
    let cancelled = false;
    async function loadOccupancy() {
      setOccupancyLoading(true);
      setError(null);
      try {
        const result = await apiRequest<RoomOccupancy>(
          `/api/rooms/${roomId}/occupancy?weekStart=${encodeURIComponent(weekStart)}`,
        );
        if (!cancelled) setOccupancy(result);
      } catch (loadError) {
        if (!cancelled) {
          setOccupancy(null);
          setError(loadError instanceof Error ? loadError.message : t('editions.loadError'));
        }
      } finally {
        if (!cancelled) setOccupancyLoading(false);
      }
    }
    void loadOccupancy();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [roomId, weekStart]);

  if (!allowed) {
    return <ErrorAlert message={t('editions.accessDenied')} />;
  }

  return (
    <div className="space-y-8">
      <PageHeader title={t('editions.title')} description={t('editions.subtitle')} />

      {error ? <ErrorAlert message={error} /> : null}

      {loading ? (
        <div className="flex justify-center py-16">
          <Loader2 className="animate-spin text-muted-foreground" />
        </div>
      ) : (
        <div className="grid gap-5 xl:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle>{t('editions.timetable')}</CardTitle>
              <p className="text-sm text-muted-foreground">{t('editions.weekHint')}</p>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="grid gap-3 sm:grid-cols-3">
                <div className="space-y-1.5">
                  <Label htmlFor="edition-specialty">{t('editions.specialty')}</Label>
                  <Select
                    id="edition-specialty"
                    value={specialization}
                    onChange={(event) => {
                      setSpecialization(event.target.value);
                      setSection('');
                    }}
                  >
                    <option value="">{t('editions.choose')}</option>
                    {specializations.map((entry) => (
                      <option key={entry} value={entry}>
                        {entry}
                      </option>
                    ))}
                  </Select>
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="edition-section">
                    {t('editions.section')} ({t('editions.optional')})
                  </Label>
                  <Select
                    id="edition-section"
                    value={section}
                    onChange={(event) => setSection(event.target.value)}
                  >
                    <option value="">{t('common.all')}</option>
                    {sections.map((entry) => (
                      <option key={entry} value={entry}>
                        {entry}
                      </option>
                    ))}
                  </Select>
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="edition-semester">{t('common.semester')}</Label>
                  <Select
                    id="edition-semester"
                    value={semester}
                    onChange={(event) => setSemester(event.target.value as 'S1' | 'S2' | '')}
                  >
                    <option value="">{t('common.all')}</option>
                    <option value="S1">{t('semester.S1')}</option>
                    <option value="S2">{t('semester.S2')}</option>
                  </Select>
                </div>
              </div>
              <div className="flex flex-wrap gap-2">
                <Button
                  type="button"
                  onClick={() => specialtyDownload('timetable')}
                  disabled={downloading !== null}
                >
                  {downloading === 'timetable' ? (
                    <Loader2 className="animate-spin" />
                  ) : (
                    <Download />
                  )}
                  {t('editions.download')}
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => specialtyDownload('emd')}
                  disabled={downloading !== null}
                >
                  {downloading === 'emd' ? <Loader2 className="animate-spin" /> : <Download />}
                  {t('editions.emd')}
                </Button>
              </div>
              {specializations.length === 0 ? (
                <p className="text-sm text-muted-foreground">{t('editions.noSpecialty')}</p>
              ) : null}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>{t('editions.teacherTimetable')}</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="space-y-1.5">
                <Label htmlFor="edition-teacher">{t('editions.teacher')}</Label>
                <Select
                  id="edition-teacher"
                  value={teacherId}
                  onChange={(event) => setTeacherId(event.target.value)}
                >
                  <option value="">{t('teachingAdmin.selectTeacher')}</option>
                  {teachers.map((entry) => (
                    <option key={entry.id} value={entry.id}>
                      {entry.name}
                    </option>
                  ))}
                </Select>
              </div>
              <div className="flex flex-wrap gap-2">
                <Button
                  type="button"
                  onClick={() => teacherDownload('teacher-timetable')}
                  disabled={downloading !== null}
                >
                  {downloading === 'teacher-timetable' ? (
                    <Loader2 className="animate-spin" />
                  ) : (
                    <Download />
                  )}
                  {t('editions.download')}
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => teacherDownload('teacher-workload')}
                  disabled={downloading !== null}
                >
                  {downloading === 'teacher-workload' ? (
                    <Loader2 className="animate-spin" />
                  ) : (
                    <Download />
                  )}
                  {t('editions.teacherWorkload')}
                </Button>
              </div>
              {teachers.length === 0 ? (
                <p className="text-sm text-muted-foreground">{t('editions.noTeacher')}</p>
              ) : null}
            </CardContent>
          </Card>

          <Card className="xl:col-span-2">
            <CardHeader>
              <CardTitle>{t('editions.roomOccupancy')}</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                <div className="space-y-1.5">
                  <Label htmlFor="edition-room">{t('editions.room')}</Label>
                  <Select
                    id="edition-room"
                    value={roomId}
                    onChange={(event) => setRoomId(event.target.value)}
                  >
                    <option value="">{t('editions.choose')}</option>
                    {availableRooms.map((room) => (
                      <option key={room.id} value={room.id}>
                        {room.name} · {room.type}
                      </option>
                    ))}
                  </Select>
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="edition-week">{t('editions.week')}</Label>
                  <Input
                    id="edition-week"
                    type="date"
                    value={weekStart}
                    onChange={(event) => setWeekStart(event.target.value)}
                  />
                </div>
              </div>

              {availableRooms.length === 0 ? (
                <p className="text-sm text-muted-foreground">{t('editions.noRooms')}</p>
              ) : null}

              {occupancyLoading ? (
                <div className="flex justify-center py-6">
                  <Loader2 className="animate-spin text-muted-foreground" />
                </div>
              ) : occupancy ? (
                <>
                  <StatGrid>
                    <Stat
                      label={t('editions.occupancyRate')}
                      value={`${occupancy.occupancyRate}%`}
                    />
                    <Stat label={t('editions.occupiedSlots')} value={occupancy.occupiedSlots} />
                    <Stat label={t('editions.freeSlots')} value={occupancy.freeSlots} />
                    <Stat label={t('editions.totalSlots')} value={occupancy.totalSlots} />
                  </StatGrid>

                  <SectionHeader
                    title={t('editions.grid')}
                    description={`${formatDate(occupancy.weekStart)} — ${formatDate(occupancy.weekEnd)}`}
                  />

                  <div className="overflow-x-auto">
                    <table className="min-w-full border-collapse text-xs">
                      <thead>
                        <tr>
                          <th className="border bg-muted/40 px-2 py-2 text-start">
                            {t('common.time')}
                          </th>
                          {occupancy.days.map((day) => (
                            <th key={day.date} className="border bg-muted/40 px-2 py-2">
                              {day.label}
                              {day.blockedBy ? (
                                <span className="block font-normal text-muted-foreground">
                                  {t('editions.blocked')} · {day.blockedBy}
                                </span>
                              ) : null}
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {occupancy.days[0]?.slots.map((slot, slotIndex) => (
                          <tr key={`${slot.start}-${slot.end}`}>
                            <th className="border bg-muted/20 px-2 py-2 text-start font-medium">
                              {slot.start} — {slot.end}
                            </th>
                            {occupancy.days.map((day) => {
                              const cell = day.slots[slotIndex];
                              return (
                                <td key={day.date} className="border px-2 py-2 align-top">
                                  {cell && cell.entries.length > 0 ? (
                                    <div className="space-y-1">
                                      {cell.entries.map((entry) => (
                                        <div key={`${entry.kind}-${entry.id}`}>
                                          <p className="font-medium">{entry.title}</p>
                                          <p className="text-muted-foreground">
                                            {entry.groupName}
                                            {entry.teacherName ? ` · ${entry.teacherName}` : ''}
                                          </p>
                                        </div>
                                      ))}
                                    </div>
                                  ) : (
                                    <span className="text-muted-foreground">
                                      {t('editions.noEntry')}
                                    </span>
                                  )}
                                </td>
                              );
                            })}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </>
              ) : null}
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
}
