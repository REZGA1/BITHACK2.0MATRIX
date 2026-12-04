import { HeadBucketCommand } from '@aws-sdk/client-s3';
import { pool } from '../shared/db.js';
import { s3, UPLOADS_BUCKET } from '../shared/storage.js';

/**
 * Development-only Neon connectivity check (not a product endpoint).
 * Proves the wired Postgres and Object Storage clients actually work.
 */
async function verifyNeon(): Promise<void> {
  const dbResult = await pool.query<{ ok: number }>('select 1 as ok');
  console.log(`postgres: ok (SELECT 1 -> ${dbResult.rows[0].ok})`);

  await s3.send(new HeadBucketCommand({ Bucket: UPLOADS_BUCKET }));
  console.log(`object-storage: ok (HeadBucket ${UPLOADS_BUCKET})`);
}

verifyNeon()
  .then(() => {
    console.log('Neon verification passed.');
  })
  .catch((error: unknown) => {
    console.error('Neon verification failed:');
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  })
  .finally(() => {
    void pool.end();
  });
