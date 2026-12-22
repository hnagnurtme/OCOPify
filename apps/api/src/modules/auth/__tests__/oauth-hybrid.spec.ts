import { beforeEach, describe, expect, it, vi, type Mock } from 'vitest';

import type { ClientInfo } from '@/common/index.js';
import type { AppConfig } from '@/config/index.js';
import type { User } from '@/core/database/schema/index.js';
import type { TransactionManager } from '@/core/database/transaction.manager.js';
import {
  InvalidCredentialsError,
  OAuthAccountDisabledError,
  OAuthAdminAutoLinkDeniedError,
  OAuthEmailNotVerifiedError,
  OAuthStateInvalidError,
  PasswordAlreadySetError,
} from '@/core/errors/index.js';
import type { MailService } from '@/core/mail/mail.service.js';
import type { RedisService } from '@/core/redis/index.js';
import type {
  GoogleIdentityProfile,
  GoogleOAuthClient,
} from '@/integrations/google-oauth/index.js';
import type { AuthCookieFactory } from '@/modules/auth/auth-cookie.factory.js';
import type { AuthRepository } from '@/modules/auth/auth.repository.js';
import type { CredentialsService } from '@/modules/auth/credentials.service.js';
import type { OAuthStateService } from '@/modules/auth/oauth-state.service.js';
import { OAuthService } from '@/modules/auth/oauth.service.js';
import type { OtpService } from '@/modules/auth/otp.service.js';
import { UserDirectory } from '@/modules/auth/user-directory.service.js';

const clientInfo: ClientInfo = {
  userAgent: 'vitest',
  ipAddress: '127.0.0.1',
  isMobile: false,
};

function makeUser(overrides: Partial<User> = {}): User {
  return {
    id: '11111111-1111-4111-8111-111111111111',
    email: 'buyer@ocopify.vn',
    passwordHash: 'argon2id-hash',
    fullName: 'Nguyễn Văn A',
    phoneNumber: null,
    gender: null,
    dateOfBirth: null,
    avatarUrl: null,
    role: 'CUSTOMER',
    platformDesk: null,
    vendorId: null,
    isActive: true,
    isEmailVerified: true,
    createdAt: new Date(),
    updatedAt: new Date(),
    deletedAt: null,
    ...overrides,
  };
}

const googleProfile: GoogleIdentityProfile = {
  sub: 'google-sub-123456',
  email: 'buyer@ocopify.vn',
  emailVerified: true,
  fullName: 'Google Buyer',
  avatarUrl: 'https://lh3.googleusercontent.com/a/avatar',
};

