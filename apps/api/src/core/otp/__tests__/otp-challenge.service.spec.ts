import { beforeEach, describe, expect, it } from 'vitest';

import { InvalidOtpError, OtpCooldownActiveError } from '@/core/errors/app.error.js';
import { OtpChallengeService, otpChannelFor } from '@/core/otp/otp-challenge.service.js';
import type { RedisService } from '@/core/redis/index.js';

/** A Map-backed stand-in for the six `RedisService` calls the challenge service uses. */
class FakeRedis {
  readonly store = new Map<string, string>();
  readonly ttls = new Map<string, number>();

  get(key: string): Promise<string | null> {
    return Promise.resolve(this.store.get(key) ?? null);
  }
  setWithTtl(key: string, value: string, ttl: number): Promise<void> {
    this.store.set(key, value);
    this.ttls.set(key, ttl);
    return Promise.resolve();
  }
  exists(key: string): Promise<boolean> {
    return Promise.resolve(this.store.has(key));
  }
  delete(key: string): Promise<void> {
    this.store.delete(key);
    return Promise.resolve();
  }
  increment(key: string): Promise<number> {
    const next = Number(this.store.get(key) ?? '0') + 1;
    this.store.set(key, String(next));
    return Promise.resolve(next);
  }
  expire(key: string, ttl: number): Promise<void> {
    this.ttls.set(key, ttl);
    return Promise.resolve();
  }
  ttl(key: string): Promise<number> {
    return Promise.resolve(this.ttls.get(key) ?? -2);
  }
}

describe('OtpChallengeService', () => {
  let service: OtpChallengeService;
  const bank = otpChannelFor('vendor-bank-change');
  const email = otpChannelFor('email-activation');

  beforeEach(() => {
    service = new OtpChallengeService(new FakeRedis() as unknown as RedisService);
  });

  it('issues a six-digit code with a 300 s expiry and 60 s resend window', async () => {
    const issued = await service.issue(bank, 'req-1');
    expect(issued.code).toMatch(/^\d{6}$/);
    expect(issued.otpExpiresAt.getTime() - Date.now()).toBeGreaterThan(299_000);
    expect(issued.resendAvailableAt.getTime() - Date.now()).toBeLessThanOrEqual(60_000);
  });

  it('does not let one purpose see the code of another for the same subject', async () => {
    const issued = await service.issue(bank, 'same-subject');
    await expect(service.verify(email, 'same-subject', issued.code)).rejects.toBeInstanceOf(
      InvalidOtpError,
    );
    await expect(service.verify(bank, 'same-subject', issued.code)).resolves.toBeUndefined();
  });

  it('consumes the code on success', async () => {
    const { code } = await service.issue(bank, 'req-2');
    await service.verify(bank, 'req-2', code);
    await expect(service.verify(bank, 'req-2', code)).rejects.toBeInstanceOf(InvalidOtpError);
  });

  it('refuses a second issue inside the cooldown and reports the seconds left', async () => {
    await service.issue(bank, 'req-3');
    await expect(service.issue(bank, 'req-3')).rejects.toMatchObject({
      constructor: OtpCooldownActiveError,
      details: { secondsRemaining: 60 },
    });
  });

  it('rejects the sixth attempt even when the code is right', async () => {
    const { code } = await service.issue(bank, 'req-4');
    for (let i = 0; i < 5; i += 1) {
      await expect(service.verify(bank, 'req-4', '000000')).rejects.toBeInstanceOf(InvalidOtpError);
    }
    await expect(service.verify(bank, 'req-4', code)).rejects.toThrow(/too many/i);
    await expect(service.verify(bank, 'req-4', code)).rejects.toBeInstanceOf(InvalidOtpError);
  });

  it('revoke invalidates the code and clears the cooldown', async () => {
    const { code } = await service.issue(bank, 'req-5');
    await service.revoke(bank, 'req-5');
    await expect(service.verify(bank, 'req-5', code)).rejects.toBeInstanceOf(InvalidOtpError);
    await expect(service.assertCanIssue(bank, 'req-5')).resolves.toBeUndefined();
  });

  it('keeps the legacy auth keys when a channel names them', async () => {
    const redis = new FakeRedis();
    const legacy = new OtpChallengeService(redis as unknown as RedisService);
    await legacy.issue(
      { codePrefix: 'auth:email-otp:', cooldownPrefix: 'auth:email-otp-cooldown:' },
      'a@b.c',
    );
    expect([...redis.store.keys()].every((k) => k.startsWith('auth:email-otp'))).toBe(true);
  });
});
