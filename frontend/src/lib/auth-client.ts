import { createAuthClient } from 'better-auth/react';
import { inferAdditionalFields } from 'better-auth/client/plugins';

// Same-origin in dev: Vite proxies /api to the Express API, so the session
// cookie stays first-party and no CORS configuration is needed.
export const authClient = createAuthClient({
  plugins: [
    inferAdditionalFields({
      user: {
        firstName: { type: 'string', required: true },
        lastName: { type: 'string', required: true },
        registrationNumber: { type: 'string', required: false },
        role: { type: 'string', required: true },
        status: { type: 'string', required: false },
        departmentId: { type: 'string', required: false },
        groupId: { type: 'string', required: false },
        subgroup: { type: 'string', required: false },
        supervisorId: { type: 'string', required: false },
        permissions: { type: 'string[]', required: false },
      },
    }),
  ],
});
