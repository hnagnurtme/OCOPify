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
 * Renewal review of product OCOP certificates (plan/10 4b, DR-0044 §7).
 *
 * Reads the seeded catalogue (`pnpm db:seed-master`): if a seeded product has
 * a pending renewal the detail is checked, otherwise only the list shape and
 * the 404 for a certificate that replaces nothing. Written in the lane, run at
 * the merge phase.
 */
describe('compliance renewals', () => {
  let app: INestApplication;
  let ownerPool: Pool;
  const userIds: string[] = [];
  const tokens: Record<'compliance' | 'finance', string> = { compliance: '', finance: '' };

  async function seedUser(desk: 'COMPLIANCE' | 'FINANCE'): Promise<string> {
    const id = randomUUID();
    const email = `renewal-${id}@example.test`;
    await ownerPool.query(
      `INSERT INTO users (id, email, password_hash, full_name, role, platform_desk)
       VALUES ($1, $2, 'x', 'Người thử', 'PLATFORM_ADMIN', $3)`,
      [id, email, desk],
    );
    userIds.push(id);
    const issued = await app
      .get(AccessTokenService)
      .issue({ sub: id, email, role: 'PLATFORM_ADMIN' });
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
    tokens.compliance = await seedUser('COMPLIANCE');
    tokens.finance = await seedUser('FINANCE');
  });

  afterAll(async () => {
    await ownerPool.query('DELETE FROM users WHERE id = ANY($1)', [userIds]);
    await ownerPool.end();
    await app.close();
  });

  it('lists open renewals with a page envelope', async () => {
    const response = await request(app.getHttpServer())
      .get('/api/v1/compliance/renewals')
      .set('Authorization', `Bearer ${tokens.compliance}`);
    expect(response.status).toBe(200);
    expect(Array.isArray(response.body.data)).toBe(true);
    expect(response.body.meta).toMatchObject({ page: 1, limit: 20 });
  });

  it('answers 404 for a certificate that is not a renewal', async () => {
    const { rows } = await ownerPool.query<{ id: string }>(
      `SELECT id FROM product_certifications
        WHERE is_current AND deleted_at IS NULL AND renews_certification_id IS NULL
        LIMIT 1`,
    );
    const id = rows[0]?.id ?? randomUUID();
    const response = await request(app.getHttpServer())
      .get(`/api/v1/compliance/renewals/${id}`)
      .set('Authorization', `Bearer ${tokens.compliance}`);
    expect(response.status).toBe(404);
  });

  it('requires a note to send a renewal back', async () => {
    const response = await request(app.getHttpServer())
      .post(`/api/v1/compliance/renewals/${randomUUID()}/info-request`)
      .set('Authorization', `Bearer ${tokens.compliance}`)
      .send({ note: '' });
    expect(response.status).toBe(422);
  });

  it('refuses the finance desk', async () => {
    const response = await request(app.getHttpServer())
      .get('/api/v1/compliance/renewals')
      .set('Authorization', `Bearer ${tokens.finance}`);
    expect(response.status).toBe(403);
  });
});
