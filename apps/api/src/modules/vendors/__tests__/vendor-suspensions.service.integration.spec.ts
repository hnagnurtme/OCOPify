import { randomUUID } from 'node:crypto';

import { drizzle } from 'drizzle-orm/node-postgres';
import type { ClsService } from 'nestjs-cls';
import type { PinoLogger } from 'nestjs-pino';
import { Pool } from 'pg';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import { getEnv, type AppConfig } from '@/config/index.js';
import { passThroughCache } from '@/core/cache/__tests__/cache.test-double.js';
import type { AppDatabase } from '@/core/database/drizzle.module.js';
import type { AppClsStore } from '@/core/database/request-context.js';
import * as schema from '@/core/database/schema/index.js';
import { TransactionManager } from '@/core/database/transaction.manager.js';
import type { MailService } from '@/core/mail/mail.service.js';
import type { StorageProvider } from '@/integrations/storage/storage.interface.js';
import type { MediaService } from '@/modules/media/index.js';
import { VendorSuspensionsRepository } from '@/modules/vendors/vendor-suspensions.repository.js';
import { VendorSuspensionsService } from '@/modules/vendors/vendor-suspensions.service.js';
import { VendorsRepository } from '@/modules/vendors/vendors.repository.js';
import { VendorsService } from '@/modules/vendors/vendors.service.js';

/**
 * Suspend and lift end to end against the real tables, through the real
 * `TransactionManager` as `boilerplate_app` in admin mode — the RLS policy of
 * `vendor_suspensions` has no other branch, and the owner role would pass while
 * proving nothing (docs/rules/08-testing.md C2). Fixtures are seeded as owner.
 *
 * The shop is `READY_FOR_SALE` but has no accepted onboarding application, so
 * reopening after the lift must fail one of the selling conditions: that is the
 * "stays OFFLINE and says why" branch of plan/09 §3.3.
 */
const env = getEnv();
const suffix = randomUUID().slice(0, 8);
const ids = { vendor: randomUUID(), admin: randomUUID(), owner: randomUUID() };

let appPool: Pool;
let ownerPool: Pool;
let service: VendorSuspensionsService;
let vendorsService: VendorsService;
const sendNotificationMail = vi.fn().mockResolvedValue(true);

async function vendorStatus(): Promise<string> {
  const { rows } = await ownerPool.query<{ operational_status: string }>(
    'SELECT operational_status FROM vendors WHERE id = $1',
    [ids.vendor],
  );
  return rows[0]?.operational_status ?? 'missing';
}

beforeAll(async () => {
  appPool = new Pool({ connectionString: env.DATABASE_URL, max: 2 });
  ownerPool = new Pool({ connectionString: env.MIGRATION_DATABASE_URL, max: 1 });

  await ownerPool.query(
    `INSERT INTO vendors (id, name, slug, is_active, operational_status)
     VALUES ($1, $2, $3, true, 'READY_FOR_SALE')`,
    [ids.vendor, `HTX Khoá ${suffix}`, `susp-svc-${suffix}`],
  );
  // A VENDOR_ADMIN must name its shop (`ck_users_vendor_role`), so the shop first.
  await ownerPool.query(
    `INSERT INTO users (id, email, password_hash, full_name, role, vendor_id) VALUES
       ($1, $3, 'x', 'Quản trị', 'PLATFORM_ADMIN', NULL),
       ($2, $4, 'x', 'Chủ nhiệm', 'VENDOR_ADMIN', $5)`,
    [
      ids.admin,
      ids.owner,
      `susp-admin-${suffix}@example.test`,
      `susp-owner-${suffix}@example.test`,
      ids.vendor,
    ],
  );
  await ownerPool.query(
    `INSERT INTO vendor_memberships (user_id, vendor_id, role, status) VALUES ($1, $2, 'OWNER', 'ACTIVE')`,
    [ids.owner, ids.vendor],
  );

  const db: AppDatabase = drizzle(appPool, { schema, casing: 'snake_case' });
  const txManager = new TransactionManager(
    db,
    {} as unknown as ClsService<AppClsStore>,
    { setContext: vi.fn(), warn: vi.fn() } as unknown as PinoLogger,
  );
  const cache = passThroughCache();
  vendorsService = new VendorsService(
    new VendorsRepository(),
    txManager,
    { getPublicUrl: vi.fn() } as unknown as StorageProvider,
    { requirePublicImages: vi.fn() } as unknown as MediaService,
    cache,
  );
  service = new VendorSuspensionsService(
    new VendorSuspensionsRepository(),
    vendorsService,
    txManager,
    cache,
    { sendNotificationMail } as unknown as MailService,
    { appName: 'OCOPify' } as unknown as AppConfig,
  );
});

