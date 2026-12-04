import { ImagePlus, Loader2 } from 'lucide-react';
import { useEffect, useRef, useState, type ChangeEvent } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { RoleBadge, StatusBadge } from '@/components/UserBadges';
import { apiRequest } from '@/lib/api';
import { useAppContext } from '@/lib/app-context';
import { displayName, PERMISSION_LABELS, type Permission } from '@/lib/types';

const MAX_AVATAR_BYTES = 2 * 1024 * 1024;
const ALLOWED_TYPES = ['image/jpeg', 'image/png', 'image/webp'];

function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  return (parts[0]?.[0] ?? '?') + (parts[1]?.[0] ?? '');
}

function Info({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="rounded-md border bg-muted/20 px-3 py-2">
      <p className="text-xs uppercase tracking-wide text-muted-foreground">{label}</p>
      <div className="mt-1 text-sm font-medium">{children}</div>
    </div>
  );
}

export default function ProfilePage() {
  const { me: user, refreshMe } = useAppContext();
  const [avatarUrl, setAvatarUrl] = useState<string | null>(user.image);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isUploading, setIsUploading] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setAvatarUrl(user.image);
  }, [user.image]);

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  function handleFileChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    setError(null);
    if (!file) {
      return;
    }
    if (!ALLOWED_TYPES.includes(file.type)) {
      setError('Choisissez une image JPEG, PNG ou WebP.');
      return;
    }
    if (file.size > MAX_AVATAR_BYTES) {
      setError('L’image doit faire 2 Mo maximum.');
      return;
    }

    setSelectedFile(file);
    setPreviewUrl(URL.createObjectURL(file));
  }

  async function handleUpload() {
    if (!selectedFile) {
      return;
    }

    setError(null);
    setIsUploading(true);
    try {
      const result = await apiRequest<{ user: { image: string | null } }>('/api/profile/avatar', {
        method: 'POST',
        data: selectedFile,
        headers: { 'Content-Type': selectedFile.type },
      });

      setPreviewUrl(null);
      setSelectedFile(null);
      setAvatarUrl(result.user.image);
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
      refreshMe();
    } catch (uploadError) {
      setError(
        uploadError instanceof Error ? uploadError.message : 'Impossible d’envoyer l’image.',
      );
    } finally {
      setIsUploading(false);
    }
  }

  const shownAvatar = previewUrl ?? avatarUrl;
  const name = displayName(user);

  return (
    <Card className="w-full">
      <CardHeader>
        <CardTitle className="text-xl">Mon profil</CardTitle>
        <CardDescription>
          {user.role === 'STUDENT'
            ? `Matricule ${user.registrationNumber ?? '—'}`
            : `Connecté avec ${user.email}`}
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-5">
        {error ? (
          <div
            role="alert"
            className="rounded-md border border-destructive/50 bg-destructive/10 p-3 text-sm text-destructive"
          >
            {error}
          </div>
        ) : null}

        <div className="flex flex-wrap items-center gap-4">
          <div className="flex h-20 w-20 shrink-0 items-center justify-center overflow-hidden rounded-full bg-muted text-xl font-semibold text-muted-foreground">
            {shownAvatar ? (
              <img
                src={shownAvatar}
                alt={`Photo de ${name}`}
                className="h-full w-full object-cover"
              />
            ) : (
              initials(name)
            )}
          </div>
          <div className="min-w-0 space-y-2">
            <p className="truncate text-lg font-semibold">{name}</p>
            <div className="flex flex-wrap gap-2">
              <RoleBadge role={user.role} />
              <StatusBadge status={user.status} />
            </div>
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <Info label="Département">{user.departmentName ?? 'Non affecté'}</Info>
          <Info label="Groupe académique">{user.groupName ?? 'Non affecté'}</Info>
          {user.role === 'STUDENT' ? (
            <>
              <Info label="Matricule">{user.registrationNumber ?? '—'}</Info>
              <Info label="Spécialité">{user.specialization ?? '—'}</Info>
              <Info label="Niveau">{user.level ?? '—'}</Info>
              <Info label="Section">{user.section ?? '—'}</Info>
            </>
          ) : null}
          {user.supervisorName ? <Info label="Supérieur">{user.supervisorName}</Info> : null}
          {user.role === 'STAFF' ? (
            <Info label="Permissions">
              {user.permissions.length > 0
                ? user.permissions
                    .map((permission: Permission) => PERMISSION_LABELS[permission])
                    .join(', ')
                : 'Aucune permission'}
            </Info>
          ) : null}
        </div>

        <div className="space-y-2">
          <label
            htmlFor="avatar"
            className="flex cursor-pointer items-center justify-center gap-2 rounded-md border border-dashed border-input px-3 py-4 text-sm text-muted-foreground transition-colors hover:bg-accent hover:text-accent-foreground"
          >
            <ImagePlus size={16} />
            {selectedFile ? selectedFile.name : 'Choisir une photo de profil'}
          </label>
          <input
            ref={fileInputRef}
            id="avatar"
            type="file"
            accept="image/jpeg,image/png,image/webp"
            className="sr-only"
            onChange={handleFileChange}
          />
          <p className="text-xs text-muted-foreground">JPEG, PNG ou WebP. 2 Mo maximum.</p>
          {selectedFile ? (
            <Button type="button" className="w-full" onClick={handleUpload} disabled={isUploading}>
              {isUploading ? <Loader2 className="animate-spin" /> : null}
              {isUploading ? 'Envoi…' : 'Enregistrer la photo'}
            </Button>
          ) : null}
        </div>
      </CardContent>
    </Card>
  );
}
