import { Loader2, Plus } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select } from '@/components/ui/select';
import { useI18n } from '@/i18n/I18nProvider';
import type { TranslationKey } from '@/i18n/translations';
import { apiRequest } from '@/lib/api';
import type { AppUser, Course, Department, Room, RoomStatus, RoomType } from '@/lib/types';

type ResourcesPanelProps = {
  actor: AppUser;
  departments: Department[];
};

export default function ResourcesPanel({ actor, departments }: ResourcesPanelProps) {
  const { t } = useI18n();
  const isDoyen = actor.role === 'DOYEN';
  const [courses, setCourses] = useState<Course[]>([]);
  const [rooms, setRooms] = useState<Room[]>([]);
  const [courseCode, setCourseCode] = useState('');
  const [courseName, setCourseName] = useState('');
  const [courseLevel, setCourseLevel] = useState('');
  const [courseHours, setCourseHours] = useState('');
  const [courseThreshold, setCourseThreshold] = useState('5');
  const [courseCountAbsences, setCourseCountAbsences] = useState(true);
  const [courseCountLectures, setCourseCountLectures] = useState(false);
  const [courseDepartmentId, setCourseDepartmentId] = useState(
    isDoyen ? '' : (actor.departmentId ?? ''),
  );
  const [roomName, setRoomName] = useState('');
  const [roomBuilding, setRoomBuilding] = useState('');
  const [roomCapacity, setRoomCapacity] = useState('');
  const [roomType, setRoomType] = useState<RoomType>('TD');
  const [roomStatus, setRoomStatus] = useState<RoomStatus>('AVAILABLE');
  const [roomEquipment, setRoomEquipment] = useState('');
  const [roomDepartmentId, setRoomDepartmentId] = useState(
    isDoyen ? '' : (actor.departmentId ?? ''),
  );
  const [assignmentDrafts, setAssignmentDrafts] = useState<
    Record<string, { departmentId: string; reason: string }>
  >({});
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [savingId, setSavingId] = useState<string | null>(null);
  const [thresholdDrafts, setThresholdDrafts] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);

  async function load() {
    setLoading(true);
    setError(null);
    try {
      const [coursesResult, roomsResult] = await Promise.all([
        apiRequest<{ courses: Course[] }>('/api/courses'),
        apiRequest<{ rooms: Room[] }>('/api/rooms'),
      ]);
      setCourses(coursesResult.courses);
      setRooms(roomsResult.rooms);
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : t('resourcesPanel.loadError'));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function createCourse(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setBusy(true);
    try {
      await apiRequest('/api/courses', {
        method: 'POST',
        data: {
          code: courseCode,
          name: courseName,
          level: courseLevel || undefined,
          teachingHours: courseHours ? Number(courseHours) : undefined,
          absenceThreshold: Number(courseThreshold),
          countAbsences: courseCountAbsences,
          countLectures: courseCountLectures,
          departmentId: isDoyen ? courseDepartmentId : (actor.departmentId ?? ''),
        },
      });
      setCourseCode('');
      setCourseName('');
      setCourseLevel('');
      setCourseHours('');
      setCourseThreshold('5');
      setCourseCountAbsences(true);
      setCourseCountLectures(false);
      await load();
    } catch (createError) {
      setError(
        createError instanceof Error ? createError.message : t('resourcesPanel.createError'),
      );
    } finally {
      setBusy(false);
    }
  }

  async function createRoom(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setBusy(true);
    try {
      await apiRequest('/api/rooms', {
        method: 'POST',
        data: {
          name: roomName,
          building: roomBuilding || undefined,
          capacity: roomCapacity ? Number(roomCapacity) : undefined,
          type: roomType,
          status: roomStatus,
          equipment: roomEquipment || undefined,
          departmentId: isDoyen ? roomDepartmentId || null : (actor.departmentId ?? null),
        },
      });
      setRoomName('');
      setRoomBuilding('');
      setRoomCapacity('');
      setRoomType('TD');
      setRoomStatus('AVAILABLE');
      setRoomEquipment('');
      await load();
    } catch (createError) {
      setError(
        createError instanceof Error ? createError.message : t('resourcesPanel.createError'),
      );
    } finally {
      setBusy(false);
    }
  }

  async function saveThreshold(courseEntry: Course) {
    const raw = thresholdDrafts[courseEntry.id] ?? String(courseEntry.absenceThreshold);
    const value = Number(raw);
    if (!Number.isInteger(value) || value < 0 || value > 100) {
      setError(t('resourcesPanel.invalidThreshold'));
      return;
    }
    setError(null);
    setSavingId(courseEntry.id);
    try {
      await apiRequest(`/api/courses/${courseEntry.id}`, {
        method: 'PATCH',
        data: { absenceThreshold: value },
      });
      setThresholdDrafts((current) => {
        const next = { ...current };
        delete next[courseEntry.id];
        return next;
      });
      await load();
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : t('resourcesPanel.createError'));
    } finally {
      setSavingId(null);
    }
  }

  async function saveCourseFlags(
    courseEntry: Course,
    patch: { countAbsences?: boolean; countLectures?: boolean },
  ) {
    setSavingId(courseEntry.id);
    setError(null);
    try {
      await apiRequest(`/api/courses/${courseEntry.id}`, {
        method: 'PATCH',
        data: patch,
      });
      await load();
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : t('resourcesPanel.createError'));
    } finally {
      setSavingId(null);
    }
  }

  function assignmentDraft(roomEntry: Room) {
    return (
      assignmentDrafts[roomEntry.id] ?? {
        departmentId: roomEntry.departmentId ?? '',
        reason: '',
      }
    );
  }

  async function assignRoom(roomEntry: Room) {
    const draft = assignmentDraft(roomEntry);
    if (!draft.reason.trim()) {
      setError(t('resourcesPanel.reasonRequired'));
      return;
    }
    setError(null);
    setSavingId(roomEntry.id);
    try {
      await apiRequest(`/api/rooms/${roomEntry.id}/assignment`, {
        method: 'PATCH',
        data: {
          departmentId: draft.departmentId || null,
          reason: draft.reason.trim(),
        },
      });
      setAssignmentDrafts((current) => {
        const next = { ...current };
        delete next[roomEntry.id];
        return next;
      });
      await load();
    } catch (assignError) {
      setError(
        assignError instanceof Error ? assignError.message : t('resourcesPanel.assignError'),
      );
    } finally {
      setSavingId(null);
    }
  }

  if (loading) {
    return (
      <div className="flex justify-center py-10">
        <Loader2 className="animate-spin text-muted-foreground" aria-label={t('common.loading')} />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-lg font-semibold">{t('resourcesPanel.title')}</h2>
        <p className="text-sm text-muted-foreground">{t('resourcesPanel.subtitle')}</p>
      </div>

      {error ? (
        <div
          role="alert"
          className="rounded-md border border-destructive/50 bg-destructive/10 p-3 text-sm text-destructive"
        >
          {error}
        </div>
      ) : null}

      <div className="grid gap-4 lg:grid-cols-2">
        <form onSubmit={createCourse} className="space-y-3 rounded-lg border bg-card p-4">
          <h3 className="font-semibold">{t('resourcesPanel.newCourse')}</h3>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1">
              <Label htmlFor="course-code">{t('resourcesPanel.code')}</Label>
              <Input
                id="course-code"
                value={courseCode}
                onChange={(event) => setCourseCode(event.target.value)}
                placeholder="INF301"
                required
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="course-name">{t('resourcesPanel.name')}</Label>
              <Input
                id="course-name"
                value={courseName}
                onChange={(event) => setCourseName(event.target.value)}
                placeholder="Développement Web"
                required
              />
            </div>
          </div>
          <div className="grid gap-3 sm:grid-cols-3">
            <div className="space-y-1">
              <Label htmlFor="course-level">{t('resourcesPanel.level')}</Label>
              <Input
                id="course-level"
                value={courseLevel}
                onChange={(event) => setCourseLevel(event.target.value)}
                placeholder="Licence 3"
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="course-hours">{t('resourcesPanel.hours')}</Label>
              <Input
                id="course-hours"
                type="number"
                min={1}
                value={courseHours}
                onChange={(event) => setCourseHours(event.target.value)}
                placeholder="36"
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="course-threshold">{t('resourcesPanel.threshold')}</Label>
              <Input
                id="course-threshold"
                type="number"
                min={0}
                max={100}
                value={courseThreshold}
                onChange={(event) => setCourseThreshold(event.target.value)}
                required
              />
            </div>
          </div>
          <div className="flex flex-wrap gap-4 text-sm">
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={courseCountAbsences}
                onChange={(event) => setCourseCountAbsences(event.target.checked)}
              />
              {t('resourcesPanel.countAbsences')}
            </label>
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={courseCountLectures}
                onChange={(event) => setCourseCountLectures(event.target.checked)}
              />
              {t('resourcesPanel.countLectures')}
            </label>
          </div>
          {isDoyen ? (
            <div className="space-y-1">
              <Label htmlFor="course-department">{t('common.department')}</Label>
              <Select
                id="course-department"
                value={courseDepartmentId}
                onChange={(event) => setCourseDepartmentId(event.target.value)}
                required
              >
                <option value="">{t('sessionForm.chooseDepartment')}</option>
                {departments.map((entry) => (
                  <option key={entry.id} value={entry.id}>
                    {entry.name}
                  </option>
                ))}
              </Select>
            </div>
          ) : null}
          <Button type="submit" disabled={busy}>
            <Plus /> {t('resourcesPanel.addCourse')}
          </Button>
          <div className="space-y-1 border-t pt-3 text-sm">
            {courses.map((entry) => (
              <div key={entry.id} className="flex flex-wrap items-center gap-2">
                <p className="min-w-0 flex-1">
                  <span className="font-medium">{entry.code}</span> — {entry.name}
                  {entry.level ? ` · ${entry.level}` : ''}
                  {` · ${t('resourcesPanel.thresholdLine', { value: entry.absenceThreshold })}`}
                </p>
                <label className="flex items-center gap-1 text-xs">
                  <input
                    type="checkbox"
                    checked={entry.countAbsences}
                    onChange={() => saveCourseFlags(entry, { countAbsences: !entry.countAbsences })}
                    disabled={savingId === entry.id}
                  />
                  {t('resourcesPanel.countAbsencesShort')}
                </label>
                <label className="flex items-center gap-1 text-xs">
                  <input
                    type="checkbox"
                    checked={entry.countLectures}
                    onChange={() => saveCourseFlags(entry, { countLectures: !entry.countLectures })}
                    disabled={savingId === entry.id}
                  />
                  {t('resourcesPanel.countLecturesShort')}
                </label>
                <input
                  type="number"
                  min={0}
                  max={100}
                  aria-label={t('resourcesPanel.editThreshold')}
                  value={thresholdDrafts[entry.id] ?? String(entry.absenceThreshold)}
                  onChange={(event) =>
                    setThresholdDrafts((current) => ({
                      ...current,
                      [entry.id]: event.target.value,
                    }))
                  }
                  className="h-8 w-20 rounded-md border border-input bg-background px-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                />
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => saveThreshold(entry)}
                  disabled={savingId === entry.id}
                >
                  {savingId === entry.id ? <Loader2 className="animate-spin" /> : t('common.save')}
                </Button>
              </div>
            ))}
            {courses.length === 0 ? (
              <p className="text-muted-foreground">{t('resourcesPanel.noCourse')}</p>
            ) : null}
          </div>
        </form>

        <form onSubmit={createRoom} className="space-y-3 rounded-lg border bg-card p-4">
          <h3 className="font-semibold">{t('resourcesPanel.newRoom')}</h3>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1">
              <Label htmlFor="room-name">{t('resourcesPanel.roomName')}</Label>
              <Input
                id="room-name"
                value={roomName}
                onChange={(event) => setRoomName(event.target.value)}
                placeholder="B12"
                required
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="room-building">{t('resourcesPanel.building')}</Label>
              <Input
                id="room-building"
                value={roomBuilding}
                onChange={(event) => setRoomBuilding(event.target.value)}
                placeholder="Bâtiment B"
              />
            </div>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1">
              <Label htmlFor="room-capacity">{t('resourcesPanel.capacity')}</Label>
              <Input
                id="room-capacity"
                type="number"
                min={1}
                value={roomCapacity}
                onChange={(event) => setRoomCapacity(event.target.value)}
                placeholder="40"
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="room-type">{t('resourcesPanel.roomType')}</Label>
              <Select
                id="room-type"
                value={roomType}
                onChange={(event) => setRoomType(event.target.value as RoomType)}
              >
                <option value="AMPHI">{t('rooms.type.AMPHI')}</option>
                <option value="TD">{t('rooms.type.TD')}</option>
                <option value="TP">{t('rooms.type.TP')}</option>
                <option value="LABO">{t('rooms.type.LABO')}</option>
              </Select>
            </div>
            <div className="space-y-1">
              <Label htmlFor="room-status">{t('resourcesPanel.roomStatus')}</Label>
              <Select
                id="room-status"
                value={roomStatus}
                onChange={(event) => setRoomStatus(event.target.value as RoomStatus)}
              >
                <option value="AVAILABLE">{t('rooms.status.AVAILABLE')}</option>
                <option value="MAINTENANCE">{t('rooms.status.MAINTENANCE')}</option>
              </Select>
            </div>
            <div className="space-y-1 sm:col-span-2">
              <Label htmlFor="room-equipment">{t('resourcesPanel.equipment')}</Label>
              <Input
                id="room-equipment"
                value={roomEquipment}
                onChange={(event) => setRoomEquipment(event.target.value)}
                placeholder={t('resourcesPanel.equipmentPlaceholder')}
              />
            </div>
            {isDoyen ? (
              <div className="space-y-1">
                <Label htmlFor="room-department">{t('common.department')}</Label>
                <Select
                  id="room-department"
                  value={roomDepartmentId}
                  onChange={(event) => setRoomDepartmentId(event.target.value)}
                >
                  <option value="">{t('resourcesPanel.sharedRoom')}</option>
                  {departments.map((entry) => (
                    <option key={entry.id} value={entry.id}>
                      {entry.name}
                    </option>
                  ))}
                </Select>
              </div>
            ) : null}
          </div>
          <Button type="submit" disabled={busy}>
            <Plus /> {t('resourcesPanel.addRoom')}
          </Button>
          <div className="space-y-2 border-t pt-3 text-sm">
            {rooms.map((entry) => {
              const draft = assignmentDraft(entry);
              return (
                <div key={entry.id} className="rounded-md border p-2">
                  <p>
                    <span className="font-medium">{entry.name}</span>
                    {entry.building ? ` — ${entry.building}` : ''}
                    {entry.capacity
                      ? ` (${t('resourcesPanel.places', { count: entry.capacity })})`
                      : ''}
                    {` · ${t(`rooms.type.${entry.type}` as TranslationKey)}`}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {t('common.department')} :{' '}
                    {entry.departmentName ?? t('resourcesPanel.sharedRoom')}
                    {entry.status === 'MAINTENANCE' ? ` · ${t('rooms.status.MAINTENANCE')}` : ''}
                    {entry.attributedByName
                      ? ` · ${t('rooms.attributedBy')} ${entry.attributedByName}`
                      : ''}
                  </p>
                  {isDoyen ? (
                    <div className="mt-2 flex flex-wrap items-end gap-2">
                      <div className="min-w-40 flex-1 space-y-1">
                        <Label htmlFor={`assign-department-${entry.id}`}>
                          {t('common.department')}
                        </Label>
                        <Select
                          id={`assign-department-${entry.id}`}
                          value={draft.departmentId}
                          onChange={(event) =>
                            setAssignmentDrafts((current) => ({
                              ...current,
                              [entry.id]: {
                                ...draft,
                                departmentId: event.target.value,
                              },
                            }))
                          }
                        >
                          <option value="">{t('resourcesPanel.sharedRoom')}</option>
                          {departments.map((department) => (
                            <option key={department.id} value={department.id}>
                              {department.name}
                            </option>
                          ))}
                        </Select>
                      </div>
                      <div className="min-w-48 flex-[2] space-y-1">
                        <Label htmlFor={`assign-reason-${entry.id}`}>
                          {t('resourcesPanel.reason')}
                        </Label>
                        <Input
                          id={`assign-reason-${entry.id}`}
                          value={draft.reason}
                          onChange={(event) =>
                            setAssignmentDrafts((current) => ({
                              ...current,
                              [entry.id]: { ...draft, reason: event.target.value },
                            }))
                          }
                          placeholder={t('resourcesPanel.reasonPlaceholder')}
                        />
                      </div>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => void assignRoom(entry)}
                        disabled={savingId === entry.id}
                      >
                        {savingId === entry.id ? (
                          <Loader2 className="animate-spin" />
                        ) : (
                          t('resourcesPanel.assign')
                        )}
                      </Button>
                    </div>
                  ) : null}
                </div>
              );
            })}
            {rooms.length === 0 ? (
              <p className="text-muted-foreground">{t('resourcesPanel.noRoom')}</p>
            ) : null}
          </div>
        </form>
      </div>
    </div>
  );
}
