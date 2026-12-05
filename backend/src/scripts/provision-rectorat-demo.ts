import { and, eq } from 'drizzle-orm';
import { hashPassword } from 'better-auth/crypto';
import { account, user } from '../modules/auth/auth.schema.js';
import { db, pool } from '../shared/db.js';

const email = process.env.DEMO_RECTORAT_EMAIL?.trim().toLowerCase();
const password = process.env.DEMO_RECTORAT_PASSWORD;
const firstName = process.env.DEMO_RECTORAT_FIRST_NAME?.trim() || 'Compte';
const lastName = process.env.DEMO_RECTORAT_LAST_NAME?.trim() || 'Rectorat';

if (!email || !password || password.length < 12) {
  throw new Error(
    'Set DEMO_RECTORAT_EMAIL and a DEMO_RECTORAT_PASSWORD of at least 12 characters before provisioning.',
  );
}

try {
  await db.transaction(async (tx) => {
    const [existing] = await tx.select().from(user).where(eq(user.email, email)).limit(1);
    let userId: string;

    if (existing) {
      if (existing.role !== 'RECTORAT') {
        throw new Error('The configured email already belongs to a different role; no account was changed.');
      }
      userId = existing.id;
    } else {
      userId = crypto.randomUUID();
      await tx.insert(user).values({
        id: userId,
        name: `${firstName} ${lastName}`,
        firstName,
        lastName,
        email,
        emailVerified: true,
        role: 'RECTORAT',
        status: 'ACTIVE',
        departmentId: null,
        groupId: null,
        supervisorId: null,
        permissions: [],
      });
    }

    const [credential] = await tx
      .select({ id: account.id })
      .from(account)
      .where(and(eq(account.userId, userId), eq(account.providerId, 'credential')))
      .limit(1);
    if (!credential) {
      await tx.insert(account).values({
        id: crypto.randomUUID(),
        accountId: userId,
        providerId: 'credential',
        userId,
        password: await hashPassword(password),
        updatedAt: new Date(),
      });
    }
  });
  process.stdout.write(`Rectorat demo account provisioned or already present: ${email}\n`);
} finally {
  await pool.end();
}
