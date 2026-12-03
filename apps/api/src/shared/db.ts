import dns from 'node:dns';
import net from 'node:net';
import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import { env } from './env.js';

// Some local networks resolve Neon to IPv6 first while only IPv4 is routable.
dns.setDefaultResultOrder('ipv4first');
net.setDefaultAutoSelectFamily(false);

// Long-running Express server -> node-postgres pool with the Neon pooled
// connection string. (Drizzle Kit migrations will use the unpooled URL later.)
export const pool = new Pool({
  connectionString: env.DATABASE_URL,
  max: 10,
  connectionTimeoutMillis: 15_000,
  keepAlive: true,
});

export const db = drizzle(pool);
