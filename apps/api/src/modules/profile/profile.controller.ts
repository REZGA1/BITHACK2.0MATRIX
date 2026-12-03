import type { NextFunction, Request, Response } from 'express';
import { getAuthSession } from '../auth/auth.middleware.js';
import { readAvatar, saveAvatar } from './profile.service.js';

export async function postAvatar(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    // express.raw only parses the allowed image content types.
    const body = Buffer.isBuffer(req.body) ? req.body : Buffer.alloc(0);
    const user = await saveAvatar(getAuthSession(req).user.id, body);

    res.status(200).json({ success: true, data: { user } });
  } catch (error) {
    next(error);
  }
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
