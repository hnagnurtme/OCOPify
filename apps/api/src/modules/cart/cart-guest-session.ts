import { ZodValidationException } from 'nestjs-zod';
import { z } from 'zod';

export interface CartGuestIdentity {
  headerSessionId?: string;
  cookieToken?: string;
}

const headerSchema = z.object({ 'X-Session-Id': z.string().uuid() });

export function parseCartGuestIdentity(
  sessionId: string | undefined,
  cookieToken: string | undefined,
): CartGuestIdentity {
  if (sessionId !== undefined) {
    const result = headerSchema.safeParse({ 'X-Session-Id': sessionId });
    if (!result.success) throw new ZodValidationException(result.error);
    return { headerSessionId: result.data['X-Session-Id'].toLowerCase() };
  }
  return cookieToken ? { cookieToken } : {};
}
