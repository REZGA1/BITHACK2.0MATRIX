import { CalendarClock, Loader2, Plus, Trash2, Wand2 } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { ErrorAlert } from '@/components/ui/error-alert';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select } from '@/components/ui/select';
import { useI18n } from '@/i18n/I18nProvider';
import type { TranslationKey } from '@/i18n/translations';
import { apiRequest } from '@/lib/api';
import { useAppContext } from '@/lib/app-context';
import { dateInputValue, formatDateTime, toIsoFromLocal } from '@/lib/format';
import type {
  AppUser,
  Course,
  Department,
  ExamRoomProposal,
  ExamTeacherProposal,
  ManagedExam,
  Room,
  Semester,
} from '@/lib/types';

type FormState = {
  courseId: string;
  groupId: string;
  date: string;
  start: string;
  end: string;
  semester: Semester;
  notes: string;
};

function emptyForm(): FormState {
  const tomorrow = new Date();
  tomorrow.setDate(tomorrow.getDate() + 1);
  return {
    courseId: '',
    groupId: '',
    date: dateInputValue(tomorrow),
    start: '09:00',
    end: '11:00',
    semester: 'S1',
    notes: '',
  };
}

export default function ExamAdminPage() {
  const { me } = useAppContext();
  const { t } = useI18n();
  const isDoyen = me.role === 'DOYEN';
  const [departmentId, setDepartmentId] = useState(isDoyen ? '' : (me.departmentId ?? ''));
  const [courses, setCourses] = useState<Course[]>([]);
  const [rooms, setRooms] = useState<Room[]>([]);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [users, setUsers] = useState<AppUser[]>([]);
  const [exams, setExams] = useState<ManagedExam[]>([]);
  const [form, setForm] = useState<FormState>(emptyForm);
  const [roomIds, setRoomIds] = useState<string[]>([]);
  const [invigilatorIds, setInvigilatorIds] = useState<string[]>([]);
  const [proposal, setProposal] = useState<{
    rooms: ExamRoomProposal[];
    teachers: ExamTeacherProposal[];
  } | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const selectedDepartment = departments.find((entry) => entry.id === departmentId);

  async function loadExams() {
    const result = await apiRequest<{ exams: ManagedExam[] }>('/api/exams/manage');
    setExams(result.exams);
  }

  useEffect(() => {
    let cancelled = false;
    async function load() {
      setLoading(true);
      setError(null);
      try {
        const [coursesResult, roomsResult, departmentsResult, usersResult, examsResult] =
          await Promise.all([
            apiRequest<{ courses: Course[] }>('/api/courses'),
            apiRequest<{ rooms: Room[] }>('/api/rooms'),
            apiRequest<{ departments: Department[] }>('/api/departments'),
            apiRequest<{ users: AppUser[] }>('/api/users'),
            apiRequest<{ exams: ManagedExam[] }>('/api/exams/manage'),
          ]);
        if (cancelled) {
          return;
        }
        setCourses(coursesResult.courses);
        setRooms(roomsResult.rooms);
        setDepartments(departmentsResult.departments);
        setUsers(usersResult.users);
        setExams(examsResult.exams);
      } catch (loadError) {
        if (!cancelled) {
          setError(loadError instanceof Error ? loadError.message : t('examAdmin.loadError'));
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
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const availableCourses = useMemo(
    () => courses.filter((entry) => !departmentId || entry.departmentId === departmentId),
    [courses, departmentId],
  );
  const availableRooms = useMemo(
    () =>
      rooms.filter(
        (entry) => !departmentId || !entry.departmentId || entry.departmentId === departmentId,
      ),
    [rooms, departmentId],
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

  function resetForm() {
    setForm(emptyForm());
    setRoomIds([]);
    setInvigilatorIds([]);
    setProposal(null);
  }

  function toggle(list: string[], id: string): string[] {
    return list.includes(id) ? list.filter((entry) => entry !== id) : [...list, id];
  }

  async function propose() {
    setError(null);
    setSuccess(null);
    if (!form.courseId || !form.groupId) {
      setError(t('examAdmin.required'));
      return;
    }
    try {
      const params = new URLSearchParams({
        courseId: form.courseId,
        groupId: form.groupId,
        startsAt: toIsoFromLocal(form.date, form.start),
        endsAt: toIsoFromLocal(form.date, form.end),
      });
      const result = await apiRequest<{
        rooms: ExamRoomProposal[];
        teachers: ExamTeacherProposal[];
      }>(`/api/exams/proposals?${params.toString()}`);
      setProposal(result);
      if (result.rooms[0]) {
        setRoomIds([result.rooms[0].id]);
      }
      setInvigilatorIds(
        result.teachers
          .filter((entry) => entry.isCourseTeacher)
          .slice(0, 2)
          .map((entry) => entry.id),
      );
      setSuccess(
        t('examAdmin.proposed', {
          rooms: result.rooms.length,
          teachers: result.teachers.length,
        }),
      );
    } catch (proposalError) {
      setError(proposalError instanceof Error ? proposalError.message : t('examAdmin.loadError'));
    }
  }

  async function create() {
    setError(null);
    setSuccess(null);
    if (
      !departmentId ||
      !form.courseId ||
      !form.groupId ||
      !form.date ||
      !form.start ||
      !form.end ||
      roomIds.length === 0
    ) {
      setError(t('examAdmin.required'));
      return;
    }
    setBusy(true);
    try {
      await apiRequest('/api/exams', {
        method: 'POST',
        data: {
          courseId: form.courseId,
          groupId: form.groupId,
          startsAt: toIsoFromLocal(form.date, form.start),
          endsAt: toIsoFromLocal(form.date, form.end),
          semester: form.semester,
          notes: form.notes.trim() || null,
          roomIds,
          invigilatorIds,
        },
      });
      await loadExams();
      resetForm();
      setSuccess(t('examAdmin.created'));
    } catch (createError) {
      setError(createError instanceof Error ? createError.message : t('examAdmin.submitError'));
    } finally {
      setBusy(false);
    }
  }

  async function publish(exam: ManagedExam) {
    setError(null);
    setSuccess(null);
    try {
      await apiRequest(`/api/exams/${exam.id}/publish`, { method: 'POST' });
      await loadExams();
      setSuccess(t('examAdmin.publishedMsg'));
    } catch (publishError) {
      setError(publishError instanceof Error ? publishError.message : t('examAdmin.submitError'));
    }
  }

  async function remove(exam: ManagedExam) {
    if (!window.confirm(t('examAdmin.confirmDelete'))) {
      return;
    }
    setError(null);
    setSuccess(null);
    try {
      await apiRequest(`/api/exams/${exam.id}`, { method: 'DELETE' });
      await loadExams();
      setSuccess(t('examAdmin.deleted'));
    } catch (deleteError) {
      setError(deleteError instanceof Error ? deleteError.message : t('examAdmin.submitError'));
    }
  }

  if (loading) {
    return (
      <div className="flex min-h-[40vh] items-center justify-center">
        <Loader2 className="animate-spin text-muted-foreground" />
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-xl font-semibold">{t('examAdmin.title')}</h1>
        <p className="text-sm text-muted-foreground">{t('examAdmin.subtitle')}</p>
      </div>

      <ErrorAlert message={error} />
      {success ? (
        <p className="rounded-md border border-emerald-500/30 bg-emerald-500/10 p-3 text-sm text-emerald-700 dark:text-emerald-300">
          {success}
        </p>
      ) : null}

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <CalendarClock size={18} /> {t('examAdmin.new')}
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          {isDoyen ? (
            <div className="space-y-1">
              <Label htmlFor="exam-department">{t('examAdmin.department')}</Label>
              <Select
                id="exam-department"
                value={departmentId}
                onChange={(event) => {
                  setDepartmentId(event.target.value);
                  setForm((current) => ({ ...current, courseId: '', groupId: '' }));
                  setRoomIds([]);
                  setInvigilatorIds([]);
                  setProposal(null);
                }}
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

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1">
              <Label htmlFor="exam-course">{t('examAdmin.module')}</Label>
              <Select
                id="exam-course"
                value={form.courseId}
                onChange={(event) =>
                  setForm((current) => ({ ...current, courseId: event.target.value }))
                }
                disabled={!departmentId}
                required
              >
                <option value="">{t('sessionForm.chooseCourse')}</option>
                {availableCourses.map((entry) => (
                  <option key={entry.id} value={entry.id}>
                    {entry.code} — {entry.name}
                  </option>
                ))}
              </Select>
            </div>
            <div className="space-y-1">
              <Label htmlFor="exam-group">{t('examAdmin.group')}</Label>
              <Select
                id="exam-group"
                value={form.groupId}
                onChange={(event) =>
                  setForm((current) => ({ ...current, groupId: event.target.value }))
                }
                disabled={!departmentId}
                required
              >
                <option value="">{t('sessionForm.chooseGroup')}</option>
                {selectedDepartment?.groups.map((entry) => (
                  <option key={entry.id} value={entry.id}>
                    {entry.name}
                  </option>
                ))}
              </Select>
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-4">
            <div className="space-y-1">
              <Label htmlFor="exam-date">{t('examAdmin.date')}</Label>
              <Input
                id="exam-date"
                type="date"
                value={form.date}
                onChange={(event) =>
                  setForm((current) => ({ ...current, date: event.target.value }))
                }
                required
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="exam-start">{t('examAdmin.start')}</Label>
              <Input
                id="exam-start"
                type="time"
                value={form.start}
                onChange={(event) =>
                  setForm((current) => ({ ...current, start: event.target.value }))
                }
                required
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="exam-end">{t('examAdmin.end')}</Label>
              <Input
                id="exam-end"
                type="time"
                value={form.end}
                onChange={(event) =>
                  setForm((current) => ({ ...current, end: event.target.value }))
                }
                required
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="exam-semester">{t('examAdmin.semester')}</Label>
              <Select
                id="exam-semester"
                value={form.semester}
                onChange={(event) =>
                  setForm((current) => ({
                    ...current,
                    semester: event.target.value as Semester,
                  }))
                }
              >
                {(['S1', 'S2'] as const).map((entry) => (
                  <option key={entry} value={entry}>
                    {t(`semester.${entry}` as TranslationKey)}
                  </option>
                ))}
              </Select>
            </div>
          </div>

          <div className="space-y-1">
            <Label htmlFor="exam-notes">{t('examAdmin.notes')}</Label>
            <Input
              id="exam-notes"
              value={form.notes}
              onChange={(event) =>
                setForm((current) => ({ ...current, notes: event.target.value }))
              }
              placeholder={t('examAdmin.notesHint')}
            />
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            <div className="space-y-1">
              <Label>{t('examAdmin.rooms')}</Label>
              <div className="max-h-44 space-y-1 overflow-y-auto rounded-md border p-2">
                {availableRooms.map((entry) => (
                  <label key={entry.id} className="flex items-center gap-2 text-sm">
                    <input
                      type="checkbox"
                      className="h-4 w-4"
                      checked={roomIds.includes(entry.id)}
                      onChange={() => setRoomIds((current) => toggle(current, entry.id))}
                    />
                    <span>
                      {entry.name}
                      {entry.building ? ` — ${entry.building}` : ''}
                      {entry.capacity ? ` (${entry.capacity})` : ''}
                    </span>
                  </label>
                ))}
              </div>
              <p className="text-xs text-muted-foreground">{t('examAdmin.roomsHint')}</p>
            </div>

            <div className="space-y-1">
              <Label>{t('examAdmin.invigilators')}</Label>
              <div className="max-h-44 space-y-1 overflow-y-auto rounded-md border p-2">
                {availableTeachers.map((entry) => (
                  <label key={entry.id} className="flex items-center gap-2 text-sm">
                    <input
                      type="checkbox"
                      className="h-4 w-4"
                      checked={invigilatorIds.includes(entry.id)}
                      onChange={() => setInvigilatorIds((current) => toggle(current, entry.id))}
                    />
                    <span>
                      {entry.firstName} {entry.lastName}
                    </span>
                  </label>
                ))}
              </div>
              <p className="text-xs text-muted-foreground">{t('examAdmin.invigilatorsHint')}</p>
            </div>
          </div>

          {proposal ? (
            <div className="rounded-md border bg-muted/30 p-3 text-sm">
              <p className="font-medium">{t('examAdmin.proposals')}</p>
              <p className="text-muted-foreground">
                {t('examAdmin.proposalSummary', {
                  rooms: proposal.rooms.length,
                  teachers: proposal.teachers.length,
                })}
              </p>
            </div>
          ) : null}

          <div className="flex flex-wrap gap-2">
            <Button type="button" variant="outline" onClick={() => void propose()} disabled={busy}>
              <Wand2 /> {t('examAdmin.propose')}
            </Button>
            <Button type="button" onClick={() => void create()} disabled={busy}>
              {busy ? <Loader2 className="animate-spin" /> : <Plus />}
              {t('examAdmin.create')}
            </Button>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">{t('examAdmin.list')}</CardTitle>
        </CardHeader>
        <CardContent>
          {exams.length === 0 ? (
            <p className="text-sm text-muted-foreground">{t('examAdmin.empty')}</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y text-sm">
                <thead className="bg-muted/40 text-start text-xs uppercase tracking-wide text-muted-foreground">
                  <tr>
                    <th className="px-3 py-2">{t('common.date')}</th>
                    <th className="px-3 py-2">{t('common.module')}</th>
                    <th className="px-3 py-2">{t('common.group')}</th>
                    <th className="px-3 py-2">{t('examAdmin.rooms')}</th>
                    <th className="px-3 py-2">{t('examAdmin.invigilators')}</th>
                    <th className="px-3 py-2">{t('common.status')}</th>
                    <th className="px-3 py-2">{t('common.actions')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {exams.map((exam) => (
                    <tr key={exam.id}>
                      <td className="px-3 py-2">{formatDateTime(exam.startsAt)}</td>
                      <td className="px-3 py-2">
                        {exam.courseCode} — {exam.courseName}
                      </td>
                      <td className="px-3 py-2">{exam.groupName}</td>
                      <td className="px-3 py-2">
                        {exam.rooms.map((entry) => entry.roomName).join(', ') || '—'}
                      </td>
                      <td className="px-3 py-2">
                        {exam.invigilators.map((entry) => entry.teacherName).join(', ') || '—'}
                      </td>
                      <td className="px-3 py-2">
                        {exam.isPublished ? t('examAdmin.published') : t('examAdmin.draft')}
                      </td>
                      <td className="px-3 py-2">
                        <div className="flex flex-wrap gap-2">
                          {!exam.isPublished ? (
                            <Button type="button" size="sm" onClick={() => void publish(exam)}>
                              {t('examAdmin.publish')}
                            </Button>
                          ) : null}
                          {!exam.isPublished ? (
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              onClick={() => void remove(exam)}
                            >
                              <Trash2 />
                              {t('common.delete')}
                            </Button>
                          ) : null}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
