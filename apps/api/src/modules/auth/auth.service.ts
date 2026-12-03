import { betterAuth } from 'better-auth';
import { drizzleAdapter } from 'better-auth/adapters/drizzle';
import { db } from '../../shared/db.js';
import { env } from '../../shared/env.js';
import * as schema from './auth.schema.js';

// Email + password login only. Better Auth owns password hashing, sessions,
// cookies and their renewal; this config never re-implements those internals.
export const auth = betterAuth({
  secret: env.BETTER_AUTH_SECRET,
  baseURL: env.BETTER_AUTH_URL,
  trustedOrigins: [env.WEB_ORIGIN],
  database: drizzleAdapter(db, { provider: 'pg', schema }),
  emailAndPassword: {
    enabled: true,
  },
});
