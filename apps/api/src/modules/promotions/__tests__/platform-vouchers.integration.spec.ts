import { randomUUID } from 'node:crypto';

import { Test, type TestingModule } from '@nestjs/testing';
import { drizzle } from 'drizzle-orm/node-postgres';
import { ClsModule } from 'nestjs-cls';
import { PinoLogger } from 'nestjs-pino';
import { Pool } from 'pg';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import { getEnv } from '@/config/index.js';
import { DATABASE } from '@/core/database/drizzle.module.js';
import * as schema from '@/core/database/schema/index.js';
import { TransactionManager } from '@/core/database/transaction.manager.js';
import {
  PlatformVoucherHasUsageError,
  PlatformVoucherLockedError,
} from '@/modules/promotions/errors/platform-voucher.errors.js';
import { PlatformVouchersRepository } from '@/modules/promotions/platform-vouchers.repository.js';
import { PlatformVouchersService } from '@/modules/promotions/platform-vouchers.service.js';

/**
 * The monthly promotion budget (Q35) and the post-redemption edit rule (Q36)
 * against a real Postgres, as the runtime role `boilerplate_app` through
 * `TransactionManager` — never as the owner, which the policies do not bind
 * (docs/rules/08-testing.md C2).
 */
const env = getEnv();

const suffix = randomUUID().slice(0, 8).toUpperCase();
const adminUser = { id: randomUUID(), email: `pvb-admin-${suffix}@ocopify.test` };
// A month far from any real data, unique per run so a rerun after a crash
// cannot collide with rows the crash left behind.
const month = `20${String(70 + Math.floor(Math.random() * 29))}-${String(1 + Math.floor(Math.random() * 12)).padStart(2, '0')}`;
const monthStart = `${month}-01`;
const usedVoucher = { id: randomUUID(), code: `PVB-USED-${suffix}` };

let appPool: Pool;
let ownerPool: Pool;
let moduleRef: TestingModule;
let service: PlatformVouchersService;

beforeAll(async () => {
  appPool = new Pool({ connectionString: env.DATABASE_URL, max: 4 });
  ownerPool = new Pool({ connectionString: env.MIGRATION_DATABASE_URL, max: 1 });

  await ownerPool.query(
    `INSERT INTO users (id, email, password_hash, full_name, role)
     VALUES ($1, $2, 'x', 'PVB Admin', 'PLATFORM_ADMIN')`,
    [adminUser.id, adminUser.email],
  );
  await ownerPool.query(
    `INSERT INTO platform_vouchers
       (id, code, title, discount_type, discount_value, usage_limit, used_count, starts_at, expires_at)
     VALUES ($1, $2, 'Giảm 50k', 'FIXED_AMOUNT', 50000, 10, 3, now() - interval '1 day',
             now() + interval '30 days')`,
    [usedVoucher.id, usedVoucher.code],
  );

  moduleRef = await Test.createTestingModule({
    imports: [ClsModule.forRoot()],
    providers: [
      TransactionManager,
      PlatformVouchersRepository,
      PlatformVouchersService,
      { provide: DATABASE, useValue: drizzle(appPool, { schema, casing: 'snake_case' }) },
      { provide: PinoLogger, useValue: { setContext: vi.fn(), warn: vi.fn() } },
    ],
  }).compile();

  service = moduleRef.get(PlatformVouchersService);
});

afterAll(async () => {
  await moduleRef.close();
  await ownerPool.query('DELETE FROM audit_logs WHERE actor_id = $1', [adminUser.id]);
  await ownerPool.query('DELETE FROM platform_promotion_budgets WHERE month = $1', [monthStart]);
  await ownerPool.query('DELETE FROM platform_vouchers WHERE id = $1', [usedVoucher.id]);
  await ownerPool.query('DELETE FROM users WHERE id = $1', [adminUser.id]);
  await Promise.all([appPool.end(), ownerPool.end()]);
});

