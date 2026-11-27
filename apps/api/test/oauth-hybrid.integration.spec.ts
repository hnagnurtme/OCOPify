import '../src/core/telemetry/tracer.js';

import { randomUUID } from 'node:crypto';

import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { Pool } from 'pg';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import { AppModule } from '../src/app.module.js';
import { getEnv, resetEnvCache } from '../src/config/index.js';
import { MailService } from '../src/core/mail/mail.service.js';
import { RedisService } from '../src/core/redis/index.js';
import {
  GoogleOAuthClient,
  type GoogleIdentityProfile,
} from '../src/integrations/google-oauth/index.js';
import { CredentialsService } from '../src/modules/auth/credentials.service.js';
import { setupGlobals, setupRouting, setupSecurity } from '../src/setup.js';

function parseCookieHeader(setCookieHeader: string | string[] | undefined): Record<string, string> {
  const headers = Array.isArray(setCookieHeader)
    ? setCookieHeader
    : typeof setCookieHeader === 'string'
      ? [setCookieHeader]
      : [];

  const result: Record<string, string> = {};
  for (const h of headers) {
    const pair = h.split(';')[0];
    if (pair === undefined) continue;
    const eqIndex = pair.indexOf('=');
    if (eqIndex <= 0) continue;
    result[pair.slice(0, eqIndex).trim()] = pair.slice(eqIndex + 1).trim();
  }
  return result;
}

