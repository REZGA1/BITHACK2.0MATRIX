import { Eye, EyeOff, ImagePlus, Loader2 } from 'lucide-react';
import { useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { z } from 'zod';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select } from '@/components/ui/select';
import { apiRequest } from '@/lib/api';
import { authClient } from '@/lib/auth-client';
import { PUBLIC_ROLES, ROLE_LABELS, type PublicRole } from '@/lib/types';

const MAX_AVATAR_BYTES = 2 * 1024 * 1024;
const ALLOWED_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp'];

type Mode = 'signin' | 'signup';

type FormValues = {
  firstName: string;
  lastName: string;
  email: string;
  password: string;
  role: PublicRole;
};

type FormErrors = Partial<Record<keyof FormValues, string>>;

const emailField = z
  .string()
  .trim()
  .min(1, 'L’adresse e-mail est obligatoire')
  .email('Saisissez une adresse e-mail valide');

const nameField = z
  .string()
  .trim()
  .min(1, 'Ce champ est obligatoire')
  .max(80, 'Ce champ est trop long');

const signInSchema = z.object({
  email: emailField,
  password: z.string().min(1, 'Le mot de passe est obligatoire'),
});

const signUpSchema = z.object({
  firstName: nameField,
  lastName: nameField,
  email: emailField,
  password: z.string().min(8, 'Le mot de passe doit contenir au moins 8 caractères'),
  role: z.enum(PUBLIC_ROLES),
});

function toFieldErrors(error: z.ZodError): FormErrors {
  const errors: FormErrors = {};
  for (const issue of error.issues) {
    const key = issue.path[0] as keyof FormValues;
    errors[key] ??= issue.message;
  }
  return errors;
}

function FieldError({ id, message }: { id: string; message?: string }) {
  if (!message) {
    return null;
  }
  return (
    <p id={id} className="text-sm text-destructive">
      {message}
    </p>
  );
}

async function uploadAvatar(file: File): Promise<void> {
  await apiRequest('/api/profile/avatar', {
    method: 'POST',
    data: file,
    headers: { 'Content-Type': file.type },
  });
}

/**
 * Écran de connexion / inscription adossé à Better Auth.
 *
 * L’inscription publique n’accepte que les rôles Étudiant et Enseignant. Les
 * rôles administratifs sont créés depuis l’espace d’administration.
 */