afterAll(async () => {
  await ownerPool.query('DELETE FROM audit_logs WHERE vendor_id = $1', [ids.vendor]);
  await ownerPool.query('DELETE FROM vendor_suspensions WHERE vendor_id = $1', [ids.vendor]);
  await ownerPool.query('DELETE FROM users WHERE id = ANY($1)', [[ids.admin, ids.owner]]);
  await ownerPool.query('DELETE FROM vendors WHERE id = $1', [ids.vendor]);
  await appPool.end();
  await ownerPool.end();
});

describe('vendor suspension, end to end', () => {
  it('suspends, refuses early lift and reopen, then lifts and keeps the shop OFFLINE', async () => {
    const created = await service.suspend(ids.vendor, ids.admin, { reason: 'Tỷ lệ huỷ 13,4%' });

    expect(await vendorStatus()).toBe('OFFLINE');
    expect(Date.parse(created.minLiftedAt) - Date.parse(created.startsAt)).toBe(7 * 86_400_000);

    const audit = await ownerPool.query<{ action: string; actor_id: string }>(
      'SELECT action, actor_id FROM audit_logs WHERE vendor_id = $1 ORDER BY created_at',
      [ids.vendor],
    );
    expect(audit.rows).toEqual([{ action: 'VENDOR_SUSPENDED', actor_id: ids.admin }]);

    const notices = await ownerPool.query<{ category: string; reference_id: string }>(
      'SELECT category, reference_id FROM user_notifications WHERE user_id = $1',
      [ids.owner],
    );
    expect(notices.rows).toEqual([
      { category: 'SYSTEM', reference_id: `vendor-suspension:${created.id}` },
    ]);
    expect(sendNotificationMail).toHaveBeenCalledWith(
      expect.objectContaining({ toEmail: `susp-owner-${suffix}@example.test` }),
    );

    await expect(
      service.suspend(ids.vendor, ids.admin, { reason: 'Lần hai' }),
    ).rejects.toMatchObject({ status: 409, code: 'VENDOR_ALREADY_SUSPENDED' });

    await expect(
      vendorsService.updateOperation(ids.vendor, ids.admin, {
        operationalStatus: 'READY_FOR_SALE',
      }),
    ).rejects.toMatchObject({ status: 409, code: 'VENDOR_SUSPENDED' });

    await expect(service.lift(ids.vendor, ids.admin, { note: 'Sớm' })).rejects.toMatchObject({
      status: 409,
      code: 'VENDOR_SUSPENSION_TOO_EARLY',
    });

    // Eight days pass.
    await ownerPool.query(
      `UPDATE vendor_suspensions
          SET starts_at = now() - interval '8 days', min_lifted_at = now() - interval '1 day'
        WHERE id = $1`,
      [created.id],
    );

    const lifted = await service.lift(ids.vendor, ids.admin, { note: 'Đã khắc phục' });

    expect(lifted.suspension.liftedAt).not.toBeNull();
    expect(lifted.suspension.liftNote).toBe('Đã khắc phục');
    expect(lifted.reopened).toBe(false);
    expect(lifted.operationalStatus).toBe('OFFLINE');
    expect(lifted.reopenBlockedReason).toEqual(expect.any(String));
    expect(await vendorStatus()).toBe('OFFLINE');

    const after = await ownerPool.query<{ action: string }>(
      'SELECT action FROM audit_logs WHERE vendor_id = $1 ORDER BY created_at',
      [ids.vendor],
    );
    expect(after.rows.map((row) => row.action)).toEqual([
      'VENDOR_SUSPENDED',
      'VENDOR_SUSPENSION_LIFTED',
    ]);

    await expect(service.lift(ids.vendor, ids.admin, {})).rejects.toMatchObject({
      status: 409,
      code: 'VENDOR_NOT_SUSPENDED',
    });
  });
});