describe('UserDirectory — Hybrid Google OAuth2 & Password Lifecycle', () => {
  let directory: UserDirectory;
  let mockRepo: Record<string, Mock>;
  let mockCredentials: {
    hash: Mock;
    matches: Mock;
    assertAttemptsRemaining: Mock;
    clearAttempts: Mock;
  };
  let mockTransactions: { run: Mock };

  beforeEach(() => {
    mockRepo = {
      findActiveUserByEmail: vi.fn(),
      findActiveUserById: vi.fn(),
      findUserByEmail: vi.fn(),
      findUserByEmailIncludingDeleted: vi.fn(),
      findUserByIdIncludingDeleted: vi.fn(),
      findOauthAccount: vi.fn(),
      insertOauthAccount: vi.fn().mockResolvedValue({ id: 'oauth-row-1' }),
      touchOauthAccountUsage: vi.fn().mockResolvedValue(undefined),
      claimUnverifiedUserForOauth: vi.fn(),
      fillAvatarIfMissing: vi.fn(),
      createUser: vi.fn(),
      updateUserPassword: vi.fn().mockResolvedValue(undefined),
      insertAuditLog: vi.fn().mockResolvedValue(undefined),
    };

    mockCredentials = {
      hash: vi.fn().mockResolvedValue('new-argon2-hash'),
      matches: vi.fn(),
      assertAttemptsRemaining: vi.fn().mockResolvedValue(undefined),
      clearAttempts: vi.fn().mockResolvedValue(undefined),
    };

    mockTransactions = {
      run: vi
        .fn()
        .mockImplementation(async (_ctx, fn: (tx: unknown) => Promise<unknown>) => fn({})),
    };

    directory = new UserDirectory(
      mockTransactions as unknown as TransactionManager,
      mockRepo as unknown as AuthRepository,
      mockCredentials as unknown as CredentialsService,
    );
  });

  it('Branch 1: rejects Google profile with email_verified !== true', async () => {
    await expect(
      directory.resolveGoogleIdentity({ ...googleProfile, emailVerified: false }, clientInfo),
    ).rejects.toThrow(OAuthEmailNotVerifiedError);
    expect(mockTransactions.run).not.toHaveBeenCalled();
  });

  it('Branch 2: signs in immediately when (GOOGLE, sub) already exists and user is active', async () => {
    const user = makeUser({ passwordHash: null });
    mockRepo['findOauthAccount']?.mockResolvedValue({ id: 'link-1', userId: user.id });
    mockRepo['findUserByIdIncludingDeleted']?.mockResolvedValue(user);

    const res = await directory.resolveGoogleIdentity(googleProfile, clientInfo);

    expect(res.outcome).toBe('existing_link');
    expect(res.user.id).toBe(user.id);
    expect(res.user.hasPassword).toBe(false);
    expect(mockRepo['touchOauthAccountUsage']).toHaveBeenCalledWith(
      {},
      'link-1',
      googleProfile.email,
    );
  });

  it('Branch 3: rejects existing Google link when user is disabled or soft-deleted', async () => {
    const disabled = makeUser({ isActive: false });
    mockRepo['findOauthAccount']?.mockResolvedValue({ id: 'link-1', userId: disabled.id });
    mockRepo['findUserByIdIncludingDeleted']?.mockResolvedValue(disabled);

    await expect(directory.resolveGoogleIdentity(googleProfile, clientInfo)).rejects.toThrow(
      OAuthAccountDisabledError,
    );
  });

  it('Branch 4: blocks auto-link for PLATFORM_ADMIN accounts', async () => {
    const admin = makeUser({ role: 'PLATFORM_ADMIN' });
    mockRepo['findOauthAccount']?.mockResolvedValue(undefined);
    mockRepo['findUserByEmailIncludingDeleted']?.mockResolvedValue(admin);

    await expect(directory.resolveGoogleIdentity(googleProfile, clientInfo)).rejects.toThrow(
      OAuthAdminAutoLinkDeniedError,
    );
    expect(mockRepo['insertOauthAccount']).not.toHaveBeenCalled();
  });

  it('Branch 5: auto-links active verified CUSTOMER/VENDOR, keeps passwordHash, fills missing avatar', async () => {
    const existing = makeUser({ passwordHash: 'existing-pw-hash', avatarUrl: null });
    const withAvatar = { ...existing, avatarUrl: googleProfile.avatarUrl };
    mockRepo['findOauthAccount']?.mockResolvedValue(undefined);
    mockRepo['findUserByEmailIncludingDeleted']?.mockResolvedValue(existing);
    mockRepo['fillAvatarIfMissing']?.mockResolvedValue(withAvatar);

    const res = await directory.resolveGoogleIdentity(googleProfile, clientInfo);

    expect(res.outcome).toBe('auto_linked');
    expect(res.user.hasPassword).toBe(true);
    expect(res.user.avatarUrl).toBe(googleProfile.avatarUrl);
    expect(mockRepo['insertOauthAccount']).toHaveBeenCalledWith(
      {},
      expect.objectContaining({
        userId: existing.id,
        provider: 'GOOGLE',
        providerAccountId: googleProfile.sub,
      }),
    );
    expect(mockRepo['insertAuditLog']).toHaveBeenCalledWith(
      {},
      expect.objectContaining({ action: 'AUTH_OAUTH_AUTO_LINKED' }),
    );
  });

  it('Branch 6 (Pre-Account Takeover): clears unverified passwordHash when claiming unverified email', async () => {
    const unverified = makeUser({
      isEmailVerified: false,
      isActive: false,
      passwordHash: 'attacker-password-hash',
    });
    const claimed = makeUser({
      id: unverified.id,
      isEmailVerified: true,
      isActive: true,
      passwordHash: null,
      fullName: googleProfile.fullName,
      avatarUrl: googleProfile.avatarUrl,
    });
    mockRepo['findOauthAccount']?.mockResolvedValue(undefined);
    mockRepo['findUserByEmailIncludingDeleted']?.mockResolvedValue(unverified);
    mockRepo['claimUnverifiedUserForOauth']?.mockResolvedValue(claimed);

    const res = await directory.resolveGoogleIdentity(googleProfile, clientInfo);

    expect(res.outcome).toBe('claimed_unverified');
    expect(res.user.hasPassword).toBe(false);
    expect(mockRepo['claimUnverifiedUserForOauth']).toHaveBeenCalledWith({}, unverified.id, {
      fullName: googleProfile.fullName,
      avatarUrl: googleProfile.avatarUrl,
    });
    expect(mockRepo['insertAuditLog']).toHaveBeenCalledWith(
      {},
      expect.objectContaining({ action: 'AUTH_OAUTH_UNVERIFIED_CLAIMED' }),
    );
  });

  it('Branch 7: rejects soft-deleted or disabled verified user without hitting uq_users_email', async () => {
    mockRepo['findOauthAccount']?.mockResolvedValue(undefined);
    mockRepo['findUserByEmailIncludingDeleted']?.mockResolvedValue(
      makeUser({ deletedAt: new Date() }),
    );

    await expect(directory.resolveGoogleIdentity(googleProfile, clientInfo)).rejects.toThrow(
      OAuthAccountDisabledError,
    );
    expect(mockRepo['createUser']).not.toHaveBeenCalled();
  });

  it('Branch 8: provisions a new passwordless CUSTOMER account when email is unseen', async () => {
    const created = makeUser({
      passwordHash: null,
      fullName: googleProfile.fullName,
      avatarUrl: googleProfile.avatarUrl,
    });
    mockRepo['findOauthAccount']?.mockResolvedValue(undefined);
    mockRepo['findUserByEmailIncludingDeleted']?.mockResolvedValue(undefined);
    mockRepo['createUser']?.mockResolvedValue(created);

    const res = await directory.resolveGoogleIdentity(googleProfile, clientInfo);

    expect(res.outcome).toBe('created');
    expect(res.user.hasPassword).toBe(false);
    expect(mockRepo['createUser']).toHaveBeenCalledWith(
      {},
      expect.objectContaining({
        email: googleProfile.email,
        passwordHash: null,
        role: 'CUSTOMER',
        isActive: true,
        isEmailVerified: true,
      }),
    );
  });

  it('retries cleanly on Postgres unique violation (23505) during concurrent first sign-in', async () => {
    const existing = makeUser({ passwordHash: null });
    mockTransactions.run
      .mockRejectedValueOnce({ code: '23505' })
      .mockImplementationOnce(async (_ctx, fn: (tx: unknown) => Promise<unknown>) => fn({}));
    mockRepo['findOauthAccount']?.mockResolvedValue({ id: 'link-1', userId: existing.id });
    mockRepo['findUserByIdIncludingDeleted']?.mockResolvedValue(existing);

    const res = await directory.resolveGoogleIdentity(googleProfile, clientInfo);

    expect(res.outcome).toBe('existing_link');
    expect(mockTransactions.run).toHaveBeenCalledTimes(2);
  });

  it('A1+: invokes onOAuthOnlyAttempt and throws generic InvalidCredentialsError for passwordless user', async () => {
    const oauthOnly = makeUser({ passwordHash: null });
    mockRepo['findActiveUserByEmail']?.mockResolvedValue(oauthOnly);
    mockCredentials.matches.mockResolvedValue(false);
    const onHint = vi.fn();

    await expect(
      directory.authenticate({ email: oauthOnly.email, password: 'Password123!' }, onHint),
    ).rejects.toThrow(InvalidCredentialsError);

    expect(mockCredentials.matches).toHaveBeenCalledWith(undefined, 'Password123!');
    expect(onHint).toHaveBeenCalledWith({
      email: oauthOnly.email,
      fullName: oauthOnly.fullName,
    });
  });

  it('B1: setInitialPassword stores Argon2id hash for passwordless user and rejects if already set', async () => {
    const oauthOnly = makeUser({ passwordHash: null });
    mockRepo['findActiveUserById']?.mockResolvedValueOnce(oauthOnly);

    const updated = await directory.setInitialPassword(oauthOnly.id, 'StrongPass123!', clientInfo);
    expect(updated.hasPassword).toBe(true);
    expect(mockRepo['updateUserPassword']).toHaveBeenCalledWith(
      {},
      oauthOnly.id,
      'new-argon2-hash',
    );

    mockRepo['findActiveUserById']?.mockResolvedValueOnce(
      makeUser({ passwordHash: 'already-set' }),
    );
    await expect(
      directory.setInitialPassword(oauthOnly.id, 'StrongPass123!', clientInfo),
    ).rejects.toThrow(PasswordAlreadySetError);
  });
});

