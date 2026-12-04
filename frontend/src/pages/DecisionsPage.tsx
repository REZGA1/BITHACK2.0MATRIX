import { Download, FileCheck2, Loader2, ShieldCheck } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useI18n } from '@/i18n/I18nProvider';
import type { TranslationKey } from '@/i18n/translations';
import { apiDownload, apiRequest } from '@/lib/api';
import { useAppContext } from '@/lib/app-context';
import { formatDateTime } from '@/lib/format';
import type { ExclusionDecision } from '@/lib/types';

type VerifyResult = {
  valid: boolean;
  decisionNumber?: string;
  status?: 'PROPOSED' | 'CONFIRMED' | 'REJECTED';
  issuedAt?: string | null;
};

export default function DecisionsPage() {
  const { me } = useAppContext();
  const { t } = useI18n();
  const [decisions, setDecisions] = useState<ExclusionDecision[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [code, setCode] = useState('');
  const [verifying, setVerifying] = useState(false);
  const [verifyResult, setVerifyResult] = useState<VerifyResult | null>(null);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      setLoading(true);
      setError(null);
      try {
        const result = await apiRequest<{ decisions: ExclusionDecision[] }>('/api/decisions/me');
        if (!cancelled) {
          setDecisions(result.decisions);
        }
      } catch (loadError) {
        if (!cancelled) {
          setError(loadError instanceof Error ? loadError.message : t('decisions.loadError'));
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

  async function download(decision: ExclusionDecision) {
    setError(null);
    try {
      const blob = await apiDownload(`/api/decisions/${decision.id}/document`);
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = decision.fileName;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      URL.revokeObjectURL(url);
    } catch (downloadError) {
      setError(
        downloadError instanceof Error ? downloadError.message : t('decisions.downloadError'),
      );
    }
  }

  async function verify(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!code.trim()) {
      return;
    }
    setVerifying(true);
    setVerifyResult(null);
    setError(null);
    try {
      const result = await apiRequest<VerifyResult>(
        `/api/decisions/verify/${encodeURIComponent(code.trim())}`,
      );
      setVerifyResult(result);
    } catch (verifyError) {
      setError(verifyError instanceof Error ? verifyError.message : t('common.error'));
    } finally {
      setVerifying(false);
    }
  }

  if (me.role !== 'STUDENT') {
    return <p className="rounded-lg border bg-card p-4 text-sm">{t('attendance.restricted')}</p>;
  }

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-lg font-semibold">{t('decisions.title')}</h2>
        <p className="text-sm text-muted-foreground">{t('decisions.subtitle')}</p>
      </div>

      {error ? (
        <div
          role="alert"
          className="rounded-md border border-destructive/50 bg-destructive/10 p-3 text-sm text-destructive"
        >
          {error}
        </div>
      ) : null}

      {loading ? (
        <div className="flex justify-center py-16">
          <Loader2
            className="animate-spin text-muted-foreground"
            aria-label={t('common.loading')}
          />
        </div>
      ) : decisions.length === 0 ? (
        <p className="rounded-lg border bg-card p-6 text-center text-sm text-muted-foreground">
          {t('decisions.noDecision')}
        </p>
      ) : (
        <div className="space-y-3">
          {decisions.map((decision) => (
            <article key={decision.id} className="space-y-3 rounded-lg border bg-card p-4">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <h3 className="flex items-center gap-2 font-semibold">
                    <FileCheck2 size={17} />{' '}
                    {t('decisions.number', { number: decision.decisionNumber })}
                  </h3>
                  <p className="text-sm text-muted-foreground">
                    {t(`decisions.status.${decision.status}` as TranslationKey)}
                    {decision.issuedAt
                      ? ` · ${t('decisions.issuedAt', {
                          date: formatDateTime(decision.issuedAt),
                        })}`
                      : ''}
                  </p>
                </div>
                <span className="rounded-full border px-2.5 py-0.5 text-xs font-medium">
                  {t(`decisions.status.${decision.status}` as TranslationKey)}
                </span>
              </div>

              {decision.reason ? (
                <p className="rounded-md bg-muted/40 p-2 text-sm">{decision.reason}</p>
              ) : null}

              <p className="text-xs text-muted-foreground">
                {t('decisions.codeLabel', { code: decision.verificationCode })}
              </p>

              {decision.canDownload ? (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => download(decision)}
                >
                  <Download /> {t('decisions.download')}
                </Button>
              ) : (
                <p className="text-sm text-muted-foreground">{t('decisions.notFinal')}</p>
              )}
            </article>
          ))}
        </div>
      )}

      <section className="space-y-3 rounded-lg border bg-card p-4">
        <h3 className="flex items-center gap-2 font-semibold">
          <ShieldCheck size={17} /> {t('decisions.verifyTitle')}
        </h3>
        <p className="text-sm text-muted-foreground">{t('decisions.verifyHint')}</p>
        <form onSubmit={verify} className="flex flex-wrap items-end gap-2">
          <div className="min-w-56 flex-1 space-y-1">
            <Label htmlFor="decision-code">{t('decisions.verifyCode')}</Label>
            <Input
              id="decision-code"
              value={code}
              onChange={(event) => setCode(event.target.value)}
              placeholder="R2V-EXC-…"
            />
          </div>
          <Button type="submit" disabled={verifying || !code.trim()}>
            {verifying ? <Loader2 className="animate-spin" /> : null}
            {t('decisions.verifyAction')}
          </Button>
        </form>
        {verifyResult ? (
          <div
            className={`rounded-md border p-3 text-sm ${
              verifyResult.valid
                ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                : 'border-destructive/40 bg-destructive/10 text-destructive'
            }`}
          >
            {verifyResult.valid
              ? `${t('decisions.valid')} ${verifyResult.decisionNumber ?? ''} · ${t(
                  `decisions.status.${verifyResult.status ?? 'PROPOSED'}` as TranslationKey,
                )}`
              : t('decisions.invalid')}
          </div>
        ) : null}
      </section>
    </div>
  );
}
