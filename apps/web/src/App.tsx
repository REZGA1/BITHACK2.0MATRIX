import { Loader2 } from 'lucide-react';
import { authClient } from '@/lib/auth-client';
import LoginPage from '@/pages/LoginPage';
import ProfilePage from '@/pages/ProfilePage';

export default function App() {
  const { data: session, isPending } = authClient.useSession();

  return (
    <main className="flex min-h-screen items-center justify-center bg-muted/40 p-4">
      {isPending ? (
        <Loader2 className="animate-spin text-muted-foreground" aria-label="Loading" />
      ) : session ? (
        <ProfilePage user={session.user} />
      ) : (
        <LoginPage />
      )}
    </main>
  );
}
