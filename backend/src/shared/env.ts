import path from 'node:path';
import { config as loadDotenv } from 'dotenv';
import { z } from 'zod';

// Locally npm runs workspaces from their own directory (`backend/`), so the
// repository root is one level up. On Vercel, env vars come from the project
// settings and no `.env` file exists, so these lookups are harmless no-ops.
// Resolving from `process.cwd()` keeps this working whether the service runs
// from source or from the compiled `dist/` output.
const envFileDirs = [process.cwd(), path.resolve(process.cwd(), '..')];

// Environment files closest to the process win; dotenv does not override
// variables that are already set.
for (const dir of envFileDirs) {
  loadDotenv({ path: path.join(dir, '.env.local') });
  loadDotenv({ path: path.join(dir, '.env') });
}

// On Vercel, fall back to the deployment URL so login works even before the
// production BETTER_AUTH_URL / WEB_ORIGIN variables are set. Explicit env vars
// always win, and local development keeps the localhost defaults.
const vercelHost = process.env.VERCEL_URL ?? process.env.VERCEL_PROJECT_PRODUCTION_URL;
const vercelOrigin = vercelHost ? `https://${vercelHost}` : undefined;

const optionalUrl = (fallback: string) =>
  z.preprocess(
    (value) => (value === '' ? undefined : value),
    z
      .string()
      .url()
      .transform((value) => value.replace(/\/+$/, ''))
      .default(fallback),
  );

// Empty values from a copied `.env.example` must mean "not configured", not an
// invalid variable that prevents the API from starting.
const optionalText = z.preprocess(
  (value) => (value === '' ? undefined : value),
  z.string().min(1).optional(),
);

const envSchema = z.object({
  DATABASE_URL: z.string().min(1, 'DATABASE_URL is required'),
  AWS_ACCESS_KEY_ID: z.string().min(1, 'AWS_ACCESS_KEY_ID is required'),
  AWS_SECRET_ACCESS_KEY: z.string().min(1, 'AWS_SECRET_ACCESS_KEY is required'),
  AWS_ENDPOINT_URL_S3: z.string().url('AWS_ENDPOINT_URL_S3 must be a URL'),
  AWS_REGION: z.string().min(1, 'AWS_REGION is required'),
  BETTER_AUTH_SECRET: z.string().min(32, 'BETTER_AUTH_SECRET must be at least 32 characters'),
  BETTER_AUTH_URL: optionalUrl(vercelOrigin ?? 'http://localhost:3001'),
  WEB_ORIGIN: optionalUrl(vercelOrigin ?? 'http://localhost:5173'),
  PORT: z.coerce.number().int().positive().max(65535).default(3001),
  // Optional e-mail notification channel (Bonus N-03). When absent, the API
  // simply keeps in-app notifications only.
  RESEND_API_KEY: optionalText,
  EMAIL_FROM: optionalText,
  // Optional override for a local capture server in tests. Production uses the
  // real Resend endpoint by default.
  RESEND_API_URL: optionalUrl('https://api.resend.com/emails'),
});

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  const fields = parsed.error.issues.map((issue) => issue.path.join('.')).join(', ');
  throw new Error(
    `Invalid environment variables: ${fields}. Copy .env.example to .env.local and fill it in.`,
  );
}

export const env = parsed.data;
