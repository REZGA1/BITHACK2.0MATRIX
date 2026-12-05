import { config } from "dotenv";
import { Pool } from "pg";
config({ path: ".env.local" });
const pool = new Pool({ connectionString: process.env.DATABASE_URL_UNPOOLED });

try {
  const result = await pool.query(`
    SELECT to_jsonb(tc) AS campaign
    FROM teaching_campaign tc
    WHERE tc.id IN ('demo-campaign-info-s1', 'demo-campaign-math-s1')
  `);
  console.log(JSON.stringify(result.rows, null, 2));
} finally {
  await pool.end();
}
