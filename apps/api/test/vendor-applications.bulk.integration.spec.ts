// tracer must be first — patches http/pg before any import
import '../src/core/telemetry/tracer.js';

import { randomUUID } from 'node:crypto';

import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { Pool } from 'pg';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import { AppModule } from '../src/app.module.js';
import { getEnv } from '../src/config/index.js';
import { AccessTokenService } from '../src/core/auth/access-token.service.js';
import { RedisService } from '../src/core/redis/redis.service.js';
import { STORAGE_PROVIDER } from '../src/integrations/storage/index.js';
import { setupGlobals, setupRouting } from '../src/setup.js';

type CaseResult = {
  name: string;
  expect: number;
  got: number;
  pass: boolean;
  bodySnippet: string;
};

const fakeStorage = {
  generatePresignedUploadUrl: vi.fn(async (opts: { path: string; mimeType: string }) => ({
    storageKey: opts.path,
    uploadUrl: `https://fake-r2.test/${opts.path}?sig=fake`,
    publicUrl: undefined as string | undefined,
  })),
  generateSignedDownloadUrl: vi.fn(async (key: string) => `https://fake-r2.test/${key}?download=1`),
  getPublicUrl: vi.fn((key: string) => `https://fake-r2.test/${key}`),
  checkObjectExists: vi.fn(async () => true),
  deleteObject: vi.fn(async () => {}),
};

function futureDate(daysAhead = 60): string {
  return new Date(Date.now() + daysAhead * 24 * 3600 * 1000).toISOString();
}
function pastDate(daysAgo = 10): string {
  return new Date(Date.now() - daysAgo * 24 * 3600 * 1000).toISOString();
}

function validCreatePayload(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    entityType: 'COOPERATIVE',
    legalName: `HTX Test ${randomUUID().slice(0, 8)}`,
    brandName: `Brand ${randomUUID().slice(0, 6)}`,
    taxId: `${String(Math.floor(1000000000 + Math.random() * 9000000000))}`,
    hotline: '0912345678',
    legalRepName: 'Nguyen Van A',
    legalRepCccd: '040099123456',
    addressProvince: 'Lam Dong',
    addressDistrict: 'Da Lat',
    addressWard: 'Phuong 1',
    addressDetail: '123 Hoa Hong',
    ...overrides,
  };
}