export default function LoginPage() {
  const { data: session } = authClient.useSession();
  const navigate = useNavigate();
  const [mode, setMode] = useState<Mode>('signin');
  const [values, setValues] = useState<FormValues>({
    firstName: '',
    lastName: '',
    email: '',
    password: '',
    role: 'STUDENT',
  });
  const [errors, setErrors] = useState<FormErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [showPassword, setShowPassword] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [avatarFile, setAvatarFile] = useState<File | null>(null);
  const [avatarError, setAvatarError] = useState<string | null>(null);
  const avatarInputRef = useRef<HTMLInputElement>(null);

  if (session) {
    return <Navigate to="/app" replace />;
  }

  const isSignUp = mode === 'signup';
  const submitLabel = isSignUp ? 'Créer le compte' : 'Se connecter';
  const pendingLabel = isSignUp ? 'Création du compte…' : 'Connexion…';

  function updateField<K extends keyof FormValues>(field: K, value: FormValues[K]) {
    setValues((prev) => ({ ...prev, [field]: value }));
    setErrors((prev) => (prev[field] ? { ...prev, [field]: undefined } : prev));
  }

  function switchMode(next: Mode) {
    setMode(next);
    setErrors({});
    setFormError(null);
    setAvatarFile(null);
    setAvatarError(null);
  }

  function handleAvatarChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0] ?? null;
    setAvatarError(null);

    if (!file) {
      setAvatarFile(null);
      return;
    }
    if (!ALLOWED_IMAGE_TYPES.includes(file.type)) {
      setAvatarError('Choisissez une image JPEG, PNG ou WebP.');
      setAvatarFile(null);
      return;
    }
    if (file.size > MAX_AVATAR_BYTES) {
      setAvatarError('L’image doit faire 2 Mo maximum.');
      setAvatarFile(null);
      return;
    }

    setAvatarFile(file);
  }

  async function submitAuth(
    action: () => Promise<{ error: { message?: string } | null }>,
    fallbackError: string,
  ): Promise<boolean> {
    setErrors({});
    setIsSubmitting(true);
    try {
      const { error } = await action();
      if (error) {
        setFormError(error.message ?? fallbackError);
        return false;
      }
      return true;
    } catch {
      setFormError('Impossible de joindre le serveur. Réessayez.');
      return false;
    } finally {
      setIsSubmitting(false);
    }
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError(null);

    if (isSignUp) {
      const parsed = signUpSchema.safeParse(values);
      if (!parsed.success) {
        setErrors(toFieldErrors(parsed.error));
        return;
      }

      const created = await submitAuth(
        () =>
          authClient.signUp.email({
            email: parsed.data.email,
            password: parsed.data.password,
            name: `${parsed.data.firstName} ${parsed.data.lastName}`,
            firstName: parsed.data.firstName,
            lastName: parsed.data.lastName,
            role: parsed.data.role,
          }),
        'Impossible de créer le compte. Essayez une autre adresse e-mail.',
      );

      if (created && avatarFile) {
        try {
          await uploadAvatar(avatarFile);
        } catch (error) {
          window.alert(
            error instanceof Error
              ? `${error.message} Vous pourrez l’ajouter depuis votre profil.`
              : 'Le compte a été créé, mais l’image n’a pas pu être envoyée. Vous pourrez l’ajouter depuis votre profil.',
          );
        }
      }

      if (created) {
        navigate('/app', { replace: true });
      }
      return;
    }

    const parsed = signInSchema.safeParse(values);
    if (!parsed.success) {
      setErrors(toFieldErrors(parsed.error));
      return;
    }

    const signedIn = await submitAuth(
      () => authClient.signIn.email(parsed.data),
      'Connexion impossible. Vérifiez votre adresse e-mail et votre mot de passe.',
    );

    if (signedIn) {
      navigate('/app', { replace: true });
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-muted/40 p-4">
      <Card className="w-full max-w-sm">
        <CardHeader>
          <CardTitle className="text-xl">{isSignUp ? 'Créer un compte' : 'Connexion'}</CardTitle>
          <CardDescription>
            {isSignUp
              ? 'Inscrivez-vous comme étudiant ou enseignant. Les autres rôles sont créés par l’administration.'
              : 'Accédez à votre espace pédagogique avec votre adresse e-mail.'}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit} noValidate className="space-y-4">
            {formError ? (
              <div
                role="alert"
                className="rounded-md border border-destructive/50 bg-destructive/10 p-3 text-sm text-destructive"
              >
                {formError}
              </div>
            ) : null}

            {isSignUp ? (
              <>
                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="space-y-2">
                    <Label htmlFor="firstName">Prénom</Label>
                    <Input
                      id="firstName"
                      name="firstName"
                      autoComplete="given-name"
                      placeholder="Prénom"
                      value={values.firstName}
                      onChange={(event) => updateField('firstName', event.target.value)}
                      aria-invalid={Boolean(errors.firstName)}
                      aria-describedby={errors.firstName ? 'firstName-error' : undefined}
                    />
                    <FieldError id="firstName-error" message={errors.firstName} />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="lastName">Nom</Label>
                    <Input
                      id="lastName"
                      name="lastName"
                      autoComplete="family-name"
                      placeholder="Nom"
                      value={values.lastName}
                      onChange={(event) => updateField('lastName', event.target.value)}
                      aria-invalid={Boolean(errors.lastName)}
                      aria-describedby={errors.lastName ? 'lastName-error' : undefined}
                    />
                    <FieldError id="lastName-error" message={errors.lastName} />
                  </div>
                </div>

                <div className="space-y-2">
                  <Label htmlFor="role">Rôle</Label>
                  <Select
                    id="role"
                    name="role"
                    value={values.role}
                    onChange={(event) => updateField('role', event.target.value as PublicRole)}
                  >
                    {PUBLIC_ROLES.map((role) => (
                      <option key={role} value={role}>
                        {ROLE_LABELS[role]}
                      </option>
                    ))}
                  </Select>
                  <p className="text-xs text-muted-foreground">
                    Les comptes enseignants sont activés après validation par le Doyen.
                  </p>
                </div>
              </>
            ) : null}

            <div className="space-y-2">
              <Label htmlFor="email">Adresse e-mail</Label>
              <Input
                id="email"
                type="email"
                name="email"
                autoComplete="email"
                placeholder="vous@exemple.dz"
                value={values.email}
                onChange={(event) => updateField('email', event.target.value)}
                aria-invalid={Boolean(errors.email)}
                aria-describedby={errors.email ? 'email-error' : undefined}
              />
              <FieldError id="email-error" message={errors.email} />
            </div>

            <div className="space-y-2">
              <Label htmlFor="password">Mot de passe</Label>
              <div className="relative">
                <Input
                  id="password"
                  type={showPassword ? 'text' : 'password'}
                  name="password"
                  autoComplete={isSignUp ? 'new-password' : 'current-password'}
                  placeholder="••••••••"
                  className="pr-10"
                  value={values.password}
                  onChange={(event) => updateField('password', event.target.value)}
                  aria-invalid={Boolean(errors.password)}
                  aria-describedby={errors.password ? 'password-error' : undefined}
                />
                <button
                  type="button"
                  aria-label={showPassword ? 'Masquer le mot de passe' : 'Afficher le mot de passe'}
                  onClick={() => setShowPassword((visible) => !visible)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 rounded-sm text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
              <FieldError id="password-error" message={errors.password} />
              {isSignUp && !errors.password ? (
                <p className="text-xs text-muted-foreground">Au moins 8 caractères.</p>
              ) : null}
            </div>

            {isSignUp ? (
              <div className="space-y-2">
                <Label htmlFor="avatar">Photo de profil (facultative)</Label>
                <label
                  htmlFor="avatar"
                  className="flex cursor-pointer items-center justify-center gap-2 rounded-md border border-dashed border-input px-3 py-3 text-sm text-muted-foreground transition-colors hover:bg-accent hover:text-accent-foreground"
                >
                  <ImagePlus size={16} />
                  {avatarFile ? avatarFile.name : 'Choisir une image'}
                </label>
                <input
                  ref={avatarInputRef}
                  id="avatar"
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  className="sr-only"
                  onChange={handleAvatarChange}
                />
                {avatarError ? <p className="text-sm text-destructive">{avatarError}</p> : null}
                <p className="text-xs text-muted-foreground">JPEG, PNG ou WebP. 2 Mo maximum.</p>
              </div>
            ) : null}

            <Button type="submit" className="w-full" disabled={isSubmitting}>
              {isSubmitting ? <Loader2 className="animate-spin" /> : null}
              {isSubmitting ? pendingLabel : submitLabel}
            </Button>
          </form>

          <p className="mt-4 text-center text-sm text-muted-foreground">
            {isSignUp ? 'Vous avez déjà un compte ?' : 'Pas encore de compte ?'}{' '}
            <button
              type="button"
              onClick={() => switchMode(isSignUp ? 'signin' : 'signup')}
              className="font-medium text-foreground underline underline-offset-4 hover:text-foreground/80"
            >
              {isSignUp ? 'Se connecter' : 'Créer un compte'}
            </button>
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
