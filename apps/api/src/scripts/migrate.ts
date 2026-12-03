import path from 'node:path';
import dns from 'node:dns';
import net from 'node:net';
import { fileURLToPath } from 'node:url';
import { config as loadDotenv } from 'dotenv';
import { drizzle } from 'drizzle-orm/node-postgres';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import { Pool } from 'pg';

// Some local networks resolve Neon to IPv6 first while only IPv4 is routable.
dns.setDefaultResultOrder('ipv4first');
net.setDefaultAutoSelectFamily(false);

// Migrations use the direct (unpooled) connection.
const here = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(here, '../../../..');
loadDotenv({ path: path.join(repoRoot, '.env.local') });

const url = process.env.DATABASE_URL_UNPOOLED;
if (!url) {
  throw new Error('DATABASE_URL_UNPOOLED is required for migrations.');
}

const pool = new Pool({
  connectionString: url,
  max: 1,
  connectionTimeoutMillis: 15_000,
  keepAlive: true,
});

try {
  await migrate(drizzle(pool), {
    migrationsFolder: path.resolve(here, '../../drizzle'),
  });
  console.log('Migrations applied.');
} catch (error) {
  console.error('Migration failed:');
  console.error(error);
  process.exitCode = 1;
} finally {
  await pool.end();
}
