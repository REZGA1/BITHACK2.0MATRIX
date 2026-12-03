import type { Request, Response } from 'express';

// Returns the signed-in user for the current session.
// requireSession has already verified the session before this runs.
export function getMe(req: Request, res: Response): void {
  const session = req.authSession;
  if (!session) {
    res.status(401).json({
      success: false,
      error: { code: 'UNAUTHORIZED', message: 'Authentication required' },
    });
    return;
  }

  res.status(200).json({
    success: true,
    data: {
      user: {
        id: session.user.id,
        email: session.user.email,
        name: session.user.name,
        image: session.user.image ?? null,
      },
      expiresAt: session.session.expiresAt,
    },
  });
}