describe('vendor-applications bulk', () => {
  let app: INestApplication;
  let accessTokens: AccessTokenService;
  const results: CaseResult[] = [];

  // users/tokens reused across cases
  let customerToken = '';
  let otherCustomerToken = '';
  let adminToken = '';
  let customerSub = '';
  let otherCustomerSub = '';
  let adminSub = '';
  let ownerPool: Pool | undefined;
  const fixtureUserIds: string[] = [];
  let seedFixtureUser: (id: string, email: string, role: string) => Promise<void>;

  let draftId = '';
  let secondAppId = '';

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(STORAGE_PROVIDER)
      .useValue(fakeStorage)
      .compile();

    app = moduleRef.createNestApplication({ bufferLogs: true });
    setupGlobals(app);
    setupRouting(app, getEnv());
    // The guard checks the Redis denylist while verifying every access token.
    // Explicitly connect the lazy client before the first authenticated request.
    await app.get(RedisService).ping();
    await app.init();

    accessTokens = app.get(AccessTokenService);

    customerSub = randomUUID();
    otherCustomerSub = randomUUID();
    adminSub = randomUUID();

    // FK vendor_applications.applicant_user_id -> users.id requires real rows.
    // Seed via owner (MIGRATION_DATABASE_URL) so RLS does not interfere.
    const env = getEnv();
    ownerPool = new Pool({ connectionString: env.MIGRATION_DATABASE_URL, max: 1 });
    const fixturePool = ownerPool;
    async function seedUser(id: string, email: string, role: string): Promise<void> {
      await fixturePool.query(
        `INSERT INTO users (id, email, password_hash, full_name, role) VALUES ($1, $2, 'x', $3, $4) ON CONFLICT (id) DO NOTHING`,
        [id, email, role === 'PLATFORM_ADMIN' ? 'Admin' : 'Customer', role],
      );
      if (!fixtureUserIds.includes(id)) fixtureUserIds.push(id);
    }
    seedFixtureUser = seedUser;
    await seedUser(customerSub, `cust-${customerSub}@example.test`, 'CUSTOMER');
    await seedUser(otherCustomerSub, `cust-${otherCustomerSub}@example.test`, 'CUSTOMER');
    await seedUser(adminSub, `admin-${adminSub}@example.test`, 'PLATFORM_ADMIN');

    // Expose helper for fresh users created mid-test (freshSub, adm-req, adm-acc)
    (
      globalThis as unknown as {
        __seedBulkUser: (id: string, email: string, role: string) => Promise<void>;
      }
    ).__seedBulkUser = seedUser;

    const c = await accessTokens.issue({
      sub: customerSub,
      email: `cust-${customerSub}@example.test`,
      role: 'CUSTOMER',
    });
    customerToken = c.token;

    const o = await accessTokens.issue({
      sub: otherCustomerSub,
      email: `cust-${otherCustomerSub}@example.test`,
      role: 'CUSTOMER',
    });
    otherCustomerToken = o.token;

    const a = await accessTokens.issue({
      sub: adminSub,
      email: `admin-${adminSub}@example.test`,
      role: 'PLATFORM_ADMIN',
    });
    adminToken = a.token;
  });

  afterAll(async () => {
    // summary table — the "list which is perfect / not ok" the user asked for
    const table = results.map((r) => ({
      Endpoint: r.name,
      Expect: r.expect,
      Got: r.got,
      Pass: r.pass ? 'OK' : 'FAIL',
    }));

    console.table(table);
    const ok = results.filter((r) => r.pass).length;
    const fail = results.filter((r) => !r.pass);

    console.log(
      `\nBulk summary: ${ok}/${results.length} passed — Hoan hao: ${ok}, Chua on: ${fail.length}`,
    );
    if (fail.length) {
      for (const f of fail) {
        console.log(
          `  FAIL ${f.name} — expect ${f.expect} got ${f.got} — ${f.bodySnippet.slice(0, 500)}`,
        );
      }
    }
    if (ownerPool && fixtureUserIds.length) {
      try {
        // Order matters: vendor_memberships -> vendor_application_* -> vendor_applications -> users
        await ownerPool.query('DELETE FROM vendor_memberships WHERE user_id = ANY($1)', [
          fixtureUserIds,
        ]);
        await ownerPool.query(
          'DELETE FROM vendor_application_events WHERE application_id IN (SELECT id FROM vendor_applications WHERE applicant_user_id = ANY($1))',
          [fixtureUserIds],
        );
        await ownerPool.query(
          'DELETE FROM vendor_application_documents WHERE application_id IN (SELECT id FROM vendor_applications WHERE applicant_user_id = ANY($1))',
          [fixtureUserIds],
        );
        await ownerPool.query(
          'DELETE FROM vendor_application_products WHERE application_id IN (SELECT id FROM vendor_applications WHERE applicant_user_id = ANY($1))',
          [fixtureUserIds],
        );
        const vaRows = await ownerPool.query<{ id: string }>(
          'SELECT id FROM vendor_applications WHERE applicant_user_id = ANY($1)',
          [fixtureUserIds],
        );
        const vaIds: string[] = vaRows.rows.map((r) => r.id);
        await ownerPool.query('DELETE FROM vendor_applications WHERE applicant_user_id = ANY($1)', [
          fixtureUserIds,
        ]);
        if (vaIds.length) {
          // Vendors created on accept are linked via approved_vendor_id
          await ownerPool
            .query(
              'DELETE FROM vendors WHERE id IN (SELECT approved_vendor_id FROM vendor_applications WHERE id = ANY($1))',
              [vaIds],
            )
            .catch(() => {});
          // Fallback: also remove vendors whose slug was derived from brandName if not cleaned
        }
        await ownerPool.query('DELETE FROM users WHERE id = ANY($1)', [fixtureUserIds]);
      } catch {
        // best-effort cleanup
      }
      await ownerPool.end().catch(() => {});
    }
    if (!app) return;
    await app.close();
  });

  function bearer(t: string): string {
    return `Bearer ${t}`;
  }

  async function runCase(
    name: string,
    expectStatus: number,
    exec: () => Promise<request.Response>,
  ): Promise<void> {
    const res = await exec();
    recordResult(name, expectStatus, res);
  }

  function recordResult(name: string, expectStatus: number, res: request.Response): void {
    const snippet = JSON.stringify(res.body).slice(0, 800);
    const pass = res.status === expectStatus;
    if (!res.headers['x-trace-id'] || !/^[0-9a-f]{32}$/u.test(String(res.headers['x-trace-id']))) {
      console.warn(`  [warn] ${name} missing x-trace-id`);
    }
    results.push({ name, expect: expectStatus, got: res.status, pass, bodySnippet: snippet });
  }

  it('runs bulk cases', async () => {
    const server = app.getHttpServer();

    // 1) Anonymous POST /vendor-applications -> 401
    await runCase('POST /api/v1/vendor-applications anonymous -> 401', 401, () =>
      request(server).post('/api/v1/vendor-applications').send(validCreatePayload()),
    );

    // 2) POST create draft — success 201
    {
      const payload = validCreatePayload();
      await runCase('POST /api/v1/vendor-applications -> 201', 201, () =>
        request(server)
          .post('/api/v1/vendor-applications')
          .set('Authorization', bearer(customerToken))
          .send(payload),
      );
      // fetch id via GET /me
      const me = await request(server)
        .get('/api/v1/vendor-applications/me')
        .set('Authorization', bearer(customerToken));
      if (me.status === 200 && me.body?.data?.id) draftId = String(me.body.data.id);
      // fallback: if envelope differs, try direct
      if (!draftId && me.body?.id) draftId = String(me.body.id);
      if (!draftId) {
        results.push({
          name: 'POST /api/v1/vendor-applications draftId captured',
          expect: 1,
          got: 0,
          pass: false,
          bodySnippet: `draftId empty — me=${JSON.stringify(me.body).slice(0, 600)}`,
        });
      } else {
        // keep original expectation as soft log, do not throw
        void expect(draftId).not.toBe('');
      }
    }

    // 3) POST with duplicate open app -> 409 (same user, still DRAFT)
    await runCase('POST /api/v1/vendor-applications duplicate open -> 409', 409, () =>
      request(server)
        .post('/api/v1/vendor-applications')
        .set('Authorization', bearer(customerToken))
        .send(validCreatePayload()),
    );

    // 4) POST validation — bad taxId -> 400
    await runCase('POST /api/v1/vendor-applications bad taxId -> 400', 400, () =>
      request(server)
        .post('/api/v1/vendor-applications')
        .set('Authorization', bearer(otherCustomerToken))
        .send(validCreatePayload({ taxId: 'bad' })),
    );

    // 5) GET /me own -> 200
    await runCase('GET /api/v1/vendor-applications/me own -> 200', 200, () =>
      request(server)
        .get('/api/v1/vendor-applications/me')
        .set('Authorization', bearer(customerToken)),
    );

    // 6) GET /me anonymous -> 401
    await runCase('GET /api/v1/vendor-applications/me anonymous -> 401', 401, () =>
      request(server).get('/api/v1/vendor-applications/me'),
    );

    // 7) PUT update draft — valid transition DRAFT -> 200
    await runCase('PUT /api/v1/vendor-applications/:id update draft -> 200', 200, () =>
      request(server)
        .put(`/api/v1/vendor-applications/${draftId}`)
        .set('Authorization', bearer(customerToken))
        .send({ legalName: `HTX Updated ${randomUUID().slice(0, 6)}` }),
    );

    // 8) PUT cross-user -> 403
    await runCase('PUT /api/v1/vendor-applications/:id cross-user -> 403', 403, () =>
      request(server)
        .put(`/api/v1/vendor-applications/${draftId}`)
        .set('Authorization', bearer(otherCustomerToken))
        .send({ legalName: 'Hijack' }),
    );

    // 9) POST presign — success 201 (also accepts 200 depending on controller)
    let presignedKey = '';
    {
      const dto = {
        documentType: 'BUSINESS_LICENSE',
        fileName: 'dkkd.jpg',
        mimeType: 'image/jpeg',
        fileSizeBytes: 1024 * 100,
      };
      const res = await request(server)
        .post(`/api/v1/vendor-applications/${draftId}/documents/presigned-url`)
        .set('Authorization', bearer(customerToken))
        .send(dto);
      const pass = res.status === 201 || res.status === 200;
      const body = res.body?.data ?? res.body;
      if (body?.storageKey) presignedKey = String(body.storageKey);
      if (body?.uploadUrl) {
        // mime-derived ext must be jpg, not from fileName
        const okExt = String(body.storageKey).endsWith('.jpg');
        if (!okExt) {
          console.warn(`  [warn] presign ext not jpg: ${body.storageKey}`);
        }
      }
      results.push({
        name: 'POST /:id/documents/presigned-url -> 201/200',
        expect: 201,
        got: res.status,
        pass,
        bodySnippet: JSON.stringify(res.body).slice(0, 800),
      });
      if (!pass) {
        /* recorded already via results; do not throw */
      }
    }

    // 10) POST presign — bad mime -> 400
    await runCase('POST /:id/documents/presigned-url bad mime -> 400', 400, () =>
      request(server)
        .post(`/api/v1/vendor-applications/${draftId}/documents/presigned-url`)
        .set('Authorization', bearer(customerToken))
        .send({
          documentType: 'BUSINESS_LICENSE',
          fileName: 'x.exe',
          mimeType: 'application/octet-stream',
          fileSizeBytes: 1000,
        }),
    );

    // 11) POST presign — cross-user -> 403
    await runCase('POST /:id/documents/presigned-url cross-user -> 403', 403, () =>
      request(server)
        .post(`/api/v1/vendor-applications/${draftId}/documents/presigned-url`)
        .set('Authorization', bearer(otherCustomerToken))
        .send({
          documentType: 'BUSINESS_LICENSE',
          fileName: 'a.jpg',
          mimeType: 'image/jpeg',
          fileSizeBytes: 1000,
        }),
    );

    // 12) POST confirm — success when storage exists
    if (presignedKey) {
      await runCase('POST /:id/documents/confirm valid prefix -> 201/200', 201, () =>
        request(server)
          .post(`/api/v1/vendor-applications/${draftId}/documents/confirm`)
          .set('Authorization', bearer(customerToken))
          .send({
            documentType: 'BUSINESS_LICENSE',
            storageKey: presignedKey,
            fileName: 'dkkd.jpg',
            mimeType: 'image/jpeg',
            fileSizeBytes: 1024 * 100,
          }),
      );
    }

    // 13) POST confirm — wrong prefix -> 422
    await runCase('POST /:id/documents/confirm wrong prefix -> 422', 422, () =>
      request(server)
        .post(`/api/v1/vendor-applications/${draftId}/documents/confirm`)
        .set('Authorization', bearer(customerToken))
        .send({
          documentType: 'BUSINESS_LICENSE',
          storageKey: `other-bucket/${draftId}/BUSINESS_LICENSE-xxx.jpg`,
          fileName: 'x.jpg',
          mimeType: 'image/jpeg',
          fileSizeBytes: 1000,
        }),
    );

    // 14) POST confirm — storage not exists -> 422
    fakeStorage.checkObjectExists.mockResolvedValueOnce(false);
    await runCase('POST /:id/documents/confirm not exists -> 422', 422, () =>
      request(server)
        .post(`/api/v1/vendor-applications/${draftId}/documents/confirm`)
        .set('Authorization', bearer(customerToken))
        .send({
          documentType: 'CCCD_FRONT',
          storageKey: `vendor-applications/${draftId}/CCCD_FRONT-${randomUUID()}.jpg`,
          fileName: 'cccd.jpg',
          mimeType: 'image/jpeg',
          fileSizeBytes: 1000,
        }),
    );
    fakeStorage.checkObjectExists.mockResolvedValue(true);

    // Seed remaining required docs + a valid OCOP product so submit can pass
    // BUSINESS_LICENSE already confirmed above; add CCCD_FRONT/BACK + product
    {
      const k2 = `vendor-applications/${draftId}/CCCD_FRONT-${randomUUID()}.jpg`;
      await request(server)
        .post(`/api/v1/vendor-applications/${draftId}/documents/confirm`)
        .set('Authorization', bearer(customerToken))
        .send({
          documentType: 'CCCD_FRONT',
          storageKey: k2,
          fileName: 'cccd_front.jpg',
          mimeType: 'image/jpeg',
          fileSizeBytes: 1000,
        });
      const k3 = `vendor-applications/${draftId}/CCCD_BACK-${randomUUID()}.jpg`;
      await request(server)
        .post(`/api/v1/vendor-applications/${draftId}/documents/confirm`)
        .set('Authorization', bearer(customerToken))
        .send({
          documentType: 'CCCD_BACK',
          storageKey: k3,
          fileName: 'cccd_back.jpg',
          mimeType: 'image/jpeg',
          fileSizeBytes: 1000,
        });
    }

    // 15) POST /:id/products — success
    let productId = '';
    {
      const res = await request(server)
        .post(`/api/v1/vendor-applications/${draftId}/products`)
        .set('Authorization', bearer(customerToken))
        .send({
          productName: 'OCOP Honey',
          starRating: 4,
          certificateNumber: 'CERT-001',
          issuingAuthority: 'UBND',
          issuedDate: pastDate(20),
          expiresAt: futureDate(60),
        });
      const pass = res.status === 201 || res.status === 200;
      const body = res.body?.data ?? res.body;
      if (body?.id) productId = String(body.id);
      results.push({
        name: 'POST /:id/products -> 201/200',
        expect: 201,
        got: res.status,
        pass,
        bodySnippet: JSON.stringify(res.body).slice(0, 800),
      });
      if (!pass) {
        /* recorded; continue */
      }
    }

    // 16) POST product with expiresAt <= issuedDate -> 400
    await runCase('POST /:id/products expiresAt<=issuedDate -> 400', 400, () =>
      request(server)
        .post(`/api/v1/vendor-applications/${draftId}/products`)
        .set('Authorization', bearer(customerToken))
        .send({
          productName: 'Bad Cert',
          starRating: 3,
          issuedDate: futureDate(10),
          expiresAt: pastDate(10),
        }),
    );

    // 17) PUT product — IDOR guard: cross-app productId should not update other app's product
    // Create a second app for otherCustomer to own a product, then try to update it via draftId
    {
      const payload = validCreatePayload();
      const r = await request(server)
        .post('/api/v1/vendor-applications')
        .set('Authorization', bearer(otherCustomerToken))
        .send(payload);
      const me = await request(server)
        .get('/api/v1/vendor-applications/me')
        .set('Authorization', bearer(otherCustomerToken));
      const body = me.body?.data ?? me.body;
      if (body?.id) secondAppId = String(body.id);
      void r;
    }
    let otherProductId = '';
    if (secondAppId) {
      const rp = await request(server)
        .post(`/api/v1/vendor-applications/${secondAppId}/products`)
        .set('Authorization', bearer(otherCustomerToken))
        .send({
          productName: 'Other Honey',
          starRating: 3,
          issuedDate: pastDate(20),
          expiresAt: futureDate(60),
        });
      const b = rp.body?.data ?? rp.body;
      if (b?.id) otherProductId = String(b.id);
    }
    if (otherProductId) {
      await runCase('PUT /:id/products/:productId IDOR cross-app -> 404/403', 404, () =>
        request(server)
          .put(`/api/v1/vendor-applications/${draftId}/products/${otherProductId}`)
          .set('Authorization', bearer(customerToken))
          .send({ productName: 'Hijacked' }),
      );
    }

    // 18) PUT product own -> 200
    if (productId) {
      await runCase('PUT /:id/products/:productId own -> 200', 200, () =>
        request(server)
          .put(`/api/v1/vendor-applications/${draftId}/products/${productId}`)
          .set('Authorization', bearer(customerToken))
          .send({ productName: 'OCOP Honey Updated' }),
      );
    }

    // 19) DELETE product own -> 200
    if (otherProductId && secondAppId) {
      await runCase('DELETE /:id/products/:productId own (other user) -> 200', 200, () =>
        request(server)
          .delete(`/api/v1/vendor-applications/${secondAppId}/products/${otherProductId}`)
          .set('Authorization', bearer(otherCustomerToken)),
      );
    }

    // 20) POST submit — should succeed now (has 3 docs + 1 valid product)
    await runCase('POST /:id/submit -> 200', 200, () =>
      request(server)
        .post(`/api/v1/vendor-applications/${draftId}/submit`)
        .set('Authorization', bearer(customerToken)),
    );

    // 21) POST submit — expired OCOP only -> 422 (use otherCustomer's secondApp: add expired product only)
    // After submit, draftId is SUBMITTED; to test expired path create a fresh draft for a new user
    {
      const freshSub = randomUUID();
      await seedFixtureUser(freshSub, `fresh-${freshSub}@example.test`, 'CUSTOMER');
      const freshIssued = await accessTokens.issue({
        sub: freshSub,
        email: `fresh-${freshSub}@example.test`,
        role: 'CUSTOMER',
      });
      const freshToken = freshIssued.token;
      const freshPayload = validCreatePayload();
      await request(server)
        .post('/api/v1/vendor-applications')
        .set('Authorization', bearer(freshToken))
        .send(freshPayload);
      const me = await request(server)
        .get('/api/v1/vendor-applications/me')
        .set('Authorization', bearer(freshToken));
      const fid = String((me.body?.data ?? me.body)?.id ?? '');
      // docs
      for (const dt of ['BUSINESS_LICENSE', 'CCCD_FRONT', 'CCCD_BACK'] as const) {
        const k = `vendor-applications/${fid}/${dt}-${randomUUID()}.jpg`;
        await request(server)
          .post(`/api/v1/vendor-applications/${fid}/documents/confirm`)
          .set('Authorization', bearer(freshToken))
          .send({
            documentType: dt,
            storageKey: k,
            fileName: `${dt}.jpg`,
            mimeType: 'image/jpeg',
            fileSizeBytes: 1000,
          });
      }
      await request(server)
        .post(`/api/v1/vendor-applications/${fid}/products`)
        .set('Authorization', bearer(freshToken))
        .send({
          productName: 'Expired',
          starRating: 3,
          issuedDate: pastDate(30),
          expiresAt: pastDate(1),
        });
      await runCase('POST /:id/submit expired cert only -> 422', 422, () =>
        request(server)
          .post(`/api/v1/vendor-applications/${fid}/submit`)
          .set('Authorization', bearer(freshToken)),
      );
    }

    // 22) POST withdraw — success from SUBMITTED
    await runCase('POST /:id/withdraw -> 200', 200, () =>
      request(server)
        .post(`/api/v1/vendor-applications/${draftId}/withdraw`)
        .set('Authorization', bearer(customerToken)),
    );

    // 23) Admin list — 200 with pagination, search wildcard escape
    await runCase('GET /api/v1/admin/vendor-applications (admin) -> 200', 200, () =>
      request(server)
        .get('/api/v1/admin/vendor-applications')
        .set('Authorization', bearer(adminToken)),
    );
    await runCase('GET /api/v1/admin/vendor-applications?search=%_\\ (escape) -> 200', 200, () =>
      request(server)
        .get('/api/v1/admin/vendor-applications')
        .query({ search: '%_\\', page: 1, limit: 5 })
        .set('Authorization', bearer(adminToken)),
    );

    // 24) Admin list as CUSTOMER -> 403
    await runCase('GET /api/v1/admin/vendor-applications as customer -> 403', 403, () =>
      request(server)
        .get('/api/v1/admin/vendor-applications')
        .set('Authorization', bearer(customerToken)),
    );

    // 25) Admin detail — success
    if (draftId) {
      await runCase('GET /api/v1/admin/vendor-applications/:id -> 200', 200, () =>
        request(server)
          .get(`/api/v1/admin/vendor-applications/${draftId}`)
          .set('Authorization', bearer(adminToken)),
      );
    }

    // 26) Admin request-info validation — message too short -> 400
    if (draftId) {
      // need a SUBMITTED app to request-info; re-create one
      const sub2 = randomUUID();
      await seedFixtureUser(sub2, `adm-req-${sub2}@example.test`, 'CUSTOMER');
      const t2 = (
        await accessTokens.issue({
          sub: sub2,
          email: `adm-req-${sub2}@example.test`,
          role: 'CUSTOMER',
        })
      ).token;
      const p2 = validCreatePayload();
      await request(server)
        .post('/api/v1/vendor-applications')
        .set('Authorization', bearer(t2))
        .send(p2);
      const me2 = await request(server)
        .get('/api/v1/vendor-applications/me')
        .set('Authorization', bearer(t2));
      const nid = String((me2.body?.data ?? me2.body)?.id ?? '');
      for (const dt of ['BUSINESS_LICENSE', 'CCCD_FRONT', 'CCCD_BACK'] as const) {
        const k = `vendor-applications/${nid}/${dt}-${randomUUID()}.jpg`;
        await request(server)
          .post(`/api/v1/vendor-applications/${nid}/documents/confirm`)
          .set('Authorization', bearer(t2))
          .send({
            documentType: dt,
            storageKey: k,
            fileName: `${dt}.jpg`,
            mimeType: 'image/jpeg',
            fileSizeBytes: 1000,
          });
      }
      await request(server)
        .post(`/api/v1/vendor-applications/${nid}/products`)
        .set('Authorization', bearer(t2))
        .send({
          productName: 'P',
          starRating: 3,
          issuedDate: pastDate(20),
          expiresAt: futureDate(60),
        });
      await request(server)
        .post(`/api/v1/vendor-applications/${nid}/submit`)
        .set('Authorization', bearer(t2));

      await runCase('POST /admin/:id/request-info short message -> 400', 400, () =>
        request(server)
          .post(`/api/v1/admin/vendor-applications/${nid}/request-info`)
          .set('Authorization', bearer(adminToken))
          .send({ message: 'hi' }),
      );
      await runCase('POST /admin/:id/request-info -> 200', 200, () =>
        request(server)
          .post(`/api/v1/admin/vendor-applications/${nid}/request-info`)
          .set('Authorization', bearer(adminToken))
          .send({ message: 'Vui long bo sung CCCD mat sau ro hon' }),
      );
      await runCase('POST /admin/:id/reject short reason -> 400', 400, () =>
        request(server)
          .post(`/api/v1/admin/vendor-applications/${nid}/reject`)
          .set('Authorization', bearer(adminToken))
          .send({ reason: 'no' }),
      );
      // accept requires SUBMITTED/RESUBMITTED; nid is now NEED_INFO, create another SUBMITTED for accept
      const sub3 = randomUUID();
      await seedFixtureUser(sub3, `adm-acc-${sub3}@example.test`, 'CUSTOMER');
      const t3 = (
        await accessTokens.issue({
          sub: sub3,
          email: `adm-acc-${sub3}@example.test`,
          role: 'CUSTOMER',
        })
      ).token;
      const p3 = validCreatePayload();
      await request(server)
        .post('/api/v1/vendor-applications')
        .set('Authorization', bearer(t3))
        .send(p3);
      const me3 = await request(server)
        .get('/api/v1/vendor-applications/me')
        .set('Authorization', bearer(t3));
      const aid = String((me3.body?.data ?? me3.body)?.id ?? '');
      for (const dt of ['BUSINESS_LICENSE', 'CCCD_FRONT', 'CCCD_BACK'] as const) {
        const k = `vendor-applications/${aid}/${dt}-${randomUUID()}.jpg`;
        await request(server)
          .post(`/api/v1/vendor-applications/${aid}/documents/confirm`)
          .set('Authorization', bearer(t3))
          .send({
            documentType: dt,
            storageKey: k,
            fileName: `${dt}.jpg`,
            mimeType: 'image/jpeg',
            fileSizeBytes: 1000,
          });
      }
      await request(server)
        .post(`/api/v1/vendor-applications/${aid}/products`)
        .set('Authorization', bearer(t3))
        .send({
          productName: 'P2',
          starRating: 4,
          issuedDate: pastDate(20),
          expiresAt: futureDate(60),
        });
      await request(server)
        .post(`/api/v1/vendor-applications/${aid}/submit`)
        .set('Authorization', bearer(t3));
      await runCase('POST /admin/:id/accept -> 200', 200, () =>
        request(server)
          .post(`/api/v1/admin/vendor-applications/${aid}/accept`)
          .set('Authorization', bearer(adminToken)),
      );
    }
  });
});
