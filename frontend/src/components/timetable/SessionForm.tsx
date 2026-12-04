import { Loader2 } from 'lucide-react';
import { useMemo, useState, type FormEvent } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select } from '@/components/ui/select';
import { apiRequest } from '@/lib/api';
import { dateInputValue, toIsoFromLocal } from '@/lib/format';
import type { AppUser, Course, Department, Room, TimetableSession } from '@/lib/types';

type SessionFormProps = {
  actor: AppUser;
  departments: Department[];
  courses: Course[];
  rooms: Room[];
  users: AppUser[];
  defaultDate: Date;
  onCreated: (session: TimetableSession) => void;
  onCancel: () => void;
};

export default function SessionForm({
  actor,
  departments,
  courses,
  rooms,
  users,
  defaultDate,
  onCreated,
  onCancel,
}: SessionFormProps) {
  const isDoyen = actor.role === 'DOYEN';
  const initialDepartment = isDoyen ? '' : (actor.departmentId ?? '');
  const [departmentId, setDepartmentId] = useState(initialDepartment);
  const [courseId, setCourseId] = useState('');
  const [groupId, setGroupId] = useState('');
  const [teacherId, setTeacherId] = useState('');
  const [roomId, setRoomId] = useState('');
  const [date, setDate] = useState(dateInputValue(defaultDate));
  const [startTime, setStartTime] = useState('08:00');
  const [endTime, setEndTime] = useState('10:00');
  const [sessionType, setSessionType] = useState<'LECTURE' | 'TUTORIAL' | 'PRACTICAL'>('LECTURE');
  const [semester, setSemester] = useState<'S1' | 'S2'>('S1');
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const selectedDepartment = departments.find((entry) => entry.id === departmentId);
  const availableCourses = useMemo(
    () => courses.filter((entry) => entry.departmentId === departmentId),
    [courses, departmentId],
  );
  const availableTeachers = useMemo(
    () =>
      users.filter(
        (entry) =>
          entry.role === 'TEACHER' &&
          entry.status === 'ACTIVE' &&
          (!departmentId || entry.departmentId === departmentId),
      ),
    [users, departmentId],
  );
  const availableRooms = useMemo(
    () =>
      rooms.filter(
        (entry) => !departmentId || !entry.departmentId || entry.departmentId === departmentId,
      ),
    [rooms, departmentId],
  );

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);

    if (!departmentId || !courseId || !groupId || !teacherId || !roomId) {
      setError('Renseignez le département, le cours, le groupe, l’enseignant et la salle.');
      return;
    }
    if (endTime <= startTime) {
      setError('L’heure de fin doit être après l’heure de début.');
      return;
    }

    setIsSubmitting(true);
    try {
      const result = await apiRequest<{ session: TimetableSession }>('/api/sessions', {
        method: 'POST',
        data: {
          courseId,
          groupId,
          teacherId,
          roomId,
          startsAt: toIsoFromLocal(date, startTime),
          endsAt: toIsoFromLocal(date, endTime),
          sessionType,
          semester,
        },
      });
      onCreated(result.session);
    } catch (submitError) {
      setError(
        submitError instanceof Error ? submitError.message : 'Impossible de créer la séance.',
      );
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4 rounded-lg border bg-card p-4">
      <div className="flex items-center justify-between gap-3">
        <h3 className="font-semibold">Nouvelle séance</h3>
        <Button type="button" variant="ghost" size="sm" onClick={onCancel}>
          Annuler
        </Button>
      </div>

      {error ? (
        <div
          role="alert"
          className="rounded-md border border-destructive/50 bg-destructive/10 p-3 text-sm text-destructive"
        >
          {error}
        </div>
      ) : null}

      {isDoyen ? (
        <div className="space-y-1">
          <Label htmlFor="session-department">Département</Label>
          <Select
            id="session-department"
            value={departmentId}
            onChange={(event) => {
              setDepartmentId(event.target.value);
              setCourseId('');
              setGroupId('');
              setTeacherId('');
              setRoomId('');
            }}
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

      <div className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-1">
          <Label htmlFor="session-course">Cours</Label>
          <Select
            id="session-course"
            value={courseId}
            onChange={(event) => setCourseId(event.target.value)}
            disabled={!departmentId}
            required
          >
            <option value="">Choisir un cours</option>
            {availableCourses.map((entry) => (
              <option key={entry.id} value={entry.id}>
                {entry.code} — {entry.name}
              </option>
            ))}
          </Select>
        </div>

        <div className="space-y-1">
          <Label htmlFor="session-group">Groupe</Label>
          <Select
            id="session-group"
            value={groupId}
            onChange={(event) => setGroupId(event.target.value)}
            disabled={!departmentId}
            required
          >
            <option value="">Choisir un groupe</option>
            {selectedDepartment?.groups.map((entry) => (
              <option key={entry.id} value={entry.id}>
                {entry.name}
              </option>
            ))}
          </Select>
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-1">
          <Label htmlFor="session-teacher">Enseignant</Label>
          <Select
            id="session-teacher"
            value={teacherId}
            onChange={(event) => setTeacherId(event.target.value)}
            disabled={!departmentId}
            required
          >
            <option value="">Choisir un enseignant</option>
            {availableTeachers.map((entry) => (
              <option key={entry.id} value={entry.id}>
                {entry.firstName} {entry.lastName}
              </option>
            ))}
          </Select>
        </div>

        <div className="space-y-1">
          <Label htmlFor="session-room">Salle</Label>
          <Select
            id="session-room"
            value={roomId}
            onChange={(event) => setRoomId(event.target.value)}
            disabled={!departmentId}
            required
          >
            <option value="">Choisir une salle</option>
            {availableRooms.map((entry) => (
              <option key={entry.id} value={entry.id}>
                {entry.name}
                {entry.building ? ` — ${entry.building}` : ''}
              </option>
            ))}
          </Select>
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-1">
          <Label htmlFor="session-type">Type de séance</Label>
          <Select
            id="session-type"
            value={sessionType}
            onChange={(event) =>
              setSessionType(event.target.value as 'LECTURE' | 'TUTORIAL' | 'PRACTICAL')
            }
          >
            <option value="LECTURE">Cours magistral</option>
            <option value="TUTORIAL">Travaux dirigés</option>
            <option value="PRACTICAL">Travaux pratiques</option>
          </Select>
        </div>
        <div className="space-y-1">
          <Label htmlFor="session-semester">Semestre</Label>
          <Select
            id="session-semester"
            value={semester}
            onChange={(event) => setSemester(event.target.value as 'S1' | 'S2')}
          >
            <option value="S1">Semestre 1</option>
            <option value="S2">Semestre 2</option>
          </Select>
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        <div className="space-y-1">
          <Label htmlFor="session-date">Date</Label>
          <Input
            id="session-date"
            type="date"
            value={date}
            onChange={(event) => setDate(event.target.value)}
            required
          />
        </div>
        <div className="space-y-1">
          <Label htmlFor="session-start">Début</Label>
          <Input
            id="session-start"
            type="time"
            value={startTime}
            onChange={(event) => setStartTime(event.target.value)}
            required
          />
        </div>
        <div className="space-y-1">
          <Label htmlFor="session-end">Fin</Label>
          <Input
            id="session-end"
            type="time"
            value={endTime}
            onChange={(event) => setEndTime(event.target.value)}
            required
          />
        </div>
      </div>

      <Button type="submit" disabled={isSubmitting}>
        {isSubmitting ? <Loader2 className="animate-spin" /> : null}
        Créer la séance (brouillon)
      </Button>
      <p className="text-xs text-muted-foreground">
        La séance reste invisible aux étudiants jusqu’à sa publication.
      </p>
    </form>
  );
}
