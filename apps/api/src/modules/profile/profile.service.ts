import { GetObjectCommand, PutObjectCommand } from '@aws-sdk/client-s3';
import { HttpError } from '../../shared/http-error.js';
import { s3, UPLOADS_BUCKET } from '../../shared/storage.js';
import { findProfileById, updateProfileImage } from './profile.repository.js';

export const MAX_AVATAR_BYTES = 2 * 1024 * 1024;

const ALLOWED_TYPES = ['image/jpeg', 'image/png', 'image/webp'] as const;
type AllowedType = (typeof ALLOWED_TYPES)[number];

function detectImageType(buffer: Buffer): AllowedType | null {
  if (buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return 'image/jpeg';
  }
  if (
    buffer.length >= 8 &&
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47
  ) {
    return 'image/png';
  }
  if (
    buffer.length >= 12 &&
    buffer.toString('ascii', 0, 4) === 'RIFF' &&
    buffer.toString('ascii', 8, 12) === 'WEBP'
  ) {
    return 'image/webp';
  }
  return null;
}

// One predictable key per user, so replacing the picture overwrites the old
// object instead of leaving unused files in the bucket.
export function avatarKey(userId: string): string {
  return `avatars/${userId}`;
}

export type Profile = {
  id: string;
  name: string;
  email: string;
  image: string | null;
};

export async function saveAvatar(userId: string, body: Buffer): Promise<Profile> {
  if (body.length === 0) {
    throw new HttpError(400, 'INVALID_FILE', 'The uploaded file is empty');
  }
  if (body.length > MAX_AVATAR_BYTES) {
    throw new HttpError(413, 'FILE_TOO_LARGE', 'Profile pictures must be 2 MB or smaller');
  }

  const contentType = detectImageType(body);
  if (!contentType) {
    throw new HttpError(400, 'INVALID_FILE_TYPE', 'Only JPEG, PNG or WebP images are allowed');
  }

  await s3.send(
    new PutObjectCommand({
      Bucket: UPLOADS_BUCKET,
      Key: avatarKey(userId),
      Body: body,
      ContentType: contentType,
    }),
  );

  // Cache-busting version so the browser shows the new picture immediately.
  const image = `/api/profile/avatar?v=${Date.now()}`;
  const updated = await updateProfileImage(userId, image);
  if (!updated) {
    throw new HttpError(404, 'USER_NOT_FOUND', 'User not found');
  }

  return updated;
}

export async function readAvatar(userId: string): Promise<{ body: Buffer; contentType: string }> {
  const profile = await findProfileById(userId);
  if (!profile?.image) {
    throw new HttpError(404, 'AVATAR_NOT_FOUND', 'No profile picture has been uploaded');
  }

  const object = await s3.send(
    new GetObjectCommand({
      Bucket: UPLOADS_BUCKET,
      Key: avatarKey(userId),
    }),
  );

  if (!object.Body) {
    throw new HttpError(404, 'AVATAR_NOT_FOUND', 'No profile picture has been uploaded');
  }

  return {
    body: Buffer.from(await object.Body.transformToByteArray()),
    contentType: object.ContentType ?? 'application/octet-stream',
  };
}
