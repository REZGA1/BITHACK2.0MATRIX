import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import { env } from './env.js';

// Long-running Express server -> node-postgres pool with the Neon pooled
// connection string. (Drizzle Kit migrations will use the unpooled URL later.)
export const pool = new Pool({
  connectionString: env.DATABASE_URL,
  max: 10,
});

export const db = drizzle(pool);
