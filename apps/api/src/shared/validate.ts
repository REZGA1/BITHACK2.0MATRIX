import type { z } from 'zod';
import { HttpError } from './http-error.js';

export function parse<T>(schema: z.ZodType<T>, value: unknown): T {
  const result = schema.safeParse(value);

  if (!result.success) {
    const message = result.error.issues[0]?.message ?? 'The request is invalid';
    throw new HttpError(400, 'VALIDATION_ERROR', message);
  }

  return result.data;
}
