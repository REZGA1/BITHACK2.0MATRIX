import path from 'node:path';
import { DeleteObjectCommand, GetObjectCommand, PutObjectCommand } from '@aws-sdk/client-s3';
import { HttpError } from '../../shared/http-error.js';
import { isUniqueViolation } from '../../shared/db-errors.js';
import { s3, UPLOADS_BUCKET } from '../../shared/storage.js';
import type { Actor } from '../auth/auth.actor.js';
import { findActiveDebtForCourseGroup, listDebtsForStudent } from '../debts/debts.repository.js';
import { findGroupById } from '../departments/departments.repository.js';
import { findCourseById, listEnrolledCourseIds } from '../timetable/timetable.repository.js';
import {
  createMaterialRecord,
  createVersionRecord,
  findMaterialById,
  findVersion,
  listMaterials,
  listTeacherTeachingPairs,
  listVersions,
  listVersionsForMaterials,
  nextVersionNumber,
  teacherTeaches,
  type MaterialBase,
  type MaterialWithVersions,
} from './materials.repository.js';
import type { CreateMaterialInput, ListMaterialsQuery } from './materials.validation.js';

export const MAX_MATERIAL_BYTES = 15 * 1024 * 1024;

const ALLOWED_CONTENT_TYPES = new Set([
  'application/pdf',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  'application/zip',
  'application/x-zip-compressed',
  'image/jpeg',
  'image/png',
  'image/webp',
  'text/plain',
  'text/markdown',
]);

function normalizeContentType(value: string): string {
  return value.split(';')[0]?.trim().toLowerCase() ?? '';
}

function hasZipSignature(buffer: Buffer): boolean {
  return buffer.length >= 2 && buffer[0] === 0x50 && buffer[1] === 0x4b;
}

function assertFileSignature(buffer: Buffer, contentType: string): void {
  if (contentType === 'application/pdf') {
    if (buffer.subarray(0, 4).toString('latin1') !== '%PDF') {
      throw new HttpError(400, 'INVALID_FILE_TYPE', 'The file is not a valid PDF');
    }
    return;
  }

  if (
    contentType === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' ||
    contentType === 'application/vnd.openxmlformats-officedocument.presentationml.presentation' ||
    contentType === 'application/zip' ||
    contentType === 'application/x-zip-compressed'
  ) {
    if (!hasZipSignature(buffer)) {
      throw new HttpError(400, 'INVALID_FILE_TYPE', 'The file is not a valid ZIP-based document');
    }
    return;
  }

  if (contentType === 'image/jpeg') {
    if (!(buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff)) {
      throw new HttpError(400, 'INVALID_FILE_TYPE', 'The file is not a valid JPEG image');
    }
    return;
  }

  if (contentType === 'image/png') {
    const signature = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
    if (
      buffer.length < signature.length ||
      signature.some((byte, index) => buffer[index] !== byte)
    ) {
      throw new HttpError(400, 'INVALID_FILE_TYPE', 'The file is not a valid PNG image');
    }
    return;
  }

  if (contentType === 'image/webp') {
    if (
      buffer.length < 12 ||
      buffer.toString('ascii', 0, 4) !== 'RIFF' ||
      buffer.toString('ascii', 8, 12) !== 'WEBP'
    ) {
      throw new HttpError(400, 'INVALID_FILE_TYPE', 'The file is not a valid WebP image');
    }
  }
}

function sanitizeFileName(value: string): string {
  const base = path.basename(value).replace(/[^a-zA-Z0-9._-]+/g, '_');
  const trimmed = base.replace(/^_+|_+$/g, '').slice(0, 120);
  return trimmed || 'fichier';
}

async function canReadMaterial(actor: Actor, material: MaterialBase): Promise<boolean> {
  switch (actor.role) {
    case 'DOYEN':
      return true;
    case 'CHEF_DE_DEPARTEMENT':
    case 'STAFF':
      return Boolean(actor.departmentId && actor.departmentId === material.departmentId);
    case 'TEACHER':
      return teacherTeaches(actor.id, material.courseId, material.groupId);
    case 'STUDENT': {
      if (!actor.groupId) {
        return false;
      }
      // Home-group resource: the student must be enrolled in the module.
      if (actor.groupId === material.groupId) {
        const enrolledCourseIds = await listEnrolledCourseIds(actor.groupId);
        return enrolledCourseIds.includes(material.courseId);
      }
      // Debt-group resource: an active debt for this exact course + group is
      // required.
      const debt = await findActiveDebtForCourseGroup(
        actor.id,
        material.courseId,
        material.groupId,
      );
      return Boolean(debt);
    }
    default:
      return false;
  }
}

