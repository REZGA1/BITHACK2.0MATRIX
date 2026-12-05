import { z } from 'zod';

// `null` clears a previously saved address; `undefined` leaves it unchanged.
const optionalEmail = z.preprocess((value) => {
  if (typeof value !== 'string') {
    return value;
  }
  const trimmed = value.trim();
  return trimmed === '' ? null : trimmed;
}, z.string().max(254, 'L’adresse e-mail est trop longue.').email('Adresse e-mail invalide.').nullable().optional());

export const updateNotificationPreferencesSchema = z.object({
  emailEnabled: z.boolean(),
  email: optionalEmail,
});

export type UpdateNotificationPreferencesInput = z.infer<
  typeof updateNotificationPreferencesSchema
>;
