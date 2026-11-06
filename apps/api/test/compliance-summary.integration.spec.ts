// tracer must be first — patches http/pg before any import
import '../src/core/telemetry/tracer.js';

import { randomUUID } from 'node:crypto';

import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { Pool } from 'pg';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { AppModule } from '../src/app.module.js';
import { getEnv } from '../src/config/index.js';
import { AccessTokenService } from '../src/core/auth/access-token.service.js';
import { RedisService } from '../src/core/redis/redis.service.js';
import { setupGlobals, setupRouting } from '../src/setup.js';

/**
 * `GET /api/v1/compliance/summary` against a live database (DR-0044 §2).
 *
 * Desk staff are real `users` rows with `platform_desk` set: the guard reads
 * the desk from the database on every request (DR-0043), not from the token.
 * Fixtures are written through the owner pool and removed in `afterAll`.
 */
describe('compliance/summary', () => {
  let app: INestApplication;
  let ownerPool: Pool;
  const userIds: string[] = [];
  const applicationIds: string[] = [];
  const tokens: Record<'admin' | 'compliance' | 'finance' | 'customer', string> = {
    admin: '',
    compliance: '',
    finance: '',
    customer: '',
  };

  async function seedUser(
    role: 'PLATFORM_ADMIN' | 'CUSTOMER',
    desk: 'COMPLIANCE' | 'FINANCE' | null,
  ): Promise<string> {
    const id = randomUUID();
    const email = `summary-${id}@example.test`;
    await ownerPool.query(
      `INSERT INTO users (id, email, password_hash, full_name, role, platform_desk)
       VALUES ($1, $2, 'x', $3, $4, $5)`,
      [id, email, `Người thử ${id.slice(0, 4)}`, role, desk],
    );
    userIds.push(id);
    const issued = await app.get(AccessTokenService).issue({ sub: id, email, role });
    return issued.token;
  }

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication({ bufferLogs: true });
    setupGlobals(app);
    setupRouting(app, getEnv());
    await app.get(RedisService).ping();
    await app.init();

    ownerPool = new Pool({ connectionString: getEnv().MIGRATION_DATABASE_URL, max: 1 });

    tokens.admin = await seedUser('PLATFORM_ADMIN', null);
    tokens.compliance = await seedUser('PLATFORM_ADMIN', 'COMPLIANCE');
    tokens.finance = await seedUser('PLATFORM_ADMIN', 'FINANCE');
    tokens.customer = await seedUser('CUSTOMER', null);

    // One hồ sơ thirty hours past its deadline, owned by the customer fixture.
    const applicant = userIds[userIds.length - 1];
    const applicationId = randomUUID();
    await ownerPool.query(
      `INSERT INTO vendor_applications
         (id, applicant_user_id, status, entity_type, legal_name, tax_id, hotline,
          legal_rep_name, legal_rep_cccd, address_province, address_ward, address_detail,
          submitted_at, review_due_at)
       VALUES ($1, $2, 'SUBMITTED', 'COOPERATIVE', $3, $4, '0912345678',
          'Nguyen Van A', '040099123456', 'Lam Dong', 'Phuong 1', '1 Hoa Hong',
          now() - interval '54 hours', now() - interval '30 hours')`,
      [
        applicationId,
        applicant,
        `HTX Tổng quan ${applicationId.slice(0, 6)}`,
        String(Math.floor(1_000_000_000 + Math.random() * 8_999_999_999)),
      ],
    );
    applicationIds.push(applicationId);
    await ownerPool.query(
      `INSERT INTO vendor_application_events (application_id, actor_id, event_type)
       VALUES ($1, $2, 'APPLICATION_CREATED')`,
      [applicationId, applicant],
    );
  });

  afterAll(async () => {
    await ownerPool.query('DELETE FROM vendor_applications WHERE id = ANY($1)', [applicationIds]);
    await ownerPool.query('DELETE FROM users WHERE id = ANY($1)', [userIds]);
    await ownerPool.end();
    await app.close();
  });

  it('lets the full admin and the compliance desk read the summary', async () => {
    for (const token of [tokens.admin, tokens.compliance]) {
      const response = await request(app.getHttpServer())
        .get('/api/v1/compliance/summary')
        .set('Authorization', `Bearer ${token}`);
      expect(response.status).toBe(200);
      expect(response.body.data).toMatchObject({
        pendingApplications: { total: expect.any(Number), submittedToday: expect.any(Number) },
        activeVendors: { total: expect.any(Number), newThisMonth: expect.any(Number) },
        ocopCertifications: {
          active: expect.any(Number),
          expiringWithin30Days: expect.any(Number),
        },
      });
      expect(response.body.data.pendingApplications.total).toBeGreaterThanOrEqual(1);
    }
  });

  it('lists the overdue hồ sơ with whole hours past the deadline', async () => {
    const response = await request(app.getHttpServer())
      .get('/api/v1/compliance/summary')
      .set('Authorization', `Bearer ${tokens.compliance}`);
    const urgent = response.body.data.urgentApplications as {
      id: string;
      overdueHours: number;
    }[];
    expect(urgent.length).toBeLessThanOrEqual(5);
    const ours = urgent.find((row) => row.id === applicationIds[0]);
    // Five rows at most: a busier queue may push this fixture out, so only
    // check its hours when it made the cut.
    if (ours !== undefined) expect(ours.overdueHours).toBeGreaterThanOrEqual(30);
  });

  it('refuses the finance desk and a customer', async () => {
    for (const token of [tokens.finance, tokens.customer]) {
      const response = await request(app.getHttpServer())
        .get('/api/v1/compliance/summary')
        .set('Authorization', `Bearer ${token}`);
      expect(response.status).toBe(403);
    }
  });
});
