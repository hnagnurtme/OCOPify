import { describe, expect, it } from 'vitest';

import { AppConfig } from '@/config/app.config.js';
import { envSchema } from '@/config/env.schema.js';

const base = {
  DATABASE_URL: 'postgres://app:app@localhost:5432/db',
  MIGRATION_DATABASE_URL: 'postgres://owner:owner@localhost:5432/db',
  REDIS_URL: 'redis://localhost:6379',
  JWT_ACCESS_SECRET: 'a'.repeat(32),
  JWT_REFRESH_SECRET: 'b'.repeat(32),
  INTERNAL_HMAC_SECRET: 'c'.repeat(32),
};

function configWith(overrides: Record<string, string>): AppConfig {
  return new AppConfig(envSchema.parse({ ...base, ...overrides }));
}

describe('AppConfig.paymentWebhookUrl', () => {
  it('points at the API host, not the web host', () => {
    const config = configWith({
      WEB_ORIGIN: 'https://shop.test',
      API_PUBLIC_URL: 'https://api.shop.test',
    });

    expect(config.paymentWebhookUrl('ZALOPAY')).toBe(
      'https://api.shop.test/api/v1/webhooks/payments/zalopay',
    );
  });

  it('tolerates a trailing slash in API_PUBLIC_URL', () => {
    expect(
      configWith({ API_PUBLIC_URL: 'https://api.shop.test/' }).paymentWebhookUrl('PAYOS'),
    ).toBe('https://api.shop.test/api/v1/webhooks/payments/payos');
  });

  it('falls back to the local API port when API_PUBLIC_URL is blank', () => {
    expect(configWith({ API_PUBLIC_URL: '', PORT: '3100' }).paymentWebhookUrl('VNPAY')).toBe(
      'http://localhost:3100/api/v1/webhooks/payments/vnpay',
    );
  });
});