describe('OAuthService — Redirects, Error Mapping & Cooldown Hint', () => {
  let service: OAuthService;
  let mockRedis: { setIfNotExistsWithTtl: Mock };
  let mockMail: { sendNotificationMail: Mock };
  let mockState: { createState: Mock; consumeState: Mock; createExchangeCode: Mock };
  let mockGoogle: {
    buildAuthorizationUrl: Mock;
    exchangeCodeForIdToken: Mock;
    verifyIdToken: Mock;
  };
  let mockUsers: { resolveGoogleIdentity: Mock };
  let mockOtp: { clearRegistrationOtp: Mock };

  beforeEach(() => {
    mockRedis = { setIfNotExistsWithTtl: vi.fn() };
    mockMail = { sendNotificationMail: vi.fn().mockResolvedValue(true) };
    mockState = {
      createState: vi.fn().mockResolvedValue({
        state: 'state-1',
        stateHash: 'state-hash-1',
        codeChallenge: 'challenge-1',
        nonce: 'nonce-1',
      }),
      consumeState: vi.fn(),
      createExchangeCode: vi.fn().mockResolvedValue('exchange-code-1'),
    };
    mockGoogle = {
      buildAuthorizationUrl: vi
        .fn()
        .mockReturnValue('https://accounts.google.com/o/oauth2/v2/auth?x=1'),
      exchangeCodeForIdToken: vi.fn().mockResolvedValue('raw-id-token'),
      verifyIdToken: vi.fn().mockResolvedValue(googleProfile),
    };
    mockUsers = { resolveGoogleIdentity: vi.fn() };
    mockOtp = { clearRegistrationOtp: vi.fn().mockResolvedValue(undefined) };

    const mockConfig = {
      appName: 'OCOPify',
      webOrigin: 'http://localhost:5173',
      oauthAppRedirectPrefixes: ['ocopify://', 'exp://192.168.1.10:8081/'],
      googleOauth: {
        clientId: 'client-id',
        clientSecret: 'client-secret',
        callbackUrl: 'http://localhost:3000/api/v1/auth/oauth/google/callback',
      },
    } as unknown as AppConfig;

    const mockCookies = {
      oauthState: vi.fn().mockReturnValue({
        name: 'oauth_state',
        value: 'state-hash-1',
        maxAgeMs: 600_000,
        httpOnly: true,
        path: '/api/v1/auth/oauth',
      }),
    } as unknown as AuthCookieFactory;

    service = new OAuthService(
      mockConfig,
      mockGoogle as unknown as GoogleOAuthClient,
      mockState as unknown as OAuthStateService,
      mockUsers as unknown as UserDirectory,
      mockOtp as unknown as OtpService,
      mockMail as unknown as MailService,
      mockRedis as unknown as RedisService,
      mockCookies,
    );
    (service as unknown as { logger: { warn: Mock; error: Mock } }).logger = {
      warn: vi.fn(),
      error: vi.fn(),
    };
  });

  it('sendOAuthOnlyLoginHint sends mail once per 15-minute cooldown window', async () => {
    mockRedis.setIfNotExistsWithTtl.mockResolvedValueOnce(true).mockResolvedValueOnce(false);

    await service.sendOAuthOnlyLoginHint('buyer@ocopify.vn', 'Buyer');
    await service.sendOAuthOnlyLoginHint('buyer@ocopify.vn', 'Buyer');

    expect(mockMail.sendNotificationMail).toHaveBeenCalledTimes(1);
    expect(mockRedis.setIfNotExistsWithTtl).toHaveBeenCalledWith(
      expect.stringMatching(/^auth:oauth-login-hint-cooldown:[0-9a-f]{64}$/),
      '1',
      900,
    );
  });

  it('handleGoogleCallback redirects to /login?oauthError=admin_auto_link_denied when admin auto-link is blocked', async () => {
    mockState.consumeState.mockResolvedValue({
      codeVerifier: 'v'.repeat(43),
      nonce: 'nonce-1',
      redirectTo: null,
      appRedirectUri: null,
    });
    mockUsers.resolveGoogleIdentity.mockRejectedValue(new OAuthAdminAutoLinkDeniedError());

    const res = await service.handleGoogleCallback(
      { code: 'google-code', state: 'state-1' },
      'state-hash-1',
      clientInfo,
    );

    expect(res.body.url).toBe('http://localhost:5173/login?oauthError=admin_auto_link_denied');
    expect(res.clearCookies).toContain('oauth_state');
  });

  it('handleGoogleCallback clears registration OTP when claiming unverified account and redirects with exchange code', async () => {
    mockState.consumeState.mockResolvedValue({
      codeVerifier: 'v'.repeat(43),
      nonce: 'nonce-1',
      redirectTo: '/profile',
      appRedirectUri: null,
    });
    mockUsers.resolveGoogleIdentity.mockResolvedValue({
      user: {
        id: '11111111-1111-4111-8111-111111111111',
        email: googleProfile.email,
        fullName: googleProfile.fullName,
        role: 'CUSTOMER',
        vendorId: undefined,
        avatarUrl: googleProfile.avatarUrl,
        hasPassword: false,
      },
      outcome: 'claimed_unverified',
    });

    const res = await service.handleGoogleCallback(
      { code: 'google-code', state: 'state-1' },
      'state-hash-1',
      clientInfo,
    );

    expect(mockOtp.clearRegistrationOtp).toHaveBeenCalledWith(googleProfile.email);
    expect(res.body.url).toBe('http://localhost:5173/auth/oauth/callback?code=exchange-code-1');
    expect(res.clearCookies).toContain('oauth_state');
  });

  describe('native app redirect', () => {
    const appUri = 'ocopify://login';
    const consumedForApp = {
      codeVerifier: 'v'.repeat(43),
      nonce: 'nonce-1',
      redirectTo: null,
      appRedirectUri: appUri,
    };

    it('initiateGoogle stores an allowlisted app redirect in the OAuth state', async () => {
      const res = await service.initiateGoogle(undefined, appUri);

      expect(mockState.createState).toHaveBeenCalledWith(undefined, appUri);
      expect(res.body.url).toBe('https://accounts.google.com/o/oauth2/v2/auth?x=1');
    });

    it('initiateGoogle accepts an Expo Go URL under an allowlisted prefix', async () => {
      await service.initiateGoogle(undefined, 'exp://192.168.1.10:8081/--/login');

      expect(mockState.createState).toHaveBeenCalledWith(
        undefined,
        'exp://192.168.1.10:8081/--/login',
      );
    });

    it.each([
      'https://evil.test/steal',
      'http://localhost:5173/x',
      'javascript:alert(1)',
      'evilapp://login',
      'exp://10.0.0.5:8081/--/login',
      'not a url',
      'ocopify://login\\x',
    ])('initiateGoogle rejects app redirect %s', async (uri) => {
      await expect(service.initiateGoogle(undefined, uri)).rejects.toBeInstanceOf(
        OAuthStateInvalidError,
      );
      expect(mockState.createState).not.toHaveBeenCalled();
    });

    it('handleGoogleCallback sends the exchange code to the app redirect', async () => {
      mockState.consumeState.mockResolvedValue(consumedForApp);
      mockUsers.resolveGoogleIdentity.mockResolvedValue({
        user: {
          id: '11111111-1111-4111-8111-111111111111',
          email: googleProfile.email,
          fullName: googleProfile.fullName,
          role: 'CUSTOMER',
          vendorId: undefined,
          avatarUrl: googleProfile.avatarUrl,
          hasPassword: true,
        },
        outcome: 'existing_link',
      });

      const res = await service.handleGoogleCallback(
        { code: 'google-code', state: 'state-1' },
        'state-hash-1',
        clientInfo,
      );

      expect(res.body.url).toBe('ocopify://login?code=exchange-code-1');
      expect(res.clearCookies).toContain('oauth_state');
    });

    it('handleGoogleCallback sends a cancelled consent back to the app', async () => {
      mockState.consumeState.mockResolvedValue(consumedForApp);

      const res = await service.handleGoogleCallback(
        { error: 'access_denied', state: 'state-1' },
        'state-hash-1',
        clientInfo,
      );

      expect(res.body.url).toBe('ocopify://login?oauthError=cancelled');
      expect(mockGoogle.exchangeCodeForIdToken).not.toHaveBeenCalled();
    });

    it('handleGoogleCallback sends provider failures back to the app', async () => {
      mockState.consumeState.mockResolvedValue(consumedForApp);
      mockUsers.resolveGoogleIdentity.mockRejectedValue(new OAuthAdminAutoLinkDeniedError());

      const res = await service.handleGoogleCallback(
        { code: 'google-code', state: 'state-1' },
        'state-hash-1',
        clientInfo,
      );

      expect(res.body.url).toBe('ocopify://login?oauthError=admin_auto_link_denied');
    });

    it('handleGoogleCallback falls back to the SPA when the state cannot be consumed', async () => {
      mockState.consumeState.mockRejectedValue(new OAuthStateInvalidError());

      const res = await service.handleGoogleCallback(
        { error: 'access_denied', state: 'state-1' },
        undefined,
        clientInfo,
      );

      expect(res.body.url).toBe('http://localhost:5173/login?oauthError=cancelled');
    });
  });
});
