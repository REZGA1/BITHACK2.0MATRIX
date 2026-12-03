import { config as loadDotenv } from 'dotenv';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { z } from 'zod';

// Resolve the repository root from this file. The layout is the same for
// `src/shared` (dev) and `dist/shared` (build): four levels up is the root.
const here = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(here, '../../../..');

// Load the Neon-pulled env file first, then the fallback `.env`.
// dotenv does not override variables that are already set.
loadDotenv({ path: path.join(repoRoot, '.env.local') });
loadDotenv({ path: path.join(repoRoot, '.env') });

const envSchema = z.object({
  DATABASE_URL: z.string().min(1, 'DATABASE_URL is required'),
  DATABASE_URL_UNPOOLED: z.string().min(1).optional(),
  AWS_ACCESS_KEY_ID: z.string().min(1, 'AWS_ACCESS_KEY_ID is required'),
  AWS_SECRET_ACCESS_KEY: z.string().min(1, 'AWS_SECRET_ACCESS_KEY is required'),
  AWS_ENDPOINT_URL_S3: z.string().url('AWS_ENDPOINT_URL_S3 must be a URL'),
  AWS_REGION: z.string().min(1, 'AWS_REGION is required'),
  BETTER_AUTH_SECRET: z.string().min(32, 'BETTER_AUTH_SECRET must be at least 32 characters'),
  BETTER_AUTH_URL: z.string().url().default('http://localhost:3001'),
  WEB_ORIGIN: z.string().url().default('http://localhost:5173'),
  PORT: z.coerce.number().int().positive().max(65535).default(3001),
});

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  const fields = parsed.error.issues.map((issue) => issue.path.join('.')).join(', ');
  throw new Error(
    `Invalid environment variables: ${fields}. Copy .env.example to .env.local and fill it in.`,
  );
}

export const env = parsed.data;
