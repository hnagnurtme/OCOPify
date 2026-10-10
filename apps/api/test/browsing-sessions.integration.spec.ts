import '../src/core/telemetry/tracer.js';

import { createHash, randomUUID } from 'node:crypto';

import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { Pool } from 'pg';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { AppModule } from '../src/app.module.js';
import { getEnv } from '../src/config/index.js';
import { UnauthenticatedError } from '../src/core/errors/index.js';
import { RedisService } from '../src/core/redis/index.js';
import { CredentialsService } from '../src/modules/auth/credentials.service.js';
import { BrowsingSessionsPurgeService } from '../src/modules/browsing-sessions/browsing-sessions-purge.service.js';
import { BrowsingSubjectResolver } from '../src/modules/browsing-sessions/browsing-subject.resolver.js';
import { setupGlobals, setupRouting, setupSecurity } from '../src/setup.js';

function extractCookies(setCookieHeader: string | string[] | undefined): {
  visitorSession?: string;
  csrfToken?: string;
  refreshToken?: string;
  rawHeaders: string[];
} {
  const headers = Array.isArray(setCookieHeader)
    ? setCookieHeader
    : typeof setCookieHeader === 'string'
      ? [setCookieHeader]
      : [];
  let visitorSession: string | undefined;
  let csrfToken: string | undefined;
  let refreshToken: string | undefined;

  for (const h of headers) {
    const vMatch = /visitor_session=([^;]+)/i.exec(h);
    if (vMatch?.[1]) visitorSession = vMatch[1].trim();
    const cMatch = /csrf_token=([^;]+)/i.exec(h);
    if (cMatch?.[1]) csrfToken = cMatch[1].trim();
    const rMatch = /refresh_token=([^;]+)/i.exec(h);
    if (rMatch?.[1]) refreshToken = rMatch[1].trim();
  }
  return { visitorSession, csrfToken, refreshToken, rawHeaders: headers };
}

