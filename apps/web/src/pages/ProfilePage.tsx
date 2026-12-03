import { ImagePlus, Loader2, LogOut } from 'lucide-react';
import { useEffect, useRef, useState, type ChangeEvent } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { authClient } from '@/lib/auth-client';

const MAX_AVATAR_BYTES = 2 * 1024 * 1024;
const ALLOWED_TYPES = ['image/jpeg', 'image/png', 'image/webp'];

type ProfilePageProps = {
  user: {
    id: string;
    name: string;
    email: string;
    image?: string | null;
  };
};

function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  return (parts[0]?.[0] ?? '?') + (parts[1]?.[0] ?? '');
}

export default function ProfilePage({ user }: ProfilePageProps) {
  const [avatarUrl, setAvatarUrl] = useState<string | null>(user.image ?? null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isUploading, setIsUploading] = useState(false);
  const [isSigningOut, setIsSigningOut] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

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
      setError('Choose a JPEG, PNG or WebP image.');
      return;
    }
    if (file.size > MAX_AVATAR_BYTES) {
      setError('The picture must be 2 MB or smaller.');
      return;
    }

    if (previewUrl) {
      URL.revokeObjectURL(previewUrl);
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
      const response = await fetch('/api/profile/avatar', {
        method: 'POST',
        headers: { 'Content-Type': selectedFile.type },
        body: selectedFile,
      });
      const payload = (await response.json().catch(() => null)) as
        | { success: true; data: { user: { image: string | null } } }
        | { success: false; error: { message: string } }
        | null;

      if (!response.ok || !payload || payload.success === false) {
        const message =
          payload && payload.success === false
            ? payload.error.message
            : 'Unable to upload the picture.';
        throw new Error(message);
      }

      if (previewUrl) {
        URL.revokeObjectURL(previewUrl);
      }
      setPreviewUrl(null);
      setSelectedFile(null);
      setAvatarUrl(payload.data.user.image);
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    } catch (uploadError) {
      setError(
        uploadError instanceof Error ? uploadError.message : 'Unable to upload the picture.',
      );
    } finally {
      setIsUploading(false);
    }
  }

  async function handleSignOut() {
    setIsSigningOut(true);
    setError(null);
    try {
      const { error: signOutError } = await authClient.signOut();
      if (signOutError) {
        setError(signOutError.message ?? 'Unable to sign out.');
      }
      // App re-renders the login screen as soon as the session clears.
    } catch {
      setError('Unable to reach the server. Please try again.');
    } finally {
      setIsSigningOut(false);
    }
  }

  const shownAvatar = previewUrl ?? avatarUrl;

  return (
    <Card className="w-full max-w-sm">
      <CardHeader>
        <CardTitle className="text-xl">Your profile</CardTitle>
        <CardDescription>Signed in as {user.email}</CardDescription>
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

        <div className="flex items-center gap-4">
          <div className="flex h-20 w-20 shrink-0 items-center justify-center overflow-hidden rounded-full bg-muted text-xl font-semibold text-muted-foreground">
            {shownAvatar ? (
              <img
                src={shownAvatar}
                alt={`${user.name}'s profile picture`}
                className="h-full w-full object-cover"
              />
            ) : (
              initials(user.name)
            )}
          </div>
          <div className="min-w-0">
            <p className="truncate font-medium">{user.name}</p>
            <p className="truncate text-sm text-muted-foreground">{user.email}</p>
          </div>
        </div>

        <div className="space-y-2">
          <label
            htmlFor="avatar"
            className="flex cursor-pointer items-center justify-center gap-2 rounded-md border border-dashed border-input px-3 py-4 text-sm text-muted-foreground transition-colors hover:bg-accent hover:text-accent-foreground"
          >
            <ImagePlus size={16} />
            {selectedFile ? selectedFile.name : 'Choose a profile picture'}
          </label>
          <input
            ref={fileInputRef}
            id="avatar"
            type="file"
            accept="image/jpeg,image/png,image/webp"
            className="sr-only"
            onChange={handleFileChange}
          />
          <p className="text-xs text-muted-foreground">JPEG, PNG or WebP. Maximum 2 MB.</p>
          {selectedFile ? (
            <Button type="button" className="w-full" onClick={handleUpload} disabled={isUploading}>
              {isUploading ? <Loader2 className="animate-spin" /> : null}
              {isUploading ? 'Uploading…' : 'Save picture'}
            </Button>
          ) : null}
        </div>

        <Button
          type="button"
          variant="outline"
          className="w-full"
          onClick={handleSignOut}
          disabled={isSigningOut}
        >
          {isSigningOut ? <Loader2 className="animate-spin" /> : <LogOut />}
          {isSigningOut ? 'Signing out…' : 'Sign out'}
        </Button>
      </CardContent>
    </Card>
  );
}
