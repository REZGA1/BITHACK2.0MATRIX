import { execSync } from 'node:child_process';

// The API tests rely on the deterministic demo dataset. They only reseed when
// the target API is local; a remote/production URL is never reset.
export default async function globalSetup(): Promise<void> {
  if (process.env.E2E_NO_SEED === '1') {
    return;
  }
  const apiUrl = process.env.API_URL ?? 'http://localhost:3001';
  if (!/localhost|127\.0\.0\.1/.test(apiUrl)) {
    return;
  }
  execSync('npm run db:seed -w backend', {
    stdio: 'inherit',
    cwd: process.cwd(),
  });
}