describe('Google OAuth2 Hybrid HTTP Lifecycle Integration', () => {
  let app: INestApplication;
  let ownerPool: Pool;
  const createdEmails: string[] = [];
  let nextProfile: GoogleIdentityProfile;
  let lastSentOtp: string | undefined;
  const previousGoogleEnv = {
    clientId: process.env['GOOGLE_CLIENT_ID'],
    clientSecret: process.env['GOOGLE_CLIENT_SECRET'],
    callbackUrl: process.env['GOOGLE_OAUTH_CALLBACK_URL'],
  };

  const stubGoogleClient = {
    buildAuthorizationUrl: vi.fn((params: { state: string }) => {
      return `https://accounts.google.com/o/oauth2/v2/auth?state=${encodeURIComponent(params.state)}`;
    }),
    exchangeCodeForIdToken: vi.fn().mockResolvedValue('stub-id-token'),
    verifyIdToken: vi.fn(async () => nextProfile),
  };

  beforeAll(async () => {
    // `tracer.js` calls `getEnv()` at import time, which caches `undefined` for
    // `GOOGLE_*` on CI where no `.env` file exists. Populate defaults and clear
    // the memoized env cache so `AppConfig.googleOauth` resolves reliably.
    if (!process.env['GOOGLE_CLIENT_ID']) {
      process.env['GOOGLE_CLIENT_ID'] = 'integration-google-client-id';
    }
    if (!process.env['GOOGLE_CLIENT_SECRET']) {
      process.env['GOOGLE_CLIENT_SECRET'] = 'integration-google-client-secret';
    }
    if (!process.env['GOOGLE_OAUTH_CALLBACK_URL']) {
      process.env['GOOGLE_OAUTH_CALLBACK_URL'] =
        'http://localhost:3000/api/v1/auth/oauth/google/callback';
    }
    resetEnvCache();

    ownerPool = new Pool({ connectionString: getEnv().MIGRATION_DATABASE_URL, max: 1 });

    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(GoogleOAuthClient)
      .useValue(stubGoogleClient)
      .compile();

    app = moduleRef.createNestApplication();
    const env = getEnv();
    setupGlobals(app);
    setupSecurity(app, env);
    setupRouting(app, env);
    await app.get(RedisService).ping();
    await app.init();

    const mailService = app.get(MailService);
    vi.spyOn(mailService, 'sendSetPasswordOtpMail').mockImplementation(async (payload) => {
      lastSentOtp = payload.otp;
    });
    vi.spyOn(mailService, 'sendNotificationMail').mockResolvedValue(true);
  });

  afterAll(async () => {
    if (createdEmails.length > 0) {
      await ownerPool.query('DELETE FROM users WHERE email = ANY($1)', [createdEmails]);
    }
    await app.close();
    await ownerPool.end();

    for (const [key, value] of [
      ['GOOGLE_CLIENT_ID', previousGoogleEnv.clientId],
      ['GOOGLE_CLIENT_SECRET', previousGoogleEnv.clientSecret],
      ['GOOGLE_OAUTH_CALLBACK_URL', previousGoogleEnv.callbackUrl],
    ] as const) {
      if (value === undefined) {
        delete process.env[key];
      } else {
        process.env[key] = value;
      }
    }
    resetEnvCache();
  });

  async function completeGoogleLogin(
    profile: GoogleIdentityProfile,
    redirectTo?: string,
  ): Promise<{
    callbackLocation: string;
    exchangeResponse?: request.Response;
  }> {
    nextProfile = profile;
    const startPath =
      redirectTo === undefined
        ? '/api/v1/auth/oauth/google'
        : `/api/v1/auth/oauth/google?redirectTo=${encodeURIComponent(redirectTo)}`;
    const startRes = await request(app.getHttpServer()).get(startPath);
    expect(startRes.status).toBe(302);

    const startLocation = startRes.headers['location'] as string;
    const state = new URL(startLocation).searchParams.get('state');
    expect(state).toBeTruthy();

    const startCookies = parseCookieHeader(startRes.headers['set-cookie']);
    expect(startCookies['oauth_state']).toBeTruthy();

    const callbackRes = await request(app.getHttpServer())
      .get(
        `/api/v1/auth/oauth/google/callback?code=google-auth-code&state=${encodeURIComponent(state ?? '')}`,
      )
      .set('Cookie', `oauth_state=${startCookies['oauth_state'] ?? ''}`);

    expect(callbackRes.status).toBe(302);
    const callbackLocation = callbackRes.headers['location'] as string;
    const parsedCallback = new URL(callbackLocation);
    const exchangeCode = parsedCallback.searchParams.get('code');

    if (exchangeCode === null) {
      return { callbackLocation };
    }

    const exchangeResponse = await request(app.getHttpServer())
      .post('/api/v1/auth/oauth/exchange')
      .send({ code: exchangeCode });

    return { callbackLocation, exchangeResponse };
  }

  it('auto-provisions Google user, blocks email+password until OTP set-password, then supports hybrid login', async () => {
    const email = `oauth-new-${randomUUID()}@example.test`;
    createdEmails.push(email);

    const { exchangeResponse } = await completeGoogleLogin(
      {
        sub: `sub-${randomUUID()}`,
        email,
        emailVerified: true,
        fullName: 'Google Customer',
        avatarUrl: 'https://lh3.googleusercontent.com/a/test',
      },
      '/profile/password',
    );

    expect(exchangeResponse?.status).toBe(200);
    expect(exchangeResponse?.body.data.user).toMatchObject({
      email,
      role: 'CUSTOMER',
      hasPassword: false,
    });
    expect(exchangeResponse?.body.data.redirectTo).toBe('/profile/password');

    const cookies = parseCookieHeader(exchangeResponse?.headers['set-cookie']);
    expect(cookies['refresh_token']).toBeTruthy();
    expect(cookies['csrf_token']).toBeTruthy();

    // A1+: Attempting email+password login before setting a password returns generic 401.
    const failedPwLogin = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ email, password: 'AnyPassword123!' });
    expect(failedPwLogin.status).toBe(401);
    expect(failedPwLogin.body.code).toBe('INVALID_CREDENTIALS');

    // B1: Request OTP & set initial password while authenticated.
    const accessToken = exchangeResponse?.body.data.accessToken as string;
    const otpReq = await request(app.getHttpServer())
      .post('/api/v1/auth/set-password/request-otp')
      .set('Authorization', `Bearer ${accessToken}`);
    expect(otpReq.status).toBe(200);
    expect(lastSentOtp).toMatch(/^\d{6}$/);

    const setPwRes = await request(app.getHttpServer())
      .post('/api/v1/auth/set-password')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({ otp: lastSentOtp, newPassword: 'HybridPassword123!' });
    expect(setPwRes.status).toBe(200);
    expect(setPwRes.body.data.user.hasPassword).toBe(true);

    // Calling set-password a second time is rejected with 409 PASSWORD_ALREADY_SET.
    const repeatSetPw = await request(app.getHttpServer())
      .post('/api/v1/auth/set-password')
      .set('Authorization', `Bearer ${setPwRes.body.data.accessToken as string}`)
      .send({ otp: '123456', newPassword: 'AnotherPassword123!' });
    expect(repeatSetPw.status).toBe(409);
    expect(repeatSetPw.body.code).toBe('PASSWORD_ALREADY_SET');

    // Now email+password login works seamlessly!
    const hybridLogin = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ email, password: 'HybridPassword123!' });
    expect(hybridLogin.status).toBe(200);
    expect(hybridLogin.body.data.user.hasPassword).toBe(true);
  });

  it('defends against Pre-Account Takeover by wiping unverified passwordHash on Google claim', async () => {
    const email = `pre-takeover-${randomUUID()}@example.test`;
    createdEmails.push(email);

    const credentials = app.get(CredentialsService);
    const attackerHash = await credentials.hash('AttackerPassword123!');
    await ownerPool.query(
      `INSERT INTO users (email, password_hash, full_name, role, is_active, is_email_verified)
       VALUES ($1, $2, 'Attacker Name', 'CUSTOMER', false, false)`,
      [email, attackerHash],
    );

    const { exchangeResponse } = await completeGoogleLogin({
      sub: `sub-${randomUUID()}`,
      email,
      emailVerified: true,
      fullName: 'Real Victim',
      avatarUrl: null,
    });

    expect(exchangeResponse?.status).toBe(200);
    expect(exchangeResponse?.body.data.user.hasPassword).toBe(false);
    expect(exchangeResponse?.body.data.user.fullName).toBe('Real Victim');

    // Attacker's previously registered password must no longer work!
    const attackerLogin = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ email, password: 'AttackerPassword123!' });
    expect(attackerLogin.status).toBe(401);
  });

  it('blocks Google auto-link for PLATFORM_ADMIN accounts', async () => {
    const email = `admin-block-${randomUUID()}@example.test`;
    createdEmails.push(email);

    const credentials = app.get(CredentialsService);
    const adminHash = await credentials.hash('AdminPassword123!');
    await ownerPool.query(
      `INSERT INTO users (email, password_hash, full_name, role, is_active, is_email_verified)
       VALUES ($1, $2, 'Platform Admin', 'PLATFORM_ADMIN', true, true)`,
      [email, adminHash],
    );

    const { callbackLocation, exchangeResponse } = await completeGoogleLogin({
      sub: `sub-${randomUUID()}`,
      email,
      emailVerified: true,
      fullName: 'Platform Admin',
      avatarUrl: null,
    });

    expect(exchangeResponse).toBeUndefined();
    expect(callbackLocation).toContain('oauthError=admin_auto_link_denied');
  });
});
