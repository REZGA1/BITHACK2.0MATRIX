// Verifies which database the app is configured to use and what it contains.
// Run it locally after copying Vercel's DATABASE_URL into .env.local, or run it
// with the same .env.local you use for local development. It never prints
// credentials.
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { config as loadDotenv } from 'dotenv';
import pg from 'pg';

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

// Same resolution as the backend: closest file wins, real env vars are kept.
for (const dir of [repoRoot, path.resolve(repoRoot, 'backend')]) {
  loadDotenv({ path: path.join(dir, '.env.local') });
  loadDotenv({ path: path.join(dir, '.env') });
}

const connectionString = process.env.DATABASE_URL;
if (!connectionString) {
  console.error('DATABASE_URL is not set. Fill .env.local or export it first.');
  process.exit(1);
}

const target = new URL(connectionString);
console.log(`database host: ${target.host}`);
console.log(`database name: ${target.pathname.replace(/^\//, '') || '(default)'}`);
console.log('');

const client = new pg.Client({ connectionString });

const tables = [
  'user',
  'account',
  'session',
  'department',
  'academic_group',
  'course',
  'class_session',
  'material',
  'material_version',
  'progress_grade',
  'app_notification',
  'attendance_record',
];

async function main() {
  await client.connect();

  const counts = {};
  for (const table of tables) {
    try {
      const result = await client.query(`select count(*)::int as count from "${table}"`);
      counts[table] = result.rows[0].count;
      console.log(`${table.padEnd(20)} ${counts[table]}`);
    } catch (error) {
      console.log(`${table.padEnd(20)} missing or unreadable (${error.message})`);
    }
  }

  console.log('');

  const roles = await client.query(
    'select role, count(*)::int as count from "user" group by role order by role',
  );
  if (roles.rows.length > 0) {
    console.log('accounts by role:');
    for (const row of roles.rows) {
      console.log(`  ${row.role.padEnd(22)} ${row.count}`);
    }
    console.log('');
  }

  const accounts = await client.query(
    `select role, email, registration_number, status
       from "user"
      order by role, email`,
  );
  console.log('accounts (login with the email, or the registration number for students):');
  for (const row of accounts.rows) {
    const identifier = row.registration_number || row.email;
    console.log(`  ${row.role.padEnd(22)} ${identifier.padEnd(40)} ${row.status}`);
  }

  if ((counts.user ?? 0) === 0) {
    console.error('');
    console.error('No users found. Run `npm run db:seed -w backend` against this database.');
    process.exitCode = 1;
  }
}

main()
  .catch((error) => {
    console.error('Database check failed:', error instanceof Error ? error.message : error);
    process.exitCode = 1;
  })
  .finally(() => {
    void client.end();
  });
