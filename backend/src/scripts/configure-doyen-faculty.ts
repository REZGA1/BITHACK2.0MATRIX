import { and, eq, inArray, ne } from 'drizzle-orm';
import { user } from '../modules/auth/auth.schema.js';
import { department, faculty } from '../modules/departments/departments.schema.js';
import { db, pool } from '../shared/db.js';

const facultyId = process.env.N2_FACULTY_ID?.trim();
const facultyName = process.env.N2_FACULTY_NAME?.trim();
const doyenEmail = process.env.N2_EMAIL?.trim().toLowerCase();
const departmentIds = (process.env.N2_DEPARTMENT_IDS ?? '')
  .split(',')
  .map((id) => id.trim())
  .filter(Boolean);

if (!facultyId || !facultyName || !doyenEmail || departmentIds.length === 0) {
  throw new Error(
    'Set N2_FACULTY_ID, N2_FACULTY_NAME, N2_EMAIL and N2_DEPARTMENT_IDS (comma-separated verified IDs).',
  );
}
if (new Set(departmentIds).size !== departmentIds.length) {
  throw new Error('N2_DEPARTMENT_IDS contains duplicates; no changes were made.');
}

try {
  await db.transaction(async (tx) => {
    const [doyen] = await tx.select().from(user).where(eq(user.email, doyenEmail)).limit(1);
    if (!doyen || doyen.role !== 'DOYEN') {
      throw new Error('N2_EMAIL must identify an existing DOYEN account; no changes were made.');
    }
    const selectedDepartments = await tx
      .select({ id: department.id, facultyId: department.facultyId })
      .from(department)
      .where(inArray(department.id, departmentIds));
    if (selectedDepartments.length !== departmentIds.length) {
      throw new Error('One or more department IDs do not exist; no changes were made.');
    }
    if (selectedDepartments.some((entry) => entry.facultyId && entry.facultyId !== facultyId)) {
      throw new Error('A department is already assigned to another faculty; no changes were made.');
    }
    const [existingFaculty] = await tx
      .select({ id: faculty.id, name: faculty.name })
      .from(faculty)
      .where(eq(faculty.id, facultyId))
      .limit(1);
    if (existingFaculty && existingFaculty.name !== facultyName) {
      throw new Error('N2_FACULTY_ID already exists with a different name; no changes were made.');
    }
    if (!existingFaculty) await tx.insert(faculty).values({ id: facultyId, name: facultyName });

    const [otherDean] = await tx
      .select({ id: user.id })
      .from(user)
      .where(
        and(eq(user.role, 'DOYEN'), eq(user.facultyId, facultyId), ne(user.id, doyen.id)),
      )
      .limit(1);
    if (otherDean) throw new Error('Another DOYEN is already assigned to this faculty.');

    await tx
      .update(department)
      .set({ facultyId, updatedAt: new Date() })
      .where(inArray(department.id, departmentIds));
    await tx
      .update(user)
      .set({ facultyId, updatedAt: new Date() })
      .where(eq(user.id, doyen.id));
  });
  process.stdout.write(`Configured faculty ${facultyName} (${facultyId}) for ${doyenEmail}.\n`);
} finally {
  await pool.end();
}