describe('Browsing Sessions HTTP Lifecycle & RLS Integration', () => {
  let app: INestApplication;
  let ownerPool: Pool;
  let purgeService: BrowsingSessionsPurgeService;
  const createdSessionIds: string[] = [];
  let testUserId: string;
  let testEmail: string;

  beforeAll(async () => {
    ownerPool = new Pool({ connectionString: getEnv().MIGRATION_DATABASE_URL, max: 1 });

    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleRef.createNestApplication();
    const env = getEnv();
    setupGlobals(app);
    setupSecurity(app, env);
    setupRouting(app, env);
    await app.get(RedisService).ping();
    await app.init();

    purgeService = app.get(BrowsingSessionsPurgeService);

    // Seed fixture customer user for login/logout test
    testUserId = randomUUID();
    testEmail = `visitor-test-${Date.now()}@example.test`;
    const credentials = app.get(CredentialsService);
    const passwordHash = await credentials.hash('Password123!');
    await ownerPool.query(
      `INSERT INTO users (id, email, password_hash, full_name, role) VALUES ($1, $2, $3, $4, 'CUSTOMER')`,
      [testUserId, testEmail, passwordHash, 'Test Customer'],
    );
  });

  afterAll(async () => {
    if (createdSessionIds.length > 0) {
      await ownerPool.query('DELETE FROM browsing_sessions WHERE id = ANY($1)', [
        createdSessionIds,
      ]);
    }
    if (testUserId) {
      await ownerPool.query('DELETE FROM users WHERE id = $1', [testUserId]);
    }
    await app.close();
    await ownerPool.end();
  });

  it('POST /api/v1/browsing-sessions creates new session with HttpOnly and CSRF cookies (201 Created)', async () => {
    const res = await request(app.getHttpServer()).post('/api/v1/browsing-sessions');

    expect(res.status).toBe(201);
    expect(res.headers['location']).toBe('/api/v1/browsing-sessions/current');
    expect(res.body.data).toMatchObject({
      id: expect.any(String),
      expiresAt: expect.any(String),
    });
    createdSessionIds.push(res.body.data.id);

    const cookies = extractCookies(res.headers['set-cookie']);
    expect(cookies.visitorSession).toBeDefined();
    expect(cookies.csrfToken).toBeDefined();

    const visitorHeader = cookies.rawHeaders.find((h) => h.includes('visitor_session='));
    expect(visitorHeader).toContain('HttpOnly');
    expect(visitorHeader).toContain('Path=/');

    const csrfHeader = cookies.rawHeaders.find((h) => h.includes('csrf_token='));
    expect(csrfHeader).not.toContain('HttpOnly'); // CSRF token must be readable by JS client
    expect(csrfHeader).toContain('Path=/');

    // Verify token_hash stored in PostgreSQL
    const tokenHash = createHash('sha256').update(cookies.visitorSession!).digest('hex');
    const dbSession = await ownerPool.query(
      `SELECT id, token_hash, revoked_at FROM browsing_sessions WHERE id = $1`,
      [res.body.data.id],
    );
    expect(dbSession.rows[0]?.token_hash).toBe(tokenHash);
    expect(dbSession.rows[0]?.revoked_at).toBeNull();
  });

  it('POST /api/v1/browsing-sessions rejects requests carrying visitor cookie without CSRF header (403 Forbidden)', async () => {
    const createRes = await request(app.getHttpServer()).post('/api/v1/browsing-sessions');
    expect(createRes.status).toBe(201);
    createdSessionIds.push(createRes.body.data.id);
    const { visitorSession, csrfToken } = extractCookies(createRes.headers['set-cookie']);

    // Attempt reuse without x-csrf-token header
    const resWithoutHeader = await request(app.getHttpServer())
      .post('/api/v1/browsing-sessions')
      .set('Cookie', [`visitor_session=${visitorSession}`, `csrf_token=${csrfToken}`]);

    expect(resWithoutHeader.status).toBe(403);
    expect(resWithoutHeader.body.code).toBe('CSRF_VALIDATION_FAILED');
  });

  it('POST /api/v1/browsing-sessions rejects requests with forged Origin (403 Forbidden)', async () => {
    const createRes = await request(app.getHttpServer()).post('/api/v1/browsing-sessions');
    expect(createRes.status).toBe(201);
    createdSessionIds.push(createRes.body.data.id);
    const { visitorSession, csrfToken } = extractCookies(createRes.headers['set-cookie']);

    const resForgedOrigin = await request(app.getHttpServer())
      .post('/api/v1/browsing-sessions')
      .set('Cookie', [`visitor_session=${visitorSession}`, `csrf_token=${csrfToken}`])
      .set('x-csrf-token', csrfToken ?? '')
      .set('Origin', 'https://attacker.evil.com');

    expect(resForgedOrigin.status).toBe(403);
    expect(resForgedOrigin.body.code).toBe('CSRF_VALIDATION_FAILED');
  });

  it('POST /api/v1/browsing-sessions reuses existing valid session with CSRF header (200 OK)', async () => {
    // 1. Create session
    const createRes = await request(app.getHttpServer()).post('/api/v1/browsing-sessions');
    expect(createRes.status).toBe(201);
    const initialId = createRes.body.data.id as string;
    createdSessionIds.push(initialId);
    const { visitorSession, csrfToken } = extractCookies(createRes.headers['set-cookie']);

    // 2. Reuse session with CSRF cookie, x-csrf-token header and matching Origin
    const reuseRes = await request(app.getHttpServer())
      .post('/api/v1/browsing-sessions')
      .set('Cookie', [`visitor_session=${visitorSession}`, `csrf_token=${csrfToken}`])
      .set('x-csrf-token', csrfToken ?? '')
      .set('Origin', getEnv().WEB_ORIGIN);

    expect(reuseRes.status).toBe(200);
    expect(reuseRes.body.data.id).toBe(initialId);
  });

  it('POST /api/v1/browsing-sessions replaces forged/unknown cookie with new session (201 Created)', async () => {
    const fakeToken = '0'.repeat(64);
    const fakeCsrf = 'f'.repeat(64);
    const res = await request(app.getHttpServer())
      .post('/api/v1/browsing-sessions')
      .set('Cookie', [`visitor_session=${fakeToken}`, `csrf_token=${fakeCsrf}`])
      .set('x-csrf-token', fakeCsrf)
      .set('Origin', getEnv().WEB_ORIGIN);

    expect(res.status).toBe(201);
    expect(res.body.data.id).toBeDefined();
    createdSessionIds.push(res.body.data.id);

    const cookies = extractCookies(res.headers['set-cookie']);
    expect(cookies.visitorSession).not.toBe(fakeToken);
  });

  it('DELETE /api/v1/browsing-sessions/current revokes session and clears cookies (204 No Content)', async () => {
    // 1. Create session
    const createRes = await request(app.getHttpServer()).post('/api/v1/browsing-sessions');
    const sessionId = createRes.body.data.id as string;
    createdSessionIds.push(sessionId);
    const { visitorSession, csrfToken } = extractCookies(createRes.headers['set-cookie']);

    // 2. Revoke session with CSRF verification
    const deleteRes = await request(app.getHttpServer())
      .delete('/api/v1/browsing-sessions/current')
      .set('Cookie', [`visitor_session=${visitorSession}`, `csrf_token=${csrfToken}`])
      .set('x-csrf-token', csrfToken ?? '')
      .set('Origin', getEnv().WEB_ORIGIN);

    expect(deleteRes.status).toBe(204);

    // visitor_session must be cleared, while csrf_token is preserved for subsequent client operations
    const deleteCookies = deleteRes.headers['set-cookie'];
    const deleteHeader = Array.isArray(deleteCookies)
      ? deleteCookies.join('; ')
      : (deleteCookies ?? '');
    expect(deleteHeader).toMatch(/visitor_session=;.*(Expires=|Max-Age=0)/i);
    expect(deleteHeader).not.toMatch(/csrf_token=;.*(Expires=|Max-Age=0)/i);

    // Verify revoked_at in DB
    const dbSession = await ownerPool.query(
      `SELECT revoked_at FROM browsing_sessions WHERE id = $1`,
      [sessionId],
    );
    expect(dbSession.rows[0]?.revoked_at).not.toBeNull();
  });

  it('login -> delete browsing session -> call refresh without CSRF token is rejected with 403', async () => {
    // 1. Login to get refresh token and csrf token
    const loginRes = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ email: testEmail, password: 'Password123!' });
    expect(loginRes.status).toBe(200);

    const { refreshToken, csrfToken } = extractCookies(loginRes.headers['set-cookie']);
    expect(refreshToken).toBeDefined();
    expect(csrfToken).toBeDefined();

    // 2. Revoke browsing session with valid CSRF
    const deleteRes = await request(app.getHttpServer())
      .delete('/api/v1/browsing-sessions/current')
      .set('Cookie', [`csrf_token=${csrfToken}`])
      .set('x-csrf-token', csrfToken ?? '')
      .set('Origin', getEnv().WEB_ORIGIN);
    expect(deleteRes.status).toBe(204);

    // 3. Call refresh without x-csrf-token header: must be rejected with 403 CSRF_VALIDATION_FAILED
    const refreshNoHeader = await request(app.getHttpServer())
      .post('/api/v1/auth/refresh')
      .set('Cookie', [`refresh_token=${refreshToken}`, `csrf_token=${csrfToken}`])
      .set('Origin', getEnv().WEB_ORIGIN)
      .send({});
    expect(refreshNoHeader.status).toBe(403);
    expect(refreshNoHeader.body.code).toBe('CSRF_VALIDATION_FAILED');
  });

  it('POST /api/v1/auth/refresh rejects request carrying refresh_token cookie alone without CSRF cookie/header (403 Forbidden)', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/v1/auth/refresh')
      .set('Cookie', ['refresh_token=standalone-refresh-token'])
      .set('Origin', getEnv().WEB_ORIGIN)
      .send({});

    expect(res.status).toBe(403);
    expect(res.body.code).toBe('CSRF_VALIDATION_FAILED');
  });

  it('POST /api/v1/browsing-sessions returns 401 when Authorization header is invalid or malformed', async () => {
    // Malformed Bearer header (no token)
    const malformedRes = await request(app.getHttpServer())
      .post('/api/v1/browsing-sessions')
      .set('Authorization', 'Bearer ');
    expect(malformedRes.status).toBe(401);

    // Malformed lowercase bearer header (no token)
    const malformedLowerRes = await request(app.getHttpServer())
      .post('/api/v1/browsing-sessions')
      .set('Authorization', 'bearer   ');
    expect(malformedLowerRes.status).toBe(401);

    // Unsupported scheme
    const basicRes = await request(app.getHttpServer())
      .post('/api/v1/browsing-sessions')
      .set('Authorization', 'Basic dXNlcjpwYXNz');
    expect(basicRes.status).toBe(401);

    // Invalid / expired token
    const invalidRes = await request(app.getHttpServer())
      .post('/api/v1/browsing-sessions')
      .set('Authorization', 'Bearer invalid.tampered.token');
    expect(invalidRes.status).toBe(401);

    // Invalid token with lowercase scheme and multiple spaces
    const invalidLowerRes = await request(app.getHttpServer())
      .post('/api/v1/browsing-sessions')
      .set('Authorization', 'bearer    invalid.tampered.token');
    expect(invalidLowerRes.status).toBe(401);

    // Invalid token with visitor cookie present (must not downgrade to visitor)
    const downgradeAttempt = await request(app.getHttpServer())
      .post('/api/v1/browsing-sessions')
      .set('Authorization', 'Bearer invalid.token')
      .set('Cookie', ['visitor_session=some-token', 'csrf_token=test-csrf'])
      .set('x-csrf-token', 'test-csrf')
      .set('Origin', getEnv().WEB_ORIGIN);
    expect(downgradeAttempt.status).toBe(401);
  });

  it('POST /api/v1/browsing-sessions accepts valid token with lowercase "bearer" and multiple spaces (RFC 9110)', async () => {
    const loginRes = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ email: testEmail, password: 'Password123!' });
    expect(loginRes.status).toBe(200);
    const token = loginRes.body.data?.accessToken ?? loginRes.body.accessToken;

    const res = await request(app.getHttpServer())
      .post('/api/v1/browsing-sessions')
      .set('Authorization', `bearer    ${token}`);

    expect(res.status).toBe(201);
    expect(res.body.data.id).toBeDefined();
    createdSessionIds.push(res.body.data.id);
  });

  it('DELETE /api/v1/browsing-sessions/current returns 401 when Authorization header is invalid', async () => {
    const invalidRes = await request(app.getHttpServer())
      .delete('/api/v1/browsing-sessions/current')
      .set('Authorization', 'Bearer invalid.token');
    expect(invalidRes.status).toBe(401);
  });

  it('BrowsingSubjectResolver throws UnauthenticatedError (401) on invalid Bearer token even if visitor cookie is present', async () => {
    const resolver = app.get(BrowsingSubjectResolver);
    await expect(
      resolver.resolve({
        headers: { authorization: 'Bearer invalid.tampered.token' },
        cookies: { visitor_session: 'some-cookie' },
      } as unknown as import('express').Request),
    ).rejects.toThrow(UnauthenticatedError);
  });

  it('BrowsingSubjectResolver resolves VISITOR when no Bearer is provided and visitor cookie is active', async () => {
    const createRes = await request(app.getHttpServer()).post('/api/v1/browsing-sessions');
    expect(createRes.status).toBe(201);
    const sessionId = createRes.body.data.id as string;
    createdSessionIds.push(sessionId);
    const { visitorSession } = extractCookies(createRes.headers['set-cookie']);

    const resolver = app.get(BrowsingSubjectResolver);
    const subject = await resolver.resolve({
      headers: {},
      cookies: { visitor_session: visitorSession },
    } as unknown as import('express').Request);

    expect(subject).toEqual({
      type: 'VISITOR',
      sessionId,
      rawToken: visitorSession,
    });
  });

  it('POST /api/v1/auth/login revokes visitor session in DB, clears visitor cookie, and logout clears all cookies', async () => {
    // 1. Create a visitor session
    const createRes = await request(app.getHttpServer()).post('/api/v1/browsing-sessions');
    expect(createRes.status).toBe(201);
    const sessionId = createRes.body.data.id as string;
    createdSessionIds.push(sessionId);
    const { visitorSession, csrfToken } = extractCookies(createRes.headers['set-cookie']);

    // 2. Login with credentials and pass the visitor cookie with CSRF verification
    const loginRes = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .set('Cookie', [`visitor_session=${visitorSession}`, `csrf_token=${csrfToken}`])
      .set('x-csrf-token', csrfToken ?? '')
      .set('Origin', getEnv().WEB_ORIGIN)
      .send({ email: testEmail, password: 'Password123!' });

    expect(loginRes.status).toBe(200);
    const token = loginRes.body.data?.accessToken ?? loginRes.body.accessToken;
    expect(token).toBeDefined();

    // Verify visitor cookie is instructed to be cleared on login
    const loginCookies = extractCookies(loginRes.headers['set-cookie']);
    const loginRaw = loginCookies.rawHeaders.join('; ');
    expect(loginRaw).toMatch(/visitor_session=;.*(Expires=|Max-Age=0)/i);

    // Verify visitor session is revoked in database
    const dbSession = await ownerPool.query(
      `SELECT revoked_at FROM browsing_sessions WHERE id = $1`,
      [sessionId],
    );
    expect(dbSession.rows[0]?.revoked_at).not.toBeNull();

    // 3. Logout clears refresh, csrf, and visitor cookies
    const logoutRes = await request(app.getHttpServer())
      .post('/api/v1/auth/logout')
      .set('Authorization', `Bearer ${token}`)
      .set('Cookie', [
        `refresh_token=${loginCookies.refreshToken}`,
        `csrf_token=${loginCookies.csrfToken}`,
      ])
      .set('x-csrf-token', loginCookies.csrfToken ?? '')
      .set('Origin', getEnv().WEB_ORIGIN)
      .send({});

    expect(logoutRes.status).toBe(204);
    const logoutRaw = Array.isArray(logoutRes.headers['set-cookie'])
      ? logoutRes.headers['set-cookie'].join('; ')
      : (logoutRes.headers['set-cookie'] ?? '');
    expect(logoutRaw).toMatch(/refresh_token=;.*(Expires=|Max-Age=0)/i);
    expect(logoutRaw).toMatch(/csrf_token=;.*(Expires=|Max-Age=0)/i);
    expect(logoutRaw).toMatch(/visitor_session=;.*(Expires=|Max-Age=0)/i);
  });

  it('POST /api/v1/auth/logout with visitor cookie revokes the browsing session in DB', async () => {
    // 1. Create a visitor session
    const createRes = await request(app.getHttpServer()).post('/api/v1/browsing-sessions');
    expect(createRes.status).toBe(201);
    const visitorSessionId = createRes.body.data.id as string;
    createdSessionIds.push(visitorSessionId);
    const { visitorSession } = extractCookies(createRes.headers['set-cookie']);

    // 2. Login to get auth credentials
    const loginRes = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ email: testEmail, password: 'Password123!' });
    expect(loginRes.status).toBe(200);
    const token = loginRes.body.data?.accessToken ?? loginRes.body.accessToken;
    const { refreshToken, csrfToken } = extractCookies(loginRes.headers['set-cookie']);

    // 3. Logout sending refresh token, csrf token, and the visitor cookie
    const logoutRes = await request(app.getHttpServer())
      .post('/api/v1/auth/logout')
      .set('Authorization', `Bearer ${token}`)
      .set('Cookie', [
        `refresh_token=${refreshToken}`,
        `csrf_token=${csrfToken}`,
        `visitor_session=${visitorSession}`,
      ])
      .set('x-csrf-token', csrfToken ?? '')
      .set('Origin', getEnv().WEB_ORIGIN)
      .send({});

    expect(logoutRes.status).toBe(204);

    // Verify the visitor session was revoked in DB
    const dbSession = await ownerPool.query(
      `SELECT revoked_at FROM browsing_sessions WHERE id = $1`,
      [visitorSessionId],
    );
    expect(dbSession.rows[0]?.revoked_at).not.toBeNull();
  });

  it('POST /api/v1/auth/logout-all with visitor cookie revokes the browsing session in DB', async () => {
    // 1. Create a visitor session
    const createRes = await request(app.getHttpServer()).post('/api/v1/browsing-sessions');
    expect(createRes.status).toBe(201);
    const visitorSessionId = createRes.body.data.id as string;
    createdSessionIds.push(visitorSessionId);
    const { visitorSession } = extractCookies(createRes.headers['set-cookie']);

    // 2. Login to get auth credentials
    const loginRes = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ email: testEmail, password: 'Password123!' });
    expect(loginRes.status).toBe(200);
    const token = loginRes.body.data?.accessToken ?? loginRes.body.accessToken;
    const { csrfToken } = extractCookies(loginRes.headers['set-cookie']);

    // 3. Logout-all with Bearer token, csrf token, and visitor cookie
    const logoutRes = await request(app.getHttpServer())
      .post('/api/v1/auth/logout-all')
      .set('Authorization', `Bearer ${token}`)
      .set('Cookie', [`csrf_token=${csrfToken}`, `visitor_session=${visitorSession}`])
      .set('x-csrf-token', csrfToken ?? '')
      .set('Origin', getEnv().WEB_ORIGIN);

    expect(logoutRes.status).toBe(204);

    // Verify the visitor session was revoked in DB
    const dbSession = await ownerPool.query(
      `SELECT revoked_at FROM browsing_sessions WHERE id = $1`,
      [visitorSessionId],
    );
    expect(dbSession.rows[0]?.revoked_at).not.toBeNull();
  });

  it('purge service runs successfully on the database', async () => {
    const result = await purgeService.purge(100);
    expect(result.deletedInteractions).toBeGreaterThanOrEqual(0);
    expect(result.deletedSessions).toBeGreaterThanOrEqual(0);
  });
});
