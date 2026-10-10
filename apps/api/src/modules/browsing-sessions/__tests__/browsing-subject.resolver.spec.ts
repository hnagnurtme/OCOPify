import { randomUUID } from 'node:crypto';

import type { Request } from 'express';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { AppConfig } from '@/config/index.js';
import type { AccessTokenPayload, AccessTokenService } from '@/core/auth/access-token.service.js';
import { UnauthenticatedError } from '@/core/errors/index.js';
import type { BrowsingSessionsService } from '@/modules/browsing-sessions/browsing-sessions.service.js';
import { BrowsingSubjectResolver } from '@/modules/browsing-sessions/browsing-subject.resolver.js';

describe('BrowsingSubjectResolver (Unit)', () => {
  let resolver: BrowsingSubjectResolver;
  let mockAccessTokens: Partial<AccessTokenService>;
  let mockSessionsService: Partial<BrowsingSessionsService>;
  let mockConfig: Partial<AppConfig>;

  beforeEach(() => {
    mockAccessTokens = {
      verify: vi.fn(),
    };

    mockSessionsService = {
      findActiveSession: vi.fn(),
    };

    mockConfig = {
      cookie: {
        domain: undefined,
        secure: false,
        csrfName: 'csrf_token',
        browsingSessionName: 'visitor_session',
      },
    };

    resolver = new BrowsingSubjectResolver(
      mockAccessTokens as AccessTokenService,
      mockSessionsService as BrowsingSessionsService,
      mockConfig as AppConfig,
    );
  });

  it('resolves USER subject when valid Bearer token is provided', async () => {
    const userId = randomUUID();
    const payload: AccessTokenPayload = {
      sub: userId,
      email: 'user@example.test',
      role: 'CUSTOMER',
      jti: randomUUID(),
    };
    vi.mocked(mockAccessTokens.verify!).mockResolvedValue(payload);

    const req = {
      headers: { authorization: 'Bearer valid-token' },
      cookies: {},
    } as unknown as Request;

    const subject = await resolver.resolve(req);

    expect(subject).toEqual({ type: 'USER', userId });
    expect(mockAccessTokens.verify).toHaveBeenCalledWith('valid-token');
    expect(mockSessionsService.findActiveSession).not.toHaveBeenCalled();
  });

  it('throws UnauthenticatedError (401) when Bearer token is invalid or expired', async () => {
    vi.mocked(mockAccessTokens.verify!).mockResolvedValue(undefined);

    const req = {
      headers: { authorization: 'Bearer expired-or-invalid-token' },
      cookies: { visitor_session: 'some-cookie' },
    } as unknown as Request;

    await expect(resolver.resolve(req)).rejects.toThrow(UnauthenticatedError);
    expect(mockSessionsService.findActiveSession).not.toHaveBeenCalled();
  });

  it('resolves USER subject with case-insensitive scheme and multiple spaces (RFC 9110 §11.1)', async () => {
    const userId = randomUUID();
    const payload: AccessTokenPayload = {
      sub: userId,
      email: 'user@example.test',
      role: 'CUSTOMER',
      jti: randomUUID(),
    };
    vi.mocked(mockAccessTokens.verify!).mockResolvedValue(payload);

    const validCaseAndSpaceHeaders = [
      'bearer valid-token',
      'BEARER valid-token',
      'Bearer   valid-token',
      '  bearer   valid-token  ',
    ];

    for (const authorization of validCaseAndSpaceHeaders) {
      const req = {
        headers: { authorization },
        cookies: {},
      } as unknown as Request;

      const subject = await resolver.resolve(req);
      expect(subject).toEqual({ type: 'USER', userId });
      expect(mockAccessTokens.verify).toHaveBeenCalledWith('valid-token');
    }
  });

  it('throws UnauthenticatedError (401) when Authorization header is malformed or lacks token', async () => {
    const malformedHeaders = [
      'Bearer',
      'Bearer ',
      'Bearer    ',
      'bearer',
      'bearer ',
      'bearer    ',
      'Basic dXNlcjpwYXNz',
      'invalid-format',
      '',
    ];

    for (const authorization of malformedHeaders) {
      const req = {
        headers: { authorization },
        cookies: { visitor_session: 'some-cookie' },
      } as unknown as Request;

      await expect(resolver.resolve(req)).rejects.toThrow(UnauthenticatedError);
      expect(mockSessionsService.findActiveSession).not.toHaveBeenCalled();
    }
  });

  it('resolves VISITOR subject when no Bearer is provided and visitor cookie is active', async () => {
    const sessionId = randomUUID();
    const rawToken = 'a'.repeat(64);
    vi.mocked(mockSessionsService.findActiveSession!).mockResolvedValue({
      id: sessionId,
      tokenHash: 'hash',
      createdAt: new Date(),
      expiresAt: new Date(Date.now() + 10000),
      revokedAt: null,
      updatedAt: new Date(),
    });

    const req = {
      headers: {},
      cookies: { visitor_session: rawToken },
    } as unknown as Request;

    const subject = await resolver.resolve(req);

    expect(subject).toEqual({
      type: 'VISITOR',
      sessionId,
      rawToken,
    });
    expect(mockSessionsService.findActiveSession).toHaveBeenCalledWith(rawToken);
  });

  it('resolves ANONYMOUS subject when no Bearer and no cookies are provided', async () => {
    const req = {
      headers: {},
      cookies: {},
    } as unknown as Request;

    const subject = await resolver.resolve(req);

    expect(subject).toEqual({ type: 'ANONYMOUS' });
    expect(mockSessionsService.findActiveSession).not.toHaveBeenCalled();
  });

  it('resolves ANONYMOUS subject when visitor cookie is expired or revoked', async () => {
    vi.mocked(mockSessionsService.findActiveSession!).mockResolvedValue(null);

    const req = {
      headers: {},
      cookies: { visitor_session: 'stale-or-revoked-token' },
    } as unknown as Request;

    const subject = await resolver.resolve(req);

    expect(subject).toEqual({ type: 'ANONYMOUS' });
    expect(mockSessionsService.findActiveSession).toHaveBeenCalledWith('stale-or-revoked-token');
  });
});
