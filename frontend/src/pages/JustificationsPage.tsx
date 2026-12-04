import { Check, Download, Loader2, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { apiDownload, apiRequest } from '@/lib/api';
import { formatDateTime, formatFileSize } from '@/lib/format';
import {
  JUSTIFICATION_STATUS_LABELS,
  type Justification,
  type JustificationStatus,
} from '@/lib/types';

export default function JustificationsPage() {
  const [justifications, setJustifications] = useState<Justification[]>([]);
  const [status, setStatus] = useState<JustificationStatus | ''>('PENDING');
  const [reasons, setReasons] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function load() {
    setLoading(true);
    setError(null);
    try {
      const params = status ? `?status=${status}` : '';
      const result = await apiRequest<{ justifications: Justification[] }>(
        `/api/justifications${params}`,
      );
      setJustifications(result.justifications);
    } catch (loadError) {
      setError(
        loadError instanceof Error ? loadError.message : 'Impossible de charger les justificatifs.',
      );
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [status]);

  async function review(item: Justification, nextStatus: 'ACCEPTED' | 'REJECTED') {
    setBusyId(item.id);
    setError(null);
    try {
      await apiRequest<{ justification: Justification }>(`/api/justifications/${item.id}`, {
        method: 'PATCH',
        data: { status: nextStatus, reason: reasons[item.id] || undefined },
      });
      await load();
    } catch (reviewError) {
      setError(
        reviewError instanceof Error ? reviewError.message : 'Impossible de traiter ce dossier.',
      );
    } finally {
      setBusyId(null);
    }
  }

  async function download(item: Justification) {
    setError(null);
    try {
      const blob = await apiDownload(`/api/justifications/${item.id}/file`);
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = item.fileName;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      URL.revokeObjectURL(url);
    } catch (downloadError) {
      setError(
        downloadError instanceof Error ? downloadError.message : 'Téléchargement impossible.',
      );
    }
  }

  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-lg font-semibold">Justificatifs d’absence</h2>
        <p className="text-sm text-muted-foreground">
          Validation N1 : acceptez ou refusez les justificatifs déposés par les étudiants de votre
          département. Un motif est obligatoire en cas de refus.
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

      <div className="flex items-end gap-3 rounded-lg border bg-card p-3">
        <div className="min-w-48 space-y-1">
          <label className="text-xs font-medium text-muted-foreground" htmlFor="justif-status">
            Statut
          </label>
          <Select
            id="justif-status"
            value={status}
            onChange={(event) => setStatus(event.target.value as JustificationStatus | '')}
          >
            <option value="">Tous</option>
            <option value="PENDING">En attente</option>
            <option value="ACCEPTED">Acceptés</option>
            <option value="REJECTED">Refusés</option>
          </Select>
        </div>
      </div>

      {loading ? (
        <div className="flex justify-center py-16">
          <Loader2 className="animate-spin text-muted-foreground" aria-label="Chargement" />
        </div>
      ) : (
        <div className="space-y-3">
          {justifications.map((item) => (
            <article key={item.id} className="space-y-3 rounded-lg border bg-card p-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="font-semibold">{item.studentName}</p>
                  <p className="text-sm text-muted-foreground">
                    {item.courseCode} — {item.courseName} · séance du{' '}
                    {formatDateTime(item.sessionStartsAt)}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    Déposé le {formatDateTime(item.submittedAt)} · {item.fileName} (
                    {formatFileSize(item.size)})
                  </p>
                </div>
                <span className="rounded-full border px-2.5 py-0.5 text-xs font-medium">
                  {JUSTIFICATION_STATUS_LABELS[item.status]}
                </span>
              </div>

              <Button type="button" variant="outline" size="sm" onClick={() => download(item)}>
                <Download /> Ouvrir le justificatif
              </Button>

              {item.status === 'PENDING' ? (
                <div className="flex flex-wrap items-end gap-2 border-t pt-3">
                  <div className="min-w-56 flex-1 space-y-1">
                    <label
                      className="text-xs font-medium text-muted-foreground"
                      htmlFor={`reason-${item.id}`}
                    >
                      Motif (obligatoire en cas de refus)
                    </label>
                    <Input
                      id={`reason-${item.id}`}
                      value={reasons[item.id] ?? ''}
                      onChange={(event) =>
                        setReasons((current) => ({ ...current, [item.id]: event.target.value }))
                      }
                      placeholder="Précisez la décision…"
                    />
                  </div>
                  <Button
                    type="button"
                    size="sm"
                    onClick={() => review(item, 'ACCEPTED')}
                    disabled={busyId === item.id}
                  >
                    {busyId === item.id ? <Loader2 className="animate-spin" /> : <Check />}
                    Accepter
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => review(item, 'REJECTED')}
                    disabled={busyId === item.id}
                  >
                    <X /> Refuser
                  </Button>
                </div>
              ) : item.reason ? (
                <p className="rounded-md bg-muted/40 p-2 text-sm">
                  Motif : {item.reason}
                  {item.reviewedByName ? ` · par ${item.reviewedByName}` : ''}
                </p>
              ) : null}
            </article>
          ))}
          {justifications.length === 0 ? (
            <p className="rounded-lg border bg-card p-6 text-center text-sm text-muted-foreground">
              Aucun justificatif pour ce filtre.
            </p>
          ) : null}
        </div>
      )}
    </div>
  );
}
