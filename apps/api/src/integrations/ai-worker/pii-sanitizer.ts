const CCCD_REGEX = /\b\d{9}\b|\b\d{12}\b/g;
const TAX_ID_REGEX = /\b\d{10}(-\d{3})?\b/g;
const VN_PHONE_REGEX = /(?:\+84|0)(?:3[2-9]|5[6|8|9]|7[0|6-9]|8[1-9]|9[0-9])\d{7}\b/g;
const EMAIL_REGEX = /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g;

/**
 * Sanitizes a string by replacing potential PII tokens with redacted placeholders.
 */
export function sanitizePiiString(text: string): string {
  if (!text) return text;
  return text
    .replace(EMAIL_REGEX, '[REDACTED_EMAIL]')
    .replace(VN_PHONE_REGEX, '[REDACTED_PHONE]')
    .replace(TAX_ID_REGEX, '[REDACTED_TAX_ID]')
    .replace(CCCD_REGEX, '[REDACTED_CCCD]');
}

/**
 * Recursively traverses and sanitizes any string fields within an object or array.
 */
export function sanitizePiiPayload<T>(payload: T): T {
  if (payload === null || payload === undefined) {
    return payload;
  }

  if (typeof payload === 'string') {
    return sanitizePiiString(payload) as unknown as T;
  }

  if (Array.isArray(payload)) {
    return payload.map((item: unknown) => sanitizePiiPayload(item)) as unknown as T;
  }

  if (typeof payload === 'object') {
    const rawObj = payload as Record<string, unknown>;
    const result: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(rawObj)) {
      if (
        key === 'password' ||
        key === 'passwordHash' ||
        key === 'token' ||
        key === 'secret' ||
        key === 'legalRepCccd'
      ) {
        result[key] = '[REDACTED_SENSITIVE]';
      } else {
        result[key] = sanitizePiiPayload(value);
      }
    }
    return result as unknown as T;
  }

  return payload;
}
