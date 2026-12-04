import { and, asc, desc, eq, inArray, or, sql, type SQL } from 'drizzle-orm';
import { db } from '../../shared/db.js';
import type { ResourceCategory } from '../auth/auth.constants.js';
import { user } from '../auth/auth.schema.js';
import { academicGroup } from '../departments/departments.schema.js';
import { classSession, course } from '../timetable/timetable.schema.js';
import { material, materialVersion } from './materials.schema.js';

export type MaterialBase = {
  id: string;
  courseId: string;
  courseCode: string;
  courseName: string;
  courseLevel: string | null;
  departmentId: string;
  groupId: string;
  groupName: string;
  title: string;
  description: string | null;
  category: ResourceCategory;
  createdById: string;
  createdByName: string;
  createdAt: Date;
};

export type MaterialWithVersions = MaterialBase & {
  versions: (typeof materialVersion.$inferSelect)[];
};

export type TeachingPair = {
  courseId: string;
  courseCode: string;
  courseName: string;
  groupId: string;
  groupName: string;
  departmentId: string;
};

export type MaterialFilters = {
  departmentId?: string;
  groupId?: string;
  courseId?: string;
  courseIds?: string[];
  // Exact course + group pairs (used for home group + academic debts).
  pairs?: { courseId: string; groupId: string }[];
  category?: ResourceCategory;
};

const materialSelection = {
  id: material.id,
  courseId: material.courseId,
  courseCode: course.code,
  courseName: course.name,
  courseLevel: course.level,
  departmentId: course.departmentId,
  groupId: material.groupId,
  groupName: academicGroup.name,
  title: material.title,
  description: material.description,
  category: material.category,
  createdById: material.createdById,
  createdByName: user.name,
  createdAt: material.createdAt,
};

function materialQuery() {
  return db
    .select(materialSelection)
    .from(material)
    .innerJoin(course, eq(material.courseId, course.id))
    .innerJoin(academicGroup, eq(material.groupId, academicGroup.id))
    .innerJoin(user, eq(material.createdById, user.id));
}

export async function listMaterials(filters: MaterialFilters): Promise<MaterialBase[]> {
  const conditions: SQL[] = [];

  if (filters.departmentId) {
    conditions.push(eq(course.departmentId, filters.departmentId));
  }
  if (filters.groupId) {
    conditions.push(eq(material.groupId, filters.groupId));
  }
  if (filters.courseId) {
    conditions.push(eq(material.courseId, filters.courseId));
  }
  if (filters.courseIds) {
    if (filters.courseIds.length === 0) {
      return [];
    }
    conditions.push(inArray(material.courseId, filters.courseIds));
  }
  if (filters.pairs) {
    if (filters.pairs.length === 0) {
      return [];
    }
    const pairConditions = filters.pairs.map(
      (pair) =>
        and(eq(material.courseId, pair.courseId), eq(material.groupId, pair.groupId)) as SQL,
    );
    conditions.push(
      (pairConditions.length === 1 ? pairConditions[0]! : or(...pairConditions)) as SQL,
    );
  }
  if (filters.category) {
    conditions.push(eq(material.category, filters.category));
  }

  return materialQuery()
    .where(conditions.length > 0 ? and(...conditions) : undefined)
    .orderBy(desc(material.createdAt));
}

export async function findMaterialById(id: string): Promise<MaterialBase | undefined> {
  const rows = await materialQuery().where(eq(material.id, id)).limit(1);
  return rows[0];
}

export async function listVersionsForMaterials(
  materialIds: string[],
): Promise<(typeof materialVersion.$inferSelect)[]> {
  if (materialIds.length === 0) {
    return [];
  }

  return db
    .select()
    .from(materialVersion)
    .where(inArray(materialVersion.materialId, materialIds))
    .orderBy(desc(materialVersion.version));
}

export async function listVersions(materialId: string) {
  return db
    .select()
    .from(materialVersion)
    .where(eq(materialVersion.materialId, materialId))
    .orderBy(desc(materialVersion.version));
}

export async function findVersion(materialId: string, version: number) {
  const rows = await db
    .select()
    .from(materialVersion)
    .where(and(eq(materialVersion.materialId, materialId), eq(materialVersion.version, version)))
    .limit(1);
  return rows[0];
}

export async function nextVersionNumber(materialId: string): Promise<number> {
  const rows = await db
    .select({ version: sql<number>`coalesce(max(${materialVersion.version}), 0)::int` })
    .from(materialVersion)
    .where(eq(materialVersion.materialId, materialId));

  return (rows[0]?.version ?? 0) + 1;
}

export async function createMaterialRecord(input: {
  courseId: string;
  groupId: string;
  title: string;
  description?: string;
  category: ResourceCategory;
  createdById: string;
}) {
  const rows = await db
    .insert(material)
    .values({
      courseId: input.courseId,
      groupId: input.groupId,
      title: input.title,
      description: input.description || null,
      category: input.category,
      createdById: input.createdById,
    })
    .returning();
  return rows[0];
}

export async function createVersionRecord(input: {
  materialId: string;
  version: number;
  objectKey: string;
  fileName: string;
  contentType: string;
  size: number;
  uploadedById: string;
}) {
  const rows = await db.insert(materialVersion).values(input).returning();
  return rows[0];
}

export async function listTeacherTeachingPairs(teacherId: string): Promise<TeachingPair[]> {
  return db
    .selectDistinct({
      courseId: classSession.courseId,
      courseCode: course.code,
      courseName: course.name,
      groupId: classSession.groupId,
      groupName: academicGroup.name,
      departmentId: course.departmentId,
    })
    .from(classSession)
    .innerJoin(course, eq(classSession.courseId, course.id))
    .innerJoin(academicGroup, eq(classSession.groupId, academicGroup.id))
    .where(eq(classSession.teacherId, teacherId))
    .orderBy(asc(course.code), asc(academicGroup.name));
}

export async function teacherTeaches(
  teacherId: string,
  courseId: string,
  groupId: string,
): Promise<boolean> {
  const rows = await db
    .select({ id: classSession.id })
    .from(classSession)
    .where(
      and(
        eq(classSession.teacherId, teacherId),
        eq(classSession.courseId, courseId),
        eq(classSession.groupId, groupId),
      ),
    )
    .limit(1);

  return rows.length > 0;
}