describe('PlatformVouchersService.setBudget — ngân sách toàn sàn theo tháng (Q35)', () => {
  it('stats trả allocatedMinor null khi tháng chưa đặt ngân sách', async () => {
    const stats = await service.getStats(month, adminUser.id);
    expect(stats.budget.allocatedMinor).toBeNull();
  });

  it('tạo ngân sách tháng, ghi audit, và stats đọc lại đúng số', async () => {
    const saved = await service.setBudget(month, 100_000_000, adminUser.id);
    expect(saved).toMatchObject({ month, amountMinor: 100_000_000 });

    const stats = await service.getStats(month, adminUser.id);
    expect(stats.budget.allocatedMinor).toBe(100_000_000);

    const { rows } = await ownerPool.query<{ before_state: unknown; after_state: unknown }>(
      `SELECT before_state, after_state FROM audit_logs
       WHERE actor_id = $1 AND action = 'PLATFORM_PROMOTION_BUDGET_SET'
         AND resource_type = 'PlatformPromotionBudget' AND resource_id = $2`,
      [adminUser.id, monthStart],
    );
    expect(rows).toHaveLength(1);
    expect(rows[0]?.before_state).toBeNull();
    expect(rows[0]?.after_state).toEqual({ month, amountMinor: 100_000_000 });
  });

  it('PUT lần hai thay giá trị cũ, vẫn một dòng, audit ghi giá trị trước', async () => {
    await service.setBudget(month, 40_000_000, adminUser.id);

    const { rows } = await ownerPool.query<{ amount_minor: string; updated_by_user_id: string }>(
      'SELECT amount_minor, updated_by_user_id FROM platform_promotion_budgets WHERE month = $1',
      [monthStart],
    );
    expect(rows).toHaveLength(1);
    expect(Number(rows[0]?.amount_minor)).toBe(40_000_000);
    expect(rows[0]?.updated_by_user_id).toBe(adminUser.id);

    const audits = await ownerPool.query<{ before_state: unknown }>(
      `SELECT before_state FROM audit_logs
       WHERE actor_id = $1 AND action = 'PLATFORM_PROMOTION_BUDGET_SET'
       ORDER BY created_at DESC, id DESC LIMIT 1`,
      [adminUser.id],
    );
    expect(audits.rows[0]?.before_state).toEqual({ month, amountMinor: 100_000_000 });
  });

  it('mode customer không đọc cũng không ghi được bảng ngân sách (RLS)', async () => {
    const client = await appPool.connect();
    try {
      await client.query('BEGIN');
      await client.query(
        `SELECT set_config('app.access_mode', 'customer', true),
                set_config('app.user_id', $1, true)`,
        [adminUser.id],
      );
      const read = await client.query('SELECT 1 FROM platform_promotion_budgets WHERE month = $1', [
        monthStart,
      ]);
      expect(read.rowCount).toBe(0);
      await expect(
        client.query(
          `INSERT INTO platform_promotion_budgets (month, amount_minor, updated_by_user_id)
           VALUES ('2069-01-01', 1, $1)`,
          [adminUser.id],
        ),
      ).rejects.toMatchObject({ code: '42501' });
    } finally {
      await client.query('ROLLBACK');
      client.release();
    }
  });
});

describe('PlatformVouchersService.update — voucher đã có lượt dùng (Q36)', () => {
  it('cho sửa tên và mô tả, ghi audit', async () => {
    const view = await service.update(
      usedVoucher.id,
      { title: 'Giảm 60k', description: 'Áp dụng toàn sàn' },
      adminUser.id,
    );

    expect(view).toMatchObject({ title: 'Giảm 60k', description: 'Áp dụng toàn sàn' });
    expect(view.lockedFields).not.toContain('title');
    expect(view.lockedFields).not.toContain('description');
    expect(view.lockedFields).toContain('discountValue');

    const { rows } = await ownerPool.query(
      `SELECT 1 FROM audit_logs
       WHERE actor_id = $1 AND action = 'PLATFORM_VOUCHER_UPDATED' AND resource_id = $2`,
      [adminUser.id, usedVoucher.id],
    );
    expect(rows).toHaveLength(1);
  });

  it('vẫn khoá giá trị giảm và không xoá được', async () => {
    await expect(
      service.update(usedVoucher.id, { discountValue: 1 }, adminUser.id),
    ).rejects.toBeInstanceOf(PlatformVoucherLockedError);
    await expect(service.remove(usedVoucher.id, adminUser.id)).rejects.toBeInstanceOf(
      PlatformVoucherHasUsageError,
    );
  });
});
