import { BrowserQRCodeReader, type IScannerControls } from '@zxing/browser';
import { Camera, CameraOff, CheckCircle2, Loader2, ScanLine } from 'lucide-react';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { apiRequest } from '@/lib/api';
import { formatTime } from '@/lib/format';

type ScanResult = {
  sessionId: string;
  status: 'PRESENT';
  mode: 'QR';
  recordedAt: string;
};

export default function StudentScanPage() {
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
      setError(
        scanError instanceof Error ? scanError.message : 'Impossible de valider ce QR code.',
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
      setError(
        'Impossible d’accéder à la caméra. Autorisez la caméra ou saisissez le contenu du QR code.',
      );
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
        <h2 className="text-lg font-semibold">Pointage QR</h2>
        <p className="text-sm text-muted-foreground">
          Scannez le QR code affiché par l’enseignant pendant la séance. Seul votre propre pointage
          est enregistré.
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

      {result ? (
        <div className="flex items-start gap-2 rounded-md border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">
          <CheckCircle2 size={18} className="mt-0.5 shrink-0" />
          <div>
            <p className="font-medium">Présence enregistrée.</p>
            <p>Statut : Présent · Mode : QR · à {formatTime(result.recordedAt)}</p>
          </div>
        </div>
      ) : null}

      <section className="space-y-3 rounded-lg border bg-card p-4">
        <div className="flex items-center justify-between gap-2">
          <h3 className="flex items-center gap-2 font-semibold">
            <ScanLine size={18} /> Scanner avec la caméra
          </h3>
          {scanning ? (
            <Button type="button" variant="outline" size="sm" onClick={stopScanner}>
              <CameraOff /> Arrêter
            </Button>
          ) : (
            <Button type="button" size="sm" onClick={startScanner} disabled={loading}>
              <Camera /> Ouvrir la caméra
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
              Caméra inactive
            </div>
          ) : null}
        </div>
        {loading ? (
          <p className="flex items-center gap-2 text-sm text-muted-foreground">
            <Loader2 className="animate-spin" size={16} /> Validation du QR code…
          </p>
        ) : null}
        <p className="text-xs text-muted-foreground">
          La caméra nécessite un site sécurisé (HTTPS) ou localhost. Vous pouvez aussi saisir le
          code manuellement.
        </p>
      </section>

      <form onSubmit={handleManualSubmit} className="space-y-2 rounded-lg border bg-card p-4">
        <Label htmlFor="qr-token">Code du QR (saisie manuelle)</Label>
        <Input
          id="qr-token"
          value={manualToken}
          onChange={(event) => setManualToken(event.target.value)}
          placeholder="Contenu du QR code"
        />
        <Button type="submit" disabled={loading || !manualToken.trim()}>
          {loading ? <Loader2 className="animate-spin" /> : null}
          Valider le pointage
        </Button>
      </form>
    </div>
  );
}
