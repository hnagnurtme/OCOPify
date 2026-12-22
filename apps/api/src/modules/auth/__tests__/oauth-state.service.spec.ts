import { createHash } from 'node:crypto';

import { beforeEach, describe, expect, it, vi, type Mock } from 'vitest';

import { OAuthExchangeInvalidError, OAuthStateInvalidError } from '@/core/errors/index.js';
import type { RedisService } from '@/core/redis/index.js';
import { OAuthStateService, sanitizeRedirectPath } from '@/modules/auth/oauth-state.service.js';

describe('sanitizeRedirectPath', () => {
  it('accepts safe relative SPA paths', () => {
    expect(sanitizeRedirectPath('/')).toBe('/');
    expect(sanitizeRedirectPath('/vendor/apply?step=2')).toBe('/vendor/apply?step=2');
    expect(sanitizeRedirectPath(' /profile/password ')).toBe('/profile/password');
  });

  it('rejects open redirects, protocol-relative URLs, backslashes and control chars', () => {
    expect(sanitizeRedirectPath(undefined)).toBeNull();
    expect(sanitizeRedirectPath('')).toBeNull();
    expect(sanitizeRedirectPath('https://evil.test/steal')).toBeNull();
    expect(sanitizeRedirectPath('//evil.test/steal')).toBeNull();
    expect(sanitizeRedirectPath('/\\evil.test')).toBeNull();
    expect(sanitizeRedirectPath('/profile\r\nSet-Cookie: a=1')).toBeNull();
    expect(sanitizeRedirectPath(`/${'a'.repeat(300)}`)).toBeNull();
  });
});

describe('OAuthStateService', () => {
  let service: OAuthStateService;
  let mockRedis: { setWithTtl: Mock; getAndDelete: Mock };

  beforeEach(() => {
    mockRedis = {
      setWithTtl: vi.fn().mockResolvedValue(undefined),
      getAndDelete: vi.fn(),
    };
    service = new OAuthStateService(mockRedis as unknown as RedisService);
  });

  it('stores hashed state with PKCE verifier, nonce and sanitized redirectTo', async () => {
    const created = await service.createState('/profile/orders');

    expect(created.state.length).toBeGreaterThanOrEqual(32);
    expect(created.stateHash).toBe(createHash('sha256').update(created.state).digest('hex'));
    expect(created.codeChallenge.length).toBeGreaterThanOrEqual(32);
    expect(mockRedis.setWithTtl).toHaveBeenCalledWith(
      `auth:oauth:state:${created.stateHash}`,
      expect.stringContaining('"/profile/orders"'),
      600,
    );
  });

  it('stores the app redirect URI alongside the state', async () => {
    const created = await service.createState(undefined, 'ocopify://login');

    expect(mockRedis.setWithTtl).toHaveBeenCalledWith(
      `auth:oauth:state:${created.stateHash}`,
      expect.stringContaining('"appRedirectUri":"ocopify://login"'),
      600,
    );
  });

  it('consumes state atomically when cookie state hash matches', async () => {
    const state = 'valid-random-state-value-1234567890';
    const stateHash = createHash('sha256').update(state).digest('hex');
    mockRedis.getAndDelete.mockResolvedValue(
      JSON.stringify({
        codeVerifier: 'v'.repeat(43),
        nonce: 'n'.repeat(24),
        redirectTo: '/vendor',
      }),
    );

    const consumed = await service.consumeState(state, stateHash);

    expect(mockRedis.getAndDelete).toHaveBeenCalledWith(`auth:oauth:state:${stateHash}`);
    expect(consumed).toEqual({
      codeVerifier: 'v'.repeat(43),
      nonce: 'n'.repeat(24),
      redirectTo: '/vendor',
      appRedirectUri: null,
    });
  });

  it('rejects callback when state cookie does not match (Login CSRF defense)', async () => {
    await expect(service.consumeState('some-state', 'wrong-cookie-hash')).rejects.toThrow(
      OAuthStateInvalidError,
    );
    expect(mockRedis.getAndDelete).not.toHaveBeenCalled();
  });

  it('rejects expired or replayed state', async () => {
    const state = 'expired-state-value';
    const stateHash = createHash('sha256').update(state).digest('hex');
    mockRedis.getAndDelete.mockResolvedValue(null);

    await expect(service.consumeState(state, stateHash)).rejects.toThrow(OAuthStateInvalidError);
  });

  it('creates and atomically consumes one-time exchange codes', async () => {
    const userId = 'a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11';
    const code = await service.createExchangeCode({ userId, redirectTo: '/checkout' });
    const codeHash = createHash('sha256').update(code).digest('hex');

    expect(mockRedis.setWithTtl).toHaveBeenCalledWith(
      `auth:oauth:exchange:${codeHash}`,
      JSON.stringify({ userId, redirectTo: '/checkout' }),
      60,
    );

    mockRedis.getAndDelete.mockResolvedValueOnce(
      JSON.stringify({ userId, redirectTo: '/checkout' }),
    );
    mockRedis.getAndDelete.mockResolvedValueOnce(null);

    await expect(service.consumeExchangeCode(code)).resolves.toEqual({
      userId,
      redirectTo: '/checkout',
    });
    await expect(service.consumeExchangeCode(code)).rejects.toThrow(OAuthExchangeInvalidError);
  });
});
