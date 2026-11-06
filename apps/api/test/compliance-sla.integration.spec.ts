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
import { ComplianceSlaService } from '../src/modules/vendor-applications/compliance-sla.service.js';
import { setupGlobals, setupRouting } from '../src/setup.js';

/**
 * SLA backlog, triage and escalation of the compliance desk against a live
 * database (plan/10 4a, DR-0044 §6). Written in the lane, run at the merge
 * phase: the local Postgres is shared with the other desk lanes.
 */
describe('compliance SLA backlog', () => {
  let app: INestApplication;
  let ownerPool: Pool;
  const userIds: string[] = [];
  const applicationIds: string[] = [];
  const ids = { compliance: '', applicant: '' };
  const tokens: Record<'admin' | 'compliance' | 'finance', string> = {
    admin: '',
    compliance: '',
    finance: '',
  };

  async function seedUser(
    role: 'PLATFORM_ADMIN' | 'CUSTOMER',
    desk: 'COMPLIANCE' | 'FINANCE' | null,
  ): Promise<{ id: string; token: string }> {
    const id = randomUUID();
    const email = `sla-${id}@example.test`;
    await ownerPool.query(
      `INSERT INTO users (id, email, password_hash, full_name, role, platform_desk)
       VALUES ($1, $2, 'x', $3, $4, $5)`,
      [id, email, `Người thử ${id.slice(0, 4)}`, role, desk],
    );
    userIds.push(id);
    const issued = await app.get(AccessTokenService).issue({ sub: id, email, role });
    return { id, token: issued.token };
  }

  async function seedApplication(overdueHours: number): Promise<string> {
    const id = randomUUID();
    await ownerPool.query(
      `INSERT INTO vendor_applications
         (id, applicant_user_id, status, entity_type, legal_name, tax_id, hotline,
          legal_rep_name, legal_rep_cccd, address_province, address_ward, address_detail,
          submitted_at, review_due_at)
       VALUES ($1, $2, 'SUBMITTED', 'COOPERATIVE', $3, $4, '0912345678',
          'Nguyen Van A', '040099123456', 'Lam Dong', 'Phuong 1', '1 Hoa Hong',
          now() - make_interval(hours => $5 + 24), now() - make_interval(hours => $5))`,
      [
        id,
        ids.applicant,
        `HTX SLA ${id.slice(0, 6)}`,
        String(Math.floor(1_000_000_000 + Math.random() * 8_999_999_999)),
        overdueHours,
      ],
    );
    applicationIds.push(id);
    return id;
  }

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication({ bufferLogs: true });
    setupGlobals(app);
    setupRouting(app, getEnv());
    await app.get(RedisService).ping();
    await app.init();

    ownerPool = new Pool({ connectionString: getEnv().MIGRATION_DATABASE_URL, max: 1 });

    tokens.admin = (await seedUser('PLATFORM_ADMIN', null)).token;
    const compliance = await seedUser('PLATFORM_ADMIN', 'COMPLIANCE');
    tokens.compliance = compliance.token;
    ids.compliance = compliance.id;
    tokens.finance = (await seedUser('PLATFORM_ADMIN', 'FINANCE')).token;
    ids.applicant = (await seedUser('CUSTOMER', null)).id;
  });

  afterAll(async () => {
    await ownerPool.query('DELETE FROM audit_logs WHERE resource_id = ANY($1)', [applicationIds]);
    await ownerPool.query('DELETE FROM vendor_applications WHERE id = ANY($1)', [applicationIds]);
    await ownerPool.query('DELETE FROM users WHERE id = ANY($1)', [userIds]);
    await ownerPool.end();
    await app.close();
  });

  it('lists an overdue hồ sơ in its band and counts it', async () => {
    const id = await seedApplication(30);
    const list = await request(app.getHttpServer())
      .get('/api/v1/compliance/sla-backlog')
      .query({ overdue: 'FROM_24H_TO_72H', escalation: 'NOT_ESCALATED', limit: 100 })
      .set('Authorization', `Bearer ${tokens.compliance}`);
    expect(list.status).toBe(200);
    const row = (list.body.data as { id: string; overdueMinutes: number }[]).find(
      (item) => item.id === id,
    );
    expect(row?.overdueMinutes).toBeGreaterThanOrEqual(30 * 60);

    const stats = await request(app.getHttpServer())
      .get('/api/v1/compliance/sla-backlog/stats')
      .set('Authorization', `Bearer ${tokens.compliance}`);
    expect(stats.status).toBe(200);
    expect(stats.body.data.backlog).toBeGreaterThanOrEqual(1);
  });

  it('triages a hồ sơ to a desk reviewer and refuses a finance one', async () => {
    const id = await seedApplication(26);
    const ok = await request(app.getHttpServer())
      .patch(`/api/v1/compliance/applications/${id}/triage`)
      .set('Authorization', `Bearer ${tokens.compliance}`)
      .send({ assignedReviewerId: ids.compliance, severity: 'HIGH', reviewHoldStatus: 'ON_HOLD' });
    expect(ok.status).toBe(200);
    expect(ok.body.data).toMatchObject({
      severity: 'HIGH',
      reviewHoldStatus: 'ON_HOLD',
      assignedReviewer: { id: ids.compliance },
    });

    const financeUser = userIds[2];
    const refused = await request(app.getHttpServer())
      .patch(`/api/v1/compliance/applications/${id}/triage`)
      .set('Authorization', `Bearer ${tokens.compliance}`)
      .send({ assignedReviewerId: financeUser });
    expect(refused.status).toBe(422);
  });

  it('escalates selected hồ sơ once and skips the repeat', async () => {
    const id = await seedApplication(50);
    const first = await request(app.getHttpServer())
      .post('/api/v1/compliance/applications/escalation')
      .set('Authorization', `Bearer ${tokens.compliance}`)
      .send({ applicationIds: [id] });
    expect(first.status).toBe(200);
    expect(first.body.data).toEqual({ escalatedIds: [id], skippedIds: [] });

    const second = await request(app.getHttpServer())
      .post('/api/v1/compliance/applications/escalation')
      .set('Authorization', `Bearer ${tokens.compliance}`)
      .send({ applicationIds: [id] });
    expect(second.body.data).toEqual({ escalatedIds: [], skippedIds: [id] });

    const { rows } = await ownerPool.query<{ escalated_to: string | null }>(
      'SELECT escalated_to FROM vendor_applications WHERE id = $1',
      [id],
    );
    expect(rows[0]?.escalated_to).not.toBeNull();
  });

  it('the 17:00 run escalates a hồ sơ more than 48 hours late at the cutoff', async () => {
    // Due 100 hours ago: past 48 hours at any 17:00 within the last two days.
    const id = await seedApplication(100);
    await app.get(ComplianceSlaService).runScheduledEscalation(new Date());
    const { rows } = await ownerPool.query<{ escalated_at: Date | null }>(
      'SELECT escalated_at FROM vendor_applications WHERE id = $1',
      [id],
    );
    expect(rows[0]?.escalated_at).not.toBeNull();
  });

  it('refuses the finance desk', async () => {
    for (const path of ['/api/v1/compliance/sla-backlog', '/api/v1/compliance/reviewers']) {
      const response = await request(app.getHttpServer())
        .get(path)
        .set('Authorization', `Bearer ${tokens.finance}`);
      expect(response.status).toBe(403);
    }
  });
});
