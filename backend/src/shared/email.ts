import { env } from './env.js';

export function isEmailConfigured(): boolean {
  return Boolean(env.RESEND_API_KEY && env.EMAIL_FROM);
}

// Minimal Resend delivery. The channel is optional: when no key is configured
// the application keeps working with in-app notifications only.
export async function sendEmail(input: {
  to: string;
  subject: string;
  text: string;
}): Promise<boolean> {
  if (!isEmailConfigured()) {
    return false;
  }

  try {
    const response = await fetch(env.RESEND_API_URL, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${env.RESEND_API_KEY}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: env.EMAIL_FROM,
        to: [input.to],
        subject: input.subject,
        text: input.text,
      }),
    });

    if (!response.ok) {
      const body = await response.text().catch(() => '');
      console.warn(
        `E-mail delivery failed for ${input.to} (${response.status}): ${body.slice(0, 200)}`,
      );
      return false;
    }

    console.info(`E-mail sent to ${input.to}`);
    return true;
  } catch (error) {
    console.warn(
      `E-mail delivery failed for ${input.to}:`,
      error instanceof Error ? error.message : error,
    );
    return false;
  }
}