async function assertCanRead(actor: Actor, material: MaterialBase): Promise<void> {
  if (!(await canReadMaterial(actor, material))) {
    throw new HttpError(403, 'FORBIDDEN', 'Vous ne pouvez pas accéder à ce support de cours.');
  }
}

function withVersions(
  materials: MaterialBase[],
  versions: Awaited<ReturnType<typeof listVersionsForMaterials>>,
): MaterialWithVersions[] {
  const byMaterial = new Map<string, typeof versions>();
  for (const version of versions) {
    const list = byMaterial.get(version.materialId) ?? [];
    list.push(version);
    byMaterial.set(version.materialId, list);
  }

  return materials.map((materialEntry) => ({
    ...materialEntry,
    versions: byMaterial.get(materialEntry.id) ?? [],
  }));
}

export async function getMaterials(
  actor: Actor,
  filters: ListMaterialsQuery,
): Promise<MaterialWithVersions[]> {
  let materials: MaterialBase[];

  if (actor.role === 'STUDENT') {
    if (!actor.groupId) {
      throw new HttpError(
        409,
        'NO_GROUP_ASSIGNED',
        'Votre groupe académique n’est pas encore renseigné. Contactez l’administration.',
      );
    }
    const [homeCourseIds, debts] = await Promise.all([
      listEnrolledCourseIds(actor.groupId),
      listDebtsForStudent(actor.id),
    ]);
    const pairs = [
      ...homeCourseIds.map((courseId) => ({ courseId, groupId: actor.groupId! })),
      ...debts.map((debt) => ({ courseId: debt.courseId, groupId: debt.groupId })),
    ];
    materials = await listMaterials({
      courseId: filters.courseId,
      pairs,
      category: filters.category,
    });
  } else if (actor.role === 'TEACHER') {
    const pairs = await listTeacherTeachingPairs(actor.id);
    const allowedPairs = new Set(pairs.map((pair) => `${pair.courseId}:${pair.groupId}`));
    const candidates = await listMaterials({
      groupId: filters.groupId,
      courseId: filters.courseId,
      category: filters.category,
    });
    materials = candidates.filter((entry) =>
      allowedPairs.has(`${entry.courseId}:${entry.groupId}`),
    );
  } else if (actor.role === 'CHEF_DE_DEPARTEMENT') {
    if (!actor.departmentId) {
      throw new HttpError(403, 'FORBIDDEN', 'You are not assigned to a department');
    }
    materials = await listMaterials({
      departmentId: actor.departmentId,
      groupId: filters.groupId,
      courseId: filters.courseId,
      category: filters.category,
    });
  } else if (actor.role === 'DOYEN') {
    materials = await listMaterials({
      groupId: filters.groupId,
      courseId: filters.courseId,
      category: filters.category,
    });
  } else {
    if (!actor.departmentId) {
      throw new HttpError(403, 'FORBIDDEN', 'You are not assigned to a department');
    }
    materials = await listMaterials({
      departmentId: actor.departmentId,
      groupId: filters.groupId,
      courseId: filters.courseId,
      category: filters.category,
    });
  }

  const versions = await listVersionsForMaterials(materials.map((entry) => entry.id));
  return withVersions(materials, versions);
}

export async function getTeachablePairs(actor: Actor) {
  if (actor.role !== 'TEACHER') {
    throw new HttpError(403, 'FORBIDDEN', 'Only teachers can publish course materials');
  }
  return listTeacherTeachingPairs(actor.id);
}

