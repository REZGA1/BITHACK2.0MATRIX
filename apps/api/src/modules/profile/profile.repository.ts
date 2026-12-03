import { eq } from 'drizzle-orm';
import { db } from '../../shared/db.js';
import { user } from '../auth/auth.schema.js';

export type UserProfile = {
  id: string;
  name: string;
  email: string;
  image: string | null;
};

export async function findProfileImage(id: string): Promise<string | null> {
  const rows = await db.select({ image: user.image }).from(user).where(eq(user.id, id)).limit(1);

  return rows[0]?.image ?? null;
}

export async function updateProfileImage(
  id: string,
  image: string,
): Promise<UserProfile | undefined> {
  const rows = await db.update(user).set({ image }).where(eq(user.id, id)).returning({
    id: user.id,
    name: user.name,
    email: user.email,
    image: user.image,
  });

  return rows[0];
}
