import { GetObjectCommand } from '@aws-sdk/client-s3';
import { HttpError } from '../../shared/http-error.js';
import { s3, UPLOADS_BUCKET } from '../../shared/storage.js';
import { findProfileImage } from './profile.repository.js';

// Profile pictures are read-only by product rule. The seed assigns a fixed
// portrait URL; no user role may upload or replace it.
function avatarKey(userId: string): string {
  return `avatars/${userId}`;
}

export async function readAvatar(userId: string): Promise<{ body: Buffer; contentType: string }> {
  const image = await findProfileImage(userId);
  if (!image) {
    throw new HttpError(404, 'AVATAR_NOT_FOUND', 'No profile picture is available');
  }

  const object = await s3.send(
    new GetObjectCommand({ Bucket: UPLOADS_BUCKET, Key: avatarKey(userId) }),
  );

  if (!object.Body) {
    throw new HttpError(404, 'AVATAR_NOT_FOUND', 'No profile picture is available');
  }

  return {
    body: Buffer.from(await object.Body.transformToByteArray()),
    contentType: object.ContentType ?? 'application/octet-stream',
  };
}
