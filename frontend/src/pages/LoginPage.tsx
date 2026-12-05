import { Eye, EyeOff, Loader2 } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { z } from 'zod';
import Brand from '@/components/Brand';
import LanguageSelector from '@/components/LanguageSelector';
import ThemeToggle from '@/components/ThemeToggle';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useI18n } from '@/i18n/I18nProvider';
import { authClient } from '@/lib/auth-client';

// Student accounts are provisioned with an internal e-mail alias derived from
// the registration number. The user only ever types the registration number.
const STUDENT_EMAIL_DOMAIN = 'students.local';

type FormValues = {
  identifier: string;
  password: string;
};

type FormErrors = Partial<Record<keyof FormValues, string>>;

export default function LoginPage() {
  const { data: session } = authClient.useSession();
  const navigate = useNavigate();
  const { t } = useI18n();
  const [values, setValues] = useState<FormValues>({ identifier: '', password: '' });
  const [errors, setErrors] = useState<FormErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [showPassword, setShowPassword] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  if (session) {
    return <Navigate to="/app" replace />;
  }

  const signInSchema = z.object({
    identifier: z
      .string()
      .trim()
      .min(1, t('login.identifierRequired'))
      .max(255, t('login.identifierTooLong')),
    password: z.string().min(1, t('login.passwordRequired')),
  });

  function toFieldErrors(error: z.ZodError): FormErrors {
    const next: FormErrors = {};
    for (const issue of error.issues) {
      const key = issue.path[0] as keyof FormValues;
      next[key] ??= issue.message;
    }
    return next;
  }

  function toEmail(identifier: string): string {
    const value = identifier.trim();
    return value.includes('@') ? value : `${value}@${STUDENT_EMAIL_DOMAIN}`;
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
        setFormError(error.message ?? t('login.failed'));
        return;
      }
      navigate('/app', { replace: true });
    } catch {
      setFormError(t('login.server'));
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <div className="flex min-h-screen flex-col brand-surface">
      <div className="h-1.5 brand-gradient" aria-hidden="true" />
      <div className="flex flex-1 items-center justify-center p-4">
        <div className="grid w-full max-w-5xl overflow-hidden rounded-2xl border bg-card shadow-sm lg:grid-cols-[1.05fr_1fr]">
          <aside className="brand-gradient hidden flex-col justify-between p-8 text-white lg:flex">
            <div className="space-y-6">
              <div className="rounded-xl bg-white p-3 shadow-sm">
                <img
                  src="/logo.png"
                  alt={t('common.university')}
                  className="mx-auto h-28 w-28 object-contain"
                  width={112}
                  height={112}
                />
              </div>
              <div className="space-y-2">
                <p className="text-xs font-medium uppercase tracking-[0.18em] text-white/80">
                  {t('brand.portal')}
                </p>
                <h1 className="text-2xl font-semibold leading-tight">{t('common.university')}</h1>
                <p className="text-sm text-white/85">{t('brand.tagline')}</p>
              </div>
            </div>
            <p className="text-xs text-white/70">{t('brand.space')}</p>
          </aside>

          <div className="p-5 sm:p-8">
            <div className="mb-6 flex items-start justify-between gap-3 lg:hidden">
              <Brand variant="login" />
              <div className="flex items-center gap-2">
                <ThemeToggle />
                <LanguageSelector />
              </div>
            </div>
            <div className="mb-4 hidden items-center justify-end gap-2 lg:flex">
              <ThemeToggle />
              <LanguageSelector />
            </div>
            <Card className="border-0 shadow-none">
              <CardHeader className="px-0 pt-0">
                <CardTitle className="text-xl">{t('login.title')}</CardTitle>
                <CardDescription>{t('login.description')}</CardDescription>
              </CardHeader>
              <CardContent className="px-0">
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
                    <Label htmlFor="identifier">{t('login.identifier')}</Label>
                    <Input
                      id="identifier"
                      name="identifier"
                      autoComplete="username"
                      placeholder={t('login.identifierPlaceholder')}
                      value={values.identifier}
                      onChange={(event) => updateField('identifier', event.target.value)}
                      aria-invalid={Boolean(errors.identifier)}
                      aria-describedby={errors.identifier ? 'identifier-error' : undefined}
                    />
                    {errors.identifier ? (
                      <p id="identifier-error" className="text-sm text-destructive">
                        {errors.identifier}
                      </p>
                    ) : null}
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="password">{t('login.password')}</Label>
                    <div className="relative">
                      <Input
                        id="password"
                        type={showPassword ? 'text' : 'password'}
                        name="password"
                        autoComplete="current-password"
                        placeholder="••••••••"
                        className="pe-10"
                        value={values.password}
                        onChange={(event) => updateField('password', event.target.value)}
                        aria-invalid={Boolean(errors.password)}
                        aria-describedby={errors.password ? 'password-error' : undefined}
                      />
                      <button
                        type="button"
                        aria-label={
                          showPassword ? t('login.hidePassword') : t('login.showPassword')
                        }
                        onClick={() => setShowPassword((visible) => !visible)}
                        className="absolute end-3 top-1/2 -translate-y-1/2 rounded-sm text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                      >
                        {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                      </button>
                    </div>
                    {errors.password ? (
                      <p id="password-error" className="text-sm text-destructive">
                        {errors.password}
                      </p>
                    ) : null}
                  </div>

                  <Button type="submit" className="w-full" disabled={isSubmitting}>
                    {isSubmitting ? <Loader2 className="animate-spin" /> : null}
                    {isSubmitting ? t('login.submitting') : t('login.submit')}
                  </Button>
                </form>

                <p className="mt-4 text-sm text-muted-foreground">{t('login.noSignup')}</p>
              </CardContent>
            </Card>
          </div>
        </div>
      </div>
    </div>
  );
}
