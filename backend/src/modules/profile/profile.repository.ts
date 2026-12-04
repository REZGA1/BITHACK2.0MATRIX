import { eq } from 'drizzle-orm';
import { db } from '../../shared/db.js';
import { user } from '../auth/auth.schema.js';

export async function findProfileImage(id: string): Promise<string | null> {
  const rows = await db.select({ image: user.image }).from(user).where(eq(user.id, id)).limit(1);

  return rows[0]?.image ?? null;
}
