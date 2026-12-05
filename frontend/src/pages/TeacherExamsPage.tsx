import { CalendarClock, Loader2, MapPin, Users } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { useI18n } from '@/i18n/I18nProvider';
import { apiRequest } from '@/lib/api';
import { formatDate, formatTime } from '@/lib/format';
import type { Exam, GroupStudent } from '@/lib/types';

type TeacherExam = Exam & {
  invigilator: boolean;
  invigilationRooms: {
    examId: string;
    roomId: string;
    roomName: string;
    roomBuilding: string | null;
  }[];
  students: GroupStudent[];
};

function Notice({ children }: { children: React.ReactNode }) {
  return (
    <div className="rounded-md border border-destructive/40 bg-destructive/10 p-3 text-sm text-destructive">
      {children}
    </div>
  );
}

export default function TeacherExamsPage() {
  const { t } = useI18n();
  const [exams, setExams] = useState<TeacherExam[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      setLoading(true);
      setError(null);
      try {
        const result = await apiRequest<{ exams: TeacherExam[] }>('/api/exams/teacher/me');
        if (!cancelled) {
          setExams(result.exams);
        }
      } catch (loadError) {
        if (!cancelled) {
          setError(loadError instanceof Error ? loadError.message : t('teacherExams.loadError'));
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
  }, [t]);

  if (loading) {
    return (
      <div className="flex min-h-[30vh] items-center justify-center">
        <Loader2 className="animate-spin text-muted-foreground" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <header className="space-y-1">
        <h1 className="text-2xl font-bold">{t('teacherExams.title')}</h1>
        <p className="text-sm text-muted-foreground">{t('teacherExams.subtitle')}</p>
      </header>

      {error ? <Notice>{error}</Notice> : null}

      {exams.length === 0 ? (
        <p className="rounded-lg border bg-card p-4 text-sm text-muted-foreground">
          {t('teacherExams.none')}
        </p>
      ) : (
        <div className="grid gap-3 md:grid-cols-2">
          {exams.map((exam) => (
            <Card key={exam.id}>
              <CardHeader className="space-y-1">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <CardTitle className="text-base">
                    {exam.courseCode} — {exam.courseName}
                  </CardTitle>
                  {exam.invigilator ? (
                    <span className="rounded-full bg-amber-500/15 px-2 py-0.5 text-xs font-medium text-amber-700 dark:text-amber-300">
                      {t('teacherExams.invigilation')}
                    </span>
                  ) : null}
                </div>
                <p className="text-xs text-muted-foreground">{exam.groupName}</p>
              </CardHeader>
              <CardContent className="space-y-2 text-sm">
                <p className="flex items-center gap-2">
                  <CalendarClock className="size-4 text-muted-foreground" />
                  {formatDate(exam.startsAt)} · {formatTime(exam.startsAt)} —{' '}
                  {formatTime(exam.endsAt)}
                </p>
                {exam.rooms.length > 0 ? (
                  <p className="flex flex-wrap items-center gap-1">
                    <MapPin className="size-4 text-muted-foreground" />
                    {exam.rooms
                      .map(
                        (room) => `${room.roomName}${room.building ? ` (${room.building})` : ''}`,
                      )
                      .join(', ')}
                  </p>
                ) : null}
                {exam.invigilationRooms.length > 0 ? (
                  <p className="rounded-md bg-amber-500/10 p-2 text-xs text-amber-700 dark:text-amber-300">
                    {t('teacherExams.myRoom')} :{' '}
                    {exam.invigilationRooms.map((room) => room.roomName).join(', ')}
                  </p>
                ) : null}
                {exam.students.length > 0 ? (
                  <details className="text-xs">
                    <summary className="flex cursor-pointer items-center gap-1 text-muted-foreground">
                      <Users className="size-4" />{' '}
                      {t('teacherExams.students', { count: exam.students.length })}
                    </summary>
                    <ul className="mt-1 grid grid-cols-2 gap-1">
                      {exam.students.map((student) => (
                        <li key={student.id}>
                          {student.firstName} {student.lastName}
                        </li>
                      ))}
                    </ul>
                  </details>
                ) : null}
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
