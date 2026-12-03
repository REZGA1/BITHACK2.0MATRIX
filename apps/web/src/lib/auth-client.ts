import { createAuthClient } from 'better-auth/react';

// Same-origin in dev: Vite proxies /api to the Express API, so the session
// cookie stays first-party and no CORS configuration is needed.
export const authClient = createAuthClient();
