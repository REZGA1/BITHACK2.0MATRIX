import { Eye, EyeOff, Loader2 } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { z } from 'zod';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { authClient } from '@/lib/auth-client';

// Student accounts are provisioned with an internal e-mail alias derived from
// the registration number. The user only ever types the registration number.
const STUDENT_EMAIL_DOMAIN = 'students.local';

type FormValues = {
  identifier: string;
  password: string;
};

type FormErrors = Partial<Record<keyof FormValues, string>>;

const signInSchema = z.object({
  identifier: z
    .string()
    .trim()
    .min(1, 'Le matricule ou l’adresse e-mail est obligatoire')
    .max(255, 'Cet identifiant est trop long'),
  password: z.string().min(1, 'Le mot de passe est obligatoire'),
});

function toFieldErrors(error: z.ZodError): FormErrors {
  const errors: FormErrors = {};
  for (const issue of error.issues) {
    const key = issue.path[0] as keyof FormValues;
    errors[key] ??= issue.message;
  }
  return errors;
}

function toEmail(identifier: string): string {
  const value = identifier.trim();
  return value.includes('@') ? value : `${value}@${STUDENT_EMAIL_DOMAIN}`;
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

export default function LoginPage() {
  const { data: session } = authClient.useSession();
  const navigate = useNavigate();
  const [values, setValues] = useState<FormValues>({ identifier: '', password: '' });
  const [errors, setErrors] = useState<FormErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [showPassword, setShowPassword] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  if (session) {
    return <Navigate to="/app" replace />;
  }

  function updateField<K extends keyof FormValues>(field: K, value: FormValues[K]) {
    setValues((prev) => ({ ...prev, [field]: value }));
    setErrors((prev) => (prev[field] ? { ...prev, [field]: undefined } : prev));
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError(null);

    const parsed = signInSchema.safeParse(values);
    if (!parsed.success) {
      setErrors(toFieldErrors(parsed.error));
      return;
    }

    setErrors({});
    setIsSubmitting(true);
    try {
      const { error } = await authClient.signIn.email({
        email: toEmail(parsed.data.identifier),
        password: parsed.data.password,
      });
      if (error) {
        setFormError(
          error.message ??
            'Connexion impossible. Vérifiez votre matricule ou adresse e-mail et votre mot de passe.',
        );
        return;
      }
      navigate('/app', { replace: true });
    } catch {
      setFormError('Impossible de joindre le serveur. Réessayez.');
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-muted/40 p-4">
      <Card className="w-full max-w-sm">
        <CardHeader>
          <CardTitle className="text-xl">Connexion</CardTitle>
          <CardDescription>
            Accédez à votre espace pédagogique avec votre matricule étudiant ou votre adresse
            e-mail.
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

            <div className="space-y-2">
              <Label htmlFor="identifier">Matricule ou adresse e-mail</Label>
              <Input
                id="identifier"
                name="identifier"
                autoComplete="username"
                placeholder="12345 ou prenom@universite.dz"
                value={values.identifier}
                onChange={(event) => updateField('identifier', event.target.value)}
                aria-invalid={Boolean(errors.identifier)}
                aria-describedby={errors.identifier ? 'identifier-error' : undefined}
              />
              <FieldError id="identifier-error" message={errors.identifier} />
            </div>

            <div className="space-y-2">
              <Label htmlFor="password">Mot de passe</Label>
              <div className="relative">
                <Input
                  id="password"
                  type={showPassword ? 'text' : 'password'}
                  name="password"
                  autoComplete="current-password"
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
            </div>

            <Button type="submit" className="w-full" disabled={isSubmitting}>
              {isSubmitting ? <Loader2 className="animate-spin" /> : null}
              {isSubmitting ? 'Connexion…' : 'Se connecter'}
            </Button>
          </form>

          <p className="mt-4 text-sm text-muted-foreground">
            Les comptes sont créés par l’administration. Aucune inscription publique n’est
            disponible.
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
