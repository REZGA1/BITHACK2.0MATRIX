import type { NextFunction, Request, Response } from 'express';
import { saveAvatar, readAvatar } from './profile.service.js';

export async function postAvatar(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const session = req.authSession;
    if (!session) {
      res.status(401).json({
        success: false,
        error: { code: 'UNAUTHORIZED', message: 'Authentication required' },
      });
      return;
    }

    // express.raw only parses the allowed image content types.
    const body = Buffer.isBuffer(req.body) ? req.body : Buffer.alloc(0);
    const user = await saveAvatar(session.user.id, body);

    res.status(200).json({ success: true, data: { user } });
  } catch (error) {
    next(error);
  }
}

export async function getAvatar(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const session = req.authSession;
    if (!session) {
      res.status(401).json({
        success: false,
        error: { code: 'UNAUTHORIZED', message: 'Authentication required' },
      });
      return;
    }

    const avatar = await readAvatar(session.user.id);
    res.setHeader('Content-Type', avatar.contentType);
    res.setHeader('Cache-Control', 'private, max-age=300');
    res.status(200).send(avatar.body);
  } catch (error) {
    next(error);
  }
}
