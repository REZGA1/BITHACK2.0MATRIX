import type { IScannerControls } from '@zxing/browser';
import { Camera, CameraOff, CheckCircle2, Loader2, ScanLine } from 'lucide-react';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Button } from '@/components/ui/button';
import { ErrorAlert } from '@/components/ui/error-alert';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useI18n } from '@/i18n/I18nProvider';
import type { TranslationKey } from '@/i18n/translations';
import { ApiError, apiRequest } from '@/lib/api';
import { formatTime } from '@/lib/format';

type ScanResult = {
  sessionId: string;
  status: 'PRESENT';
  mode: 'QR';
  recordedAt: string;
};

export default function StudentScanPage() {
  const { t } = useI18n();
  const videoRef = useRef<HTMLVideoElement>(null);
  const controlsRef = useRef<IScannerControls | null>(null);
  const processingRef = useRef(false);
  const [scanning, setScanning] = useState(false);
  const [loading, setLoading] = useState(false);
  const [manualToken, setManualToken] = useState('');
  const [result, setResult] = useState<ScanResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    return () => {
      controlsRef.current?.stop();
    };
  }, []);

  async function submitToken(token: string) {
    if (processingRef.current) {
      return;
    }
    processingRef.current = true;
    setLoading(true);
    setError(null);
    setResult(null);
    try {
      const data = await apiRequest<ScanResult>('/api/attendance/qr/scan', {
        method: 'POST',
        data: { token: token.trim() },
      });
      setResult(data);
      stopScanner();
      setManualToken('');
    } catch (scanError) {
      const code = scanError instanceof ApiError ? scanError.code : undefined;
      const key = code ? (`scan.code.${code}` as TranslationKey) : 'scan.error';
      const translated = t(key);
      setError(
        translated === key
          ? scanError instanceof Error
            ? scanError.message
            : t('scan.error')
          : translated,
      );
    } finally {
      setLoading(false);
      processingRef.current = false;
    }
  }

  function stopScanner() {
    controlsRef.current?.stop();
    controlsRef.current = null;
    setScanning(false);
  }

  async function startScanner() {
    setError(null);
    setResult(null);
    if (!videoRef.current) {
      return;
    }

    setScanning(true);
    processingRef.current = false;
    try {
      const { BrowserQRCodeReader } = await import('@zxing/browser');
      const reader = new BrowserQRCodeReader();
      controlsRef.current = await reader.decodeFromVideoDevice(
        undefined,
        videoRef.current,
        (scanResult) => {
          if (!scanResult) {
            return;
          }
          void submitToken(scanResult.getText());
        },
      );
    } catch {
      setScanning(false);
      setError(t('scan.cameraError'));
    }
  }

  function handleManualSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (manualToken.trim()) {
      void submitToken(manualToken);
    }
  }

  return (
    <div className="mx-auto max-w-xl space-y-4">
      <div>
        <h2 className="text-lg font-semibold">{t('scan.title')}</h2>
        <p className="text-sm text-muted-foreground">{t('scan.subtitle')}</p>
      </div>

      {error ? <ErrorAlert message={error} /> : null}

      {result ? (
        <div className="flex items-start gap-2 rounded-md border border-emerald-500/30 bg-emerald-500/10 p-3 text-sm text-emerald-700 dark:text-emerald-300">
          <CheckCircle2 size={18} className="mt-0.5 shrink-0" />
          <div>
            <p className="font-medium">{t('scan.successTitle')}</p>
            <p>{t('scan.successDetail', { time: formatTime(result.recordedAt) })}</p>
          </div>
        </div>
      ) : null}

      <section className="space-y-3 rounded-lg border bg-card p-4">
        <div className="flex items-center justify-between gap-2">
          <h3 className="flex items-center gap-2 font-semibold">
            <ScanLine size={18} /> {t('scan.scanner')}
          </h3>
          {scanning ? (
            <Button type="button" variant="outline" size="sm" onClick={stopScanner}>
              <CameraOff /> {t('scan.stop')}
            </Button>
          ) : (
            <Button type="button" size="sm" onClick={startScanner} disabled={loading}>
              <Camera /> {t('scan.openCamera')}
            </Button>
          )}
        </div>
        <div className="relative overflow-hidden rounded-md border bg-black">
          <video
            ref={videoRef}
            className="mx-auto aspect-square w-full max-w-sm object-cover"
            muted
            playsInline
          />
          {!scanning ? (
            <div className="absolute inset-0 flex items-center justify-center text-sm text-white/80">
              {t('scan.cameraInactive')}
            </div>
          ) : null}
        </div>
        {loading ? (
          <p className="flex items-center gap-2 text-sm text-muted-foreground">
            <Loader2 className="animate-spin" size={16} /> {t('scan.validating')}
          </p>
        ) : null}
        <p className="text-xs text-muted-foreground">{t('scan.cameraHint')}</p>
      </section>

      <form onSubmit={handleManualSubmit} className="space-y-2 rounded-lg border bg-card p-4">
        <Label htmlFor="qr-token">{t('scan.manualLabel')}</Label>
        <Input
          id="qr-token"
          value={manualToken}
          onChange={(event) => setManualToken(event.target.value)}
          placeholder={t('scan.manualPlaceholder')}
          aria-invalid={Boolean(error)}
          aria-describedby={error ? 'qr-token-error' : undefined}
        />
        {error ? (
          <p id="qr-token-error" className="text-sm text-destructive">
            {error}
          </p>
        ) : null}
        <Button type="submit" disabled={loading || !manualToken.trim()}>
          {loading ? <Loader2 className="animate-spin" /> : null}
          {t('scan.validate')}
        </Button>
      </form>
    </div>
  );
}
