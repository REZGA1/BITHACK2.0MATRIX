import { Loader2, Plus } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select } from '@/components/ui/select';
import { apiRequest } from '@/lib/api';
import type { AppUser, Course, Department, Room } from '@/lib/types';

type ResourcesPanelProps = {
  actor: AppUser;
  departments: Department[];
};

export default function ResourcesPanel({ actor, departments }: ResourcesPanelProps) {
  const isDoyen = actor.role === 'DOYEN';
  const [courses, setCourses] = useState<Course[]>([]);
  const [rooms, setRooms] = useState<Room[]>([]);
  const [courseCode, setCourseCode] = useState('');
  const [courseName, setCourseName] = useState('');
  const [courseLevel, setCourseLevel] = useState('');
  const [courseHours, setCourseHours] = useState('');
  const [courseThreshold, setCourseThreshold] = useState('20');
  const [courseDepartmentId, setCourseDepartmentId] = useState(
    isDoyen ? '' : (actor.departmentId ?? ''),
  );
  const [roomName, setRoomName] = useState('');
  const [roomBuilding, setRoomBuilding] = useState('');
  const [roomCapacity, setRoomCapacity] = useState('');
  const [roomDepartmentId, setRoomDepartmentId] = useState(
    isDoyen ? '' : (actor.departmentId ?? ''),
  );
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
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
      setError(
        loadError instanceof Error ? loadError.message : 'Impossible de charger les ressources.',
      );
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load();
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
          departmentId: isDoyen ? courseDepartmentId : (actor.departmentId ?? ''),
        },
      });
      setCourseCode('');
      setCourseName('');
      setCourseLevel('');
      setCourseHours('');
      setCourseThreshold('20');
      await load();
    } catch (createError) {
      setError(
        createError instanceof Error ? createError.message : 'Impossible de créer le cours.',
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
          departmentId: isDoyen ? roomDepartmentId || null : (actor.departmentId ?? null),
        },
      });
      setRoomName('');
      setRoomBuilding('');
      setRoomCapacity('');
      await load();
    } catch (createError) {
      setError(
        createError instanceof Error ? createError.message : 'Impossible de créer la salle.',
      );
    } finally {
      setBusy(false);
    }
  }

  if (loading) {
    return (
      <div className="flex justify-center py-10">
        <Loader2 className="animate-spin text-muted-foreground" aria-label="Chargement" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-lg font-semibold">Cours et salles</h2>
        <p className="text-sm text-muted-foreground">
          Les cours et les salles disponibles pour construire l’emploi du temps.
        </p>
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
          <h3 className="font-semibold">Nouveau cours</h3>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1">
              <Label htmlFor="course-code">Code</Label>
              <Input
                id="course-code"
                value={courseCode}
                onChange={(event) => setCourseCode(event.target.value)}
                placeholder="INF301"
                required
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="course-name">Intitulé</Label>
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
              <Label htmlFor="course-level">Niveau</Label>
              <Input
                id="course-level"
                value={courseLevel}
                onChange={(event) => setCourseLevel(event.target.value)}
                placeholder="Licence 3"
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="course-hours">Heures</Label>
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
              <Label htmlFor="course-threshold">Seuil d’absence (%)</Label>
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
          {isDoyen ? (
            <div className="space-y-1">
              <Label htmlFor="course-department">Département</Label>
              <Select
                id="course-department"
                value={courseDepartmentId}
                onChange={(event) => setCourseDepartmentId(event.target.value)}
                required
              >
                <option value="">Choisir un département</option>
                {departments.map((entry) => (
                  <option key={entry.id} value={entry.id}>
                    {entry.name}
                  </option>
                ))}
              </Select>
            </div>
          ) : null}
          <Button type="submit" disabled={busy}>
            <Plus /> Ajouter le cours
          </Button>
          <div className="space-y-1 border-t pt-3 text-sm">
            {courses.map((entry) => (
              <p key={entry.id}>
                <span className="font-medium">{entry.code}</span> — {entry.name}
                {entry.level ? ` · ${entry.level}` : ''}
                {` · seuil ${entry.absenceThreshold} %`}
              </p>
            ))}
            {courses.length === 0 ? (
              <p className="text-muted-foreground">Aucun cours enregistré.</p>
            ) : null}
          </div>
        </form>

        <form onSubmit={createRoom} className="space-y-3 rounded-lg border bg-card p-4">
          <h3 className="font-semibold">Nouvelle salle</h3>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1">
              <Label htmlFor="room-name">Nom</Label>
              <Input
                id="room-name"
                value={roomName}
                onChange={(event) => setRoomName(event.target.value)}
                placeholder="B12"
                required
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="room-building">Bâtiment</Label>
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
              <Label htmlFor="room-capacity">Capacité</Label>
              <Input
                id="room-capacity"
                type="number"
                min={1}
                value={roomCapacity}
                onChange={(event) => setRoomCapacity(event.target.value)}
                placeholder="40"
              />
            </div>
            {isDoyen ? (
              <div className="space-y-1">
                <Label htmlFor="room-department">Département</Label>
                <Select
                  id="room-department"
                  value={roomDepartmentId}
                  onChange={(event) => setRoomDepartmentId(event.target.value)}
                >
                  <option value="">Salle partagée</option>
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
            <Plus /> Ajouter la salle
          </Button>
          <div className="space-y-1 border-t pt-3 text-sm">
            {rooms.map((entry) => (
              <p key={entry.id}>
                <span className="font-medium">{entry.name}</span>
                {entry.building ? ` — ${entry.building}` : ''}
                {entry.capacity ? ` (${entry.capacity} places)` : ''}
              </p>
            ))}
            {rooms.length === 0 ? (
              <p className="text-muted-foreground">Aucune salle enregistrée.</p>
            ) : null}
          </div>
        </form>
      </div>
    </div>
  );
}
