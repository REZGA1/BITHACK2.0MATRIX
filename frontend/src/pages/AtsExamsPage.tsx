import { Download, Loader2 } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { ErrorAlert } from '@/components/ui/error-alert';
import { Select } from '@/components/ui/select';
import { useI18n } from '@/i18n/I18nProvider';
import { apiDownload, apiRequest } from '@/lib/api';
import { useAppContext } from '@/lib/app-context';
import { formatDate, formatTime } from '@/lib/format';
import type { ManagedExam, TimetableFilters } from '@/lib/types';

export default function AtsExamsPage() {
  const { me } = useAppContext();
  const { t } = useI18n();
  const [exams, setExams] = useState<ManagedExam[]>([]);
  const [filters, setFilters] = useState<TimetableFilters | null>(null);
  const [specialization, setSpecialization] = useState('');
  const [section, setSection] = useState('');
  const [loading, setLoading] = useState(true);
  const [pdfBusy, setPdfBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const allowed = me.role === 'STAFF';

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
        const [examsResult, filtersResult] = await Promise.all([
          apiRequest<{ exams: ManagedExam[] }>('/api/exams/department'),
          apiRequest<TimetableFilters>('/api/timetable/filters'),
        ]);
        if (!cancelled) {
          setExams(examsResult.exams);
          setFilters(filtersResult);
        }
      } catch (loadError) {
        if (!cancelled) {
          setError(loadError instanceof Error ? loadError.message : t('emd.loadError'));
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
  }, [allowed, t]);

  const specializations = useMemo(
    () =>
      [
        ...new Set(
          (filters?.groups ?? [])
            .map((entry) => entry.specialization)
            .filter((value): value is string => Boolean(value)),
        ),
      ].sort((a, b) => a.localeCompare(b, 'fr')),
    [filters],
  );

  const sections = useMemo(
    () =>
      [
        ...new Set(
          (filters?.groups ?? [])
            .filter((entry) => !specialization || entry.specialization === specialization)
            .map((entry) => entry.section)
            .filter((value): value is string => Boolean(value)),
        ),
      ].sort((a, b) => a.localeCompare(b, 'fr')),
    [filters, specialization],
  );

  const visibleExams = exams.filter(
    (exam) =>
      (!specialization || exam.groupSpecialization === specialization) &&
      (!section || exam.groupSection === section),
  );

  async function handlePdf() {
    if (!specialization) {
      setError(t('emd.specialtyRequired'));
      return;
    }
    setPdfBusy(true);
    setError(null);
    try {
      const params = new URLSearchParams({ specialization });
      if (section) {
        params.set('section', section);
      }
      const blob = await apiDownload(`/api/editions/emd.pdf?${params.toString()}`);
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = `planning-emd-${specialization.replace(/[^a-zA-Z0-9]+/g, '-')}.pdf`;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      URL.revokeObjectURL(url);
    } catch (pdfError) {
      setError(pdfError instanceof Error ? pdfError.message : t('common.error'));
    } finally {
      setPdfBusy(false);
    }
  }

  if (!allowed) {
    return <ErrorAlert message={t('emd.onlyStaff')} />;
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold">{t('emd.title')}</h2>
          <p className="text-sm text-muted-foreground">{t('emd.subtitle')}</p>
        </div>
        <Button type="button" variant="outline" size="sm" onClick={handlePdf} disabled={pdfBusy}>
          {pdfBusy ? <Loader2 className="animate-spin" /> : <Download />}
          {t('emd.exportPdf')}
        </Button>
      </div>

      <ErrorAlert message={error} />

      <div className="flex flex-wrap items-end gap-3 rounded-lg border bg-card p-3">
        <div className="min-w-48 space-y-1">
          <label className="text-xs font-medium text-muted-foreground" htmlFor="emd-specialization">
            {t('emd.filterSpecialization')}
          </label>
          <Select
            id="emd-specialization"
            value={specialization}
            onChange={(event) => {
              setSpecialization(event.target.value);
              setSection('');
            }}
          >
            <option value="">{t('timetable.allSpecializations')}</option>
            {specializations.map((entry) => (
              <option key={entry} value={entry}>
                {entry}
              </option>
            ))}
          </Select>
        </div>
        <div className="min-w-40 space-y-1">
          <label className="text-xs font-medium text-muted-foreground" htmlFor="emd-section">
            {t('emd.filterSection')}
          </label>
          <Select
            id="emd-section"
            value={section}
            onChange={(event) => setSection(event.target.value)}
          >
            <option value="">{t('emd.allSections')}</option>
            {sections.map((entry) => (
              <option key={entry} value={entry}>
                {entry}
              </option>
            ))}
          </Select>
        </div>
      </div>

      {loading ? (
        <div className="flex justify-center py-10">
          <Loader2
            className="animate-spin text-muted-foreground"
            aria-label={t('common.loading')}
          />
        </div>
      ) : visibleExams.length === 0 ? (
        <p className="rounded-lg border bg-card p-6 text-center text-sm text-muted-foreground">
          {t('emd.none')}
        </p>
      ) : (
        <Card>
          <CardHeader>
            <CardTitle>{t('emd.planning')}</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b text-left">
                    <th className="px-2 py-2">{t('common.date')}</th>
                    <th className="px-2 py-2">{t('common.course')}</th>
                    <th className="px-2 py-2">{t('common.group')}</th>
                    <th className="px-2 py-2">{t('common.room')}</th>
                    <th className="px-2 py-2">{t('emd.invigilators')}</th>
                  </tr>
                </thead>
                <tbody>
                  {visibleExams.map((exam) => (
                    <tr key={exam.id} className="border-b align-top last:border-0">
                      <td className="px-2 py-2 whitespace-nowrap">
                        {formatDate(exam.startsAt)}
                        <span className="block text-xs text-muted-foreground">
                          {formatTime(exam.startsAt)}–{formatTime(exam.endsAt)}
                        </span>
                      </td>
                      <td className="px-2 py-2">
                        <span className="font-medium">
                          {exam.courseCode} — {exam.courseName}
                        </span>
                        {exam.status === 'CANCELLED' ? (
                          <span className="ms-2 inline-flex rounded-full border border-destructive/40 bg-destructive/10 px-2 py-0.5 text-xs text-destructive">
                            {t('common.cancelled')}
                          </span>
                        ) : null}
                      </td>
                      <td className="px-2 py-2">
                        {exam.groupName}
                        {exam.groupSection ? ` (${exam.groupSection})` : ''}
                      </td>
                      <td className="px-2 py-2">
                        {exam.rooms.map((room) => room.roomName).join(', ') || '—'}
                      </td>
                      <td className="px-2 py-2">
                        {exam.invigilators.map((entry) => entry.teacherName).join(', ') ||
                          t('emd.unassigned')}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
