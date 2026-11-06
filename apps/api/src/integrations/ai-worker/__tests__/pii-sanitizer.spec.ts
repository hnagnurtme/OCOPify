import { describe, expect, it } from 'vitest';

import { sanitizePiiPayload, sanitizePiiString } from '@/integrations/ai-worker/pii-sanitizer.js';

describe('PII Sanitizer', () => {
  it('redacts 12-digit CCCD and 10-digit Tax IDs', () => {
    const input = 'CCCD cua toi la 048099001234 va MST la 0101234567';
    const output = sanitizePiiString(input);
    expect(output).toContain('[REDACTED_CCCD]');
    expect(output).toContain('[REDACTED_TAX_ID]');
    expect(output).not.toContain('048099001234');
    expect(output).not.toContain('0101234567');
  });

  it('redacts Vietnamese phone numbers and emails', () => {
    const input = 'Lien he qua 0912345678 hoac test.ocop@gmail.com';
    const output = sanitizePiiString(input);
    expect(output).toContain('[REDACTED_PHONE]');
    expect(output).toContain('[REDACTED_EMAIL]');
    expect(output).not.toContain('0912345678');
    expect(output).not.toContain('test.ocop@gmail.com');
  });

  it('recursively sanitizes nested objects and hides sensitive keys', () => {
    const payload = {
      user: {
        name: 'Nguyen Van A',
        legalRepCccd: '048099001234',
        contact: 'Goi toi 0987654321',
      },
      password: 'my-super-secret-password',
    };
    const sanitized = sanitizePiiPayload(payload);
    expect(sanitized.user.name).toBe('Nguyen Van A');
    expect(sanitized.user.legalRepCccd).toBe('[REDACTED_SENSITIVE]');
    expect(sanitized.user.contact).toContain('[REDACTED_PHONE]');
    expect(sanitized.password).toBe('[REDACTED_SENSITIVE]');
  });
});
