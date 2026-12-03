import type { NextFunction, Request, Response } from 'express';
import { HttpError } from './http-error.js';

// Centralized error handler for application routes.
// Never leak internal error details to API clients.
export function errorHandler(
  err: unknown,
  _req: Request,
  res: Response,
  _next: NextFunction,
): void {
  if (res.headersSent) {
    return;
  }

  if (err instanceof HttpError) {
    res.status(err.status).json({
      success: false,
      error: { code: err.code, message: err.message },
    });
    return;
  }

  // Body-parser rejects oversized raw request bodies with a 413 error.
  if (typeof err === 'object' && err !== null && 'type' in err && err.type === 'entity.too.large') {
    res.status(413).json({
      success: false,
      error: { code: 'FILE_TOO_LARGE', message: 'The uploaded file is too large' },
    });
    return;
  }

  // Log only unexpected server errors, not expected client errors.
  console.error(err);

  res.status(500).json({
    success: false,
    error: { code: 'INTERNAL_ERROR', message: 'Something went wrong' },
  });
}
