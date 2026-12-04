import type { NextFunction, Request, Response } from 'express';
import { HttpError } from '../../shared/http-error.js';
import { getAuthSession } from '../auth/auth.middleware.js';
import { readAvatar } from './profile.service.js';

// Avatars are fixed by the administration/seed. Every role receives the same
// server-side refusal, regardless of what the client sends.
export async function postAvatar(_req: Request, _res: Response, next: NextFunction): Promise<void> {
  next(
    new HttpError(
      403,
      'AVATAR_READ_ONLY',
      'Profile pictures are managed by the administration and cannot be changed.',
    ),
  );
}

export async function getAvatar(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const avatar = await readAvatar(getAuthSession(req).user.id);
    res.setHeader('Content-Type', avatar.contentType);
    res.setHeader('Cache-Control', 'private, max-age=300');
    res.status(200).send(avatar.body);
  } catch (error) {
    next(error);
  }
}
