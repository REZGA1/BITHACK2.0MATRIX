import { config } from "dotenv";
import { Pool } from "pg";
import { readFile } from "node:fs/promises";

config({ path: ".env.local" });
const pool = new Pool({ connectionString: process.env.DATABASE_URL_UNPOOLED });

try {
  const sql = await readFile("./backend/drizzle/0005_repair_teaching_need.sql", "utf8");
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    await client.query(sql);
    await client.query("COMMIT");
    console.log("Repair migration applied.");
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
} finally {
  await pool.end();
}
