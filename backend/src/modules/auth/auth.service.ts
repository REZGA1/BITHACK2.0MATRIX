import { eq } from 'drizzle-orm';
import { betterAuth } from 'better-auth';
import { APIError } from 'better-auth';
import { drizzleAdapter } from 'better-auth/adapters/drizzle';
import { z } from 'zod';
import { db } from '../../shared/db.js';
import { env } from '../../shared/env.js';
import * as schema from './auth.schema.js';

const protectedUserFields = [
  'firstName',
  'lastName',
  'registrationNumber',
  'role',
  'status',
  'departmentId',
  'groupId',
  'subgroup',
  'supervisorId',
  'permissions',
  // Avatars are fixed by the administration/seed and are read-only for every
  // role. This also blocks Better Auth's generic update-user endpoint.
  'image',
];

// Trust the configured public origin plus the URL Vercel assigns to this
// deployment. This keeps preview/production sign-in working even when the
// custom WEB_ORIGIN has not been set yet; it never trusts an arbitrary origin.
const vercelOrigins = [process.env.VERCEL_URL, process.env.VERCEL_PROJECT_PRODUCTION_URL]
  .filter((host): host is string => Boolean(host))
  .map((host) => `https://${host}`);

// `vite preview` serves the production build on 4173 for local verification,
// and Vite may fall back to 5174+ when 5173 is already in use.
const localPreviewOrigins = process.env.NODE_ENV === 'production' ? [] : ['http://localhost:4173'];

const staticTrustedOrigins = Array.from(
  new Set([env.WEB_ORIGIN, ...vercelOrigins, ...localPreviewOrigins]),
);

function localDevOriginFrom(request?: Request): string | null {
  const raw = request?.headers.get('origin') ?? request?.headers.get('referer');
  if (!raw) {
    return null;
  }
  try {
    const parsed = new URL(raw);
    if (
      parsed.protocol === 'http:' &&
      (parsed.hostname === 'localhost' ||
        parsed.hostname === '127.0.0.1' ||
        parsed.hostname === '[::1]')
    ) {
      return parsed.origin;
    }
  } catch {
    return null;
  }
  return null;
}

// Email + password login only. Better Auth owns password hashing, sessions,
// cookies and their renewal; this config never re-implements those internals.
export const auth = betterAuth({
  secret: env.BETTER_AUTH_SECRET,
  baseURL: env.BETTER_AUTH_URL,
  trustedOrigins:
    process.env.NODE_ENV === 'production'
      ? staticTrustedOrigins
      : (request) => {
          const devOrigin = localDevOriginFrom(request);
          return devOrigin ? [...staticTrustedOrigins, devOrigin] : staticTrustedOrigins;
        },
  database: drizzleAdapter(db, { provider: 'pg', schema }),
  emailAndPassword: {
    enabled: true,
    // Accounts are provisioned by the administration (Doyen), never through
    // a public registration form or endpoint.
    disableSignUp: true,
  },
  user: {
    additionalFields: {
      firstName: {
        type: 'string',
        required: true,
        input: true,
        validator: { input: z.string().trim().min(1).max(80) },
      },
      lastName: {
        type: 'string',
        required: true,
        input: true,
        validator: { input: z.string().trim().min(1).max(80) },
      },
      role: {
        type: 'string',
        required: true,
        input: false,
      },
      registrationNumber: {
        type: 'string',
        required: false,
        input: false,
      },
      status: {
        type: 'string',
        required: false,
        input: false,
        defaultValue: 'ACTIVE',
      },
      departmentId: {
        type: 'string',
        required: false,
        input: false,
      },
      groupId: {
        type: 'string',
        required: false,
        input: false,
      },
      subgroup: {
        type: 'string',
        required: false,
        input: false,
      },
      supervisorId: {
        type: 'string',
        required: false,
        input: false,
      },
      permissions: {
        type: 'string[]',
        required: false,
        input: false,
        defaultValue: [],
      },
    },
  },
  databaseHooks: {
    user: {
      create: {
        before: async (userData) => {
          const role = userData.role;
          if (role !== 'STUDENT' && role !== 'TEACHER') {
            throw new APIError('BAD_REQUEST', {
              message: 'Public registration only supports Student or Teacher accounts',
            });
          }

          const firstName = String(userData.firstName ?? '').trim();
          const lastName = String(userData.lastName ?? '').trim();
          if (!firstName || !lastName) {
            throw new APIError('BAD_REQUEST', {
              message: 'First name and last name are required',
            });
          }

          return {
            data: {
              ...userData,
              firstName,
              lastName,
              name: `${firstName} ${lastName}`,
              role,
              status: role === 'TEACHER' ? 'PENDING_APPROVAL' : 'ACTIVE',
              departmentId: null,
              groupId: null,
              supervisorId: null,
              permissions: [],
            },
          };
        },
      },
      update: {
        before: async (data) => {
          // These fields are changed only through the protected admin API.
          if (protectedUserFields.some((field) => field in data)) {
            throw new APIError('FORBIDDEN', {
              message: 'This field cannot be changed through the authentication API',
            });
          }
        },
      },
    },
    session: {
      create: {
        before: async (session) => {
          const [account] = await db
            .select({ status: schema.user.status })
            .from(schema.user)
            .where(eq(schema.user.id, session.userId))
            .limit(1);

          if (!account || account.status === 'INACTIVE') {
            throw new APIError('FORBIDDEN', { message: 'This account is inactive' });
          }
        },
      },
    },
  },
});