export async function createMaterial(
  actor: Actor,
  input: CreateMaterialInput,
): Promise<MaterialWithVersions> {
  if (actor.role !== 'TEACHER') {
    throw new HttpError(403, 'FORBIDDEN', 'Only teachers can publish course materials');
  }

  const [courseEntry, group] = await Promise.all([
    findCourseById(input.courseId),
    findGroupById(input.groupId),
  ]);

  if (!courseEntry) {
    throw new HttpError(400, 'INVALID_COURSE', 'The selected course does not exist');
  }
  if (!group) {
    throw new HttpError(400, 'INVALID_GROUP', 'The selected group does not exist');
  }
  if (group.departmentId !== courseEntry.departmentId) {
    throw new HttpError(
      400,
      'GROUP_DEPARTMENT_MISMATCH',
      'The selected group does not belong to the course department',
    );
  }
  if (!(await teacherTeaches(actor.id, input.courseId, input.groupId))) {
    throw new HttpError(403, 'FORBIDDEN', 'You do not teach this course to this group');
  }

  const created = await createMaterialRecord({
    courseId: input.courseId,
    groupId: input.groupId,
    title: input.title,
    description: input.description,
    category: input.category,
    createdById: actor.id,
  });

  if (!created) {
    throw new Error('Created material could not be read');
  }

  const materialEntry = await findMaterialById(created.id);
  if (!materialEntry) {
    throw new Error('Created material could not be read');
  }

  return { ...materialEntry, versions: [] };
}

export async function uploadMaterialVersion(
  actor: Actor,
  materialId: string,
  fileName: string,
  declaredContentType: string,
  body: Buffer,
) {
  if (actor.role !== 'TEACHER') {
    throw new HttpError(403, 'FORBIDDEN', 'Only teachers can publish course materials');
  }

  const materialEntry = await findMaterialById(materialId);
  if (!materialEntry) {
    throw new HttpError(404, 'MATERIAL_NOT_FOUND', 'Course material not found');
  }
  if (!(await teacherTeaches(actor.id, materialEntry.courseId, materialEntry.groupId))) {
    throw new HttpError(403, 'FORBIDDEN', 'You do not teach this course to this group');
  }

  if (body.length === 0) {
    throw new HttpError(400, 'INVALID_FILE', 'The uploaded file is empty');
  }
  if (body.length > MAX_MATERIAL_BYTES) {
    throw new HttpError(413, 'FILE_TOO_LARGE', 'Course materials must be 15 MB or smaller');
  }

  const contentType = normalizeContentType(declaredContentType);
  if (!ALLOWED_CONTENT_TYPES.has(contentType)) {
    throw new HttpError(
      400,
      'INVALID_FILE_TYPE',
      'Allowed file types are PDF, DOCX, PPTX, ZIP, images and text',
    );
  }
  assertFileSignature(body, contentType);

  const version = await nextVersionNumber(materialId);
  const safeName = sanitizeFileName(fileName);
  const objectKey = `materials/${materialEntry.courseId}/${materialEntry.id}/v${version}/${safeName}`;

  await s3.send(
    new PutObjectCommand({
      Bucket: UPLOADS_BUCKET,
      Key: objectKey,
      Body: body,
      ContentType: contentType,
    }),
  );

  try {
    return await createVersionRecord({
      materialId,
      version,
      objectKey,
      fileName: fileName.slice(0, 200),
      contentType,
      size: body.length,
      uploadedById: actor.id,
    });
  } catch (error) {
    await s3
      .send(new DeleteObjectCommand({ Bucket: UPLOADS_BUCKET, Key: objectKey }))
      .catch(() => undefined);

    if (isUniqueViolation(error)) {
      throw new HttpError(
        409,
        'VERSION_CONFLICT',
        'Another version was uploaded at the same time. Please try again.',
      );
    }
    throw error;
  }
}

export async function getMaterialVersions(actor: Actor, materialId: string) {
  const materialEntry = await findMaterialById(materialId);
  if (!materialEntry) {
    throw new HttpError(404, 'MATERIAL_NOT_FOUND', 'Course material not found');
  }
  await assertCanRead(actor, materialEntry);

  return listVersions(materialId);
}

export async function downloadMaterialVersion(actor: Actor, materialId: string, version: number) {
  const materialEntry = await findMaterialById(materialId);
  if (!materialEntry) {
    throw new HttpError(404, 'MATERIAL_NOT_FOUND', 'Course material not found');
  }
  await assertCanRead(actor, materialEntry);

  const versionEntry = await findVersion(materialId, version);
  if (!versionEntry) {
    throw new HttpError(404, 'VERSION_NOT_FOUND', 'This version does not exist');
  }

  const object = await s3.send(
    new GetObjectCommand({ Bucket: UPLOADS_BUCKET, Key: versionEntry.objectKey }),
  );

  if (!object.Body) {
    throw new HttpError(404, 'VERSION_NOT_FOUND', 'This version has no stored file');
  }

  return {
    body: Buffer.from(await object.Body.transformToByteArray()),
    contentType: versionEntry.contentType,
    fileName: versionEntry.fileName,
  };
}
