import { Eye, EyeOff, Loader2 } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { z } from 'zod';
import Brand from '@/components/Brand';
import LanguageSelector from '@/components/LanguageSelector';
import ThemeToggle from '@/components/ThemeToggle';
import { Button } from '@/components/ui/button';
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
    <div className="flex min-h-screen flex-col bg-background">
      <div className="h-[3px] bg-primary" aria-hidden="true" />

      <div className="flex flex-1 items-center justify-center px-4 py-8 sm:px-6 lg:py-12">
        <div className="grid w-full max-w-6xl overflow-hidden rounded-2xl border border-border bg-card lg:grid-cols-[1.05fr_1fr]">
          <aside className="brand-gradient relative hidden flex-col justify-between overflow-hidden p-10 text-white lg:flex">
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 bg-[url('/rectorat.webp')] bg-cover bg-center bg-no-repeat dark:hidden"
            />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 bg-primary/80 dark:hidden"
            />
            <div className="relative z-10 space-y-8">
              <span className="flex h-20 w-20 items-center justify-center rounded-xl bg-white p-2.5">
                <img
                  src="/logo.png"
                  alt={t('common.university')}
                  className="h-full w-full object-contain"
                  width={80}
                  height={80}
                />
              </span>
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-white/65">
                  {t('brand.portal')}
                </p>
                <h1 className="mt-3 max-w-sm font-display text-[2rem] leading-tight tracking-tight">
                  {t('common.university')}
                </h1>
                <p className="mt-3 max-w-sm text-sm leading-relaxed text-white/75">
                  {t('brand.tagline')}
                </p>
              </div>
            </div>
            <div className="relative z-10 space-y-2 border-t border-white/15 pt-5">
              <p className="text-xs font-medium uppercase tracking-[0.14em] text-white/60">
                {t('brand.space')}
              </p>
              <p className="max-w-sm text-xs leading-relaxed text-white/70">
                {t('footer.accessNote')}
              </p>
            </div>
          </aside>

          <div className="min-w-0 p-6 sm:p-10">
            <div className="mb-8 flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0 lg:hidden">
                <Brand variant="login" />
              </div>
              <div className="ms-auto flex flex-wrap items-center justify-end gap-2">
                <ThemeToggle />
                <LanguageSelector />
              </div>
            </div>

            <div className="mx-auto w-full max-w-sm">
              <div className="mb-7">
                <p className="mb-2 text-[11px] font-semibold uppercase tracking-[0.16em] text-primary/70">
                  {t('brand.space')}
                </p>
                <h2 className="text-2xl font-semibold tracking-tight">{t('login.title')}</h2>
                <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                  {t('login.description')}
                </p>
              </div>

              <form onSubmit={handleSubmit} noValidate className="space-y-5">
                {formError ? (
                  <div
                    role="alert"
                    className="rounded-lg border border-destructive/25 bg-destructive/[0.06] px-4 py-3 text-sm text-destructive"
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
                    <p id="identifier-error" className="text-xs text-destructive">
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
                      aria-label={showPassword ? t('login.hidePassword') : t('login.showPassword')}
                      onClick={() => setShowPassword((visible) => !visible)}
                      className="absolute end-2 top-1/2 inline-flex size-7 -translate-y-1/2 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/30"
                    >
                      {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                    </button>
                  </div>
                  {errors.password ? (
                    <p id="password-error" className="text-xs text-destructive">
                      {errors.password}
                    </p>
                  ) : null}
                </div>

                <Button type="submit" size="lg" className="w-full" disabled={isSubmitting}>
                  {isSubmitting ? <Loader2 className="animate-spin" /> : null}
                  {isSubmitting ? t('login.submitting') : t('login.submit')}
                </Button>
              </form>

              <p className="mt-5 border-t border-border/70 pt-4 text-xs leading-relaxed text-muted-foreground">
                {t('login.noSignup')}
              </p>
            </div>
          </div>
        </div>
      </div>

      <footer className="brand-gradient-muted border-t border-white/10 text-white">
        <div className="mx-auto grid max-w-6xl gap-6 px-4 py-7 sm:grid-cols-3 sm:px-6">
          <div>
            <p className="font-display text-sm font-semibold text-white">
              {t('common.university')}
            </p>
            <p className="mt-1.5 text-xs leading-relaxed text-white/70">{t('brand.tagline')}</p>
          </div>
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-white/55">
              {t('footer.platform')}
            </p>
            <p className="mt-1.5 text-xs leading-relaxed text-white/70">{t('brand.portal')}</p>
          </div>
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-white/55">
              {t('footer.access')}
            </p>
            <p className="mt-1.5 text-xs leading-relaxed text-white/70">{t('footer.accessNote')}</p>
          </div>
        </div>
        <div className="border-t border-white/10">
          <div className="mx-auto max-w-6xl px-4 py-3 text-[11px] text-white/60 sm:px-6">
            {t('footer.rights', { year: new Date().getFullYear() })}
          </div>
        </div>
      </footer>
    </div>
  );
}
