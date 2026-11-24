import { randomUUID } from 'node:crypto';

import { Test, type TestingModule } from '@nestjs/testing';
import { drizzle } from 'drizzle-orm/node-postgres';
import { ClsModule } from 'nestjs-cls';
import { PinoLogger } from 'nestjs-pino';
import { Pool } from 'pg';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import { AppConfig } from '@/config/index.js';
import { getEnv } from '@/config/index.js';
import { DATABASE } from '@/core/database/drizzle.module.js';
import * as schema from '@/core/database/schema/index.js';
import { TransactionManager } from '@/core/database/transaction.manager.js';
import { MailService } from '@/core/mail/mail.service.js';
import { STORAGE_PROVIDER } from '@/integrations/storage/storage.interface.js';
import { ApplicationProductSeeder } from '@/modules/products/index.js';
import { ApplicationBrandingService } from '@/modules/vendor-applications/application-branding.service.js';
import { ApplicationProductSeedingService } from '@/modules/vendor-applications/application-product-seeding.service.js';
import { ApplicationProductsBackfillService } from '@/modules/vendor-applications/scripts/application-products-backfill.service.js';
import { VendorApplicationReviewService } from '@/modules/vendor-applications/vendor-application-review.service.js';
import { VendorApplicationMapper } from '@/modules/vendor-applications/vendor-application.mapper.js';
import { VendorApplicationsRepository } from '@/modules/vendor-applications/vendor-applications.repository.js';

/**
 * DR-0055 §1 against a real Postgres as `boilerplate_app`: accepting an
 * application seeds one DRAFT product and one VERIFIED current certificate per
 * preliminary product, a failing seeder leaves no vendor behind, and the
 * backfill selects an old accepted application once. Storage is a double: no
 * object is copied.
 */
const env = getEnv();
const suffix = randomUUID();
const region = { id: randomUUID(), code: `R${suffix.slice(0, 6)}` };
const province = { id: randomUUID(), code: `P${suffix.slice(0, 6)}`, name: `Tỉnh IT ${suffix}` };
const admin = { id: randomUUID(), email: `seed-admin-${suffix}@ocopify.test` };
const applicant = { id: randomUUID(), email: `seed-applicant-${suffix}@ocopify.test` };

let appPool: Pool;
let ownerPool: Pool;
let moduleRef: TestingModule;
let review: VendorApplicationReviewService;
let backfill: ApplicationProductsBackfillService;
const applicationIds: string[] = [];
const vendorIds: string[] = [];

const copyObject = vi.fn().mockResolvedValue(undefined);
const deleteObject = vi.fn().mockResolvedValue(undefined);

async function insertApplication(options: {
  status: 'SUBMITTED' | 'ACCEPTED';
  taxId: string;
  vendorId?: string;
  products?: number;
}): Promise<string> {
  const id = randomUUID();
  applicationIds.push(id);
  await ownerPool.query(
    `INSERT INTO vendor_applications
       (id, applicant_user_id, status, entity_type, legal_name, tax_id, hotline, legal_rep_name,
        legal_rep_cccd, address_province, address_ward, address_detail, reviewed_by_user_id,
        approved_vendor_id)
     VALUES ($1, $2, $3, 'COOPERATIVE', 'HTX Seed IT', $4, '0900000000', 'Người đại diện',
             '012345678901', $5, 'Phường 1', 'Số 1', $6, $7)`,
    [
      id,
      applicant.id,
      options.status,
      options.taxId,
      province.name,
      options.status === 'ACCEPTED' ? admin.id : null,
      options.vendorId ?? null,
    ],
  );
  for (let index = 0; index < (options.products ?? 2); index += 1) {
    const documentId = randomUUID();
    await ownerPool.query(
      `INSERT INTO vendor_application_documents
         (id, application_id, document_type, storage_key, file_name, mime_type, file_size_bytes)
       VALUES ($1, $2, 'OCOP_CERTIFICATE', $3, 'qd.pdf', 'application/pdf', 1234)`,
      [documentId, id, `vendor-applications/${id}/${documentId}.pdf`],
    );
    await ownerPool.query(
      `INSERT INTO vendor_application_products
         (application_id, product_name, star_rating, certificate_number, issuing_authority,
          issued_date, expires_at, document_file_id)
       VALUES ($1, $2, 4, $3, 'UBND tỉnh', now() - interval '1 year', now() + interval '2 years', $4)`,
      [id, `Sản phẩm ${String(index + 1)}`, `QD-${String(index + 1)}`, documentId],
    );
  }
  return id;
}

async function count(sql: string, params: unknown[]): Promise<number> {
  const { rows } = await ownerPool.query<{ n: string }>(sql, params);
  return Number(rows[0]?.n ?? 0);
}

beforeAll(async () => {
  appPool = new Pool({ connectionString: env.DATABASE_URL, max: 4 });
  ownerPool = new Pool({ connectionString: env.MIGRATION_DATABASE_URL, max: 1 });

  await ownerPool.query(
    `INSERT INTO regions (id, code, slug, name, is_active) VALUES ($1, $2, $3, 'Seed Region', true)`,
    [region.id, region.code, `seed-region-${suffix}`],
  );
  await ownerPool.query(
    `INSERT INTO provinces (id, code, name, region_id, is_active) VALUES ($1, $2, $3, $4, true)`,
    [province.id, province.code, province.name, region.id],
  );
  await ownerPool.query(
    `INSERT INTO users (id, email, password_hash, full_name, role)
     VALUES ($1, $2, 'x', 'Seed Admin', 'PLATFORM_ADMIN'), ($3, $4, 'x', 'Seed Applicant', 'CUSTOMER')`,
    [admin.id, admin.email, applicant.id, applicant.email],
  );

  moduleRef = await Test.createTestingModule({
    imports: [ClsModule.forRoot()],
    providers: [
      TransactionManager,
      VendorApplicationsRepository,
      VendorApplicationReviewService,
      ApplicationProductSeedingService,
      ApplicationBrandingService,
      ApplicationProductsBackfillService,
      ApplicationProductSeeder,
      { provide: VendorApplicationMapper, useValue: { toResponse: vi.fn().mockResolvedValue({}) } },
      { provide: MailService, useValue: { sendNotificationMail: vi.fn() } },
      { provide: AppConfig, useValue: { appName: 'OCOPify' } },
      { provide: DATABASE, useValue: drizzle(appPool, { schema, casing: 'snake_case' }) },
      { provide: PinoLogger, useValue: { setContext: vi.fn(), warn: vi.fn() } },
      { provide: STORAGE_PROVIDER, useValue: { copyObject, deleteObject } },
    ],
  }).compile();

  review = moduleRef.get(VendorApplicationReviewService);
  backfill = moduleRef.get(ApplicationProductsBackfillService);
});

afterAll(async () => {
  await moduleRef.close();
  const { rows } = await ownerPool.query<{ id: string }>(
    'SELECT id FROM vendors WHERE tax_id LIKE $1',
    [`SEEDIT${suffix.slice(0, 6)}%`],
  );
  const allVendors = [...new Set([...vendorIds, ...rows.map((row) => row.id)])];
  await ownerPool.query('DELETE FROM product_certifications WHERE vendor_id = ANY($1)', [
    allVendors,
  ]);
  await ownerPool.query('DELETE FROM products WHERE vendor_id = ANY($1)', [allVendors]);
  await ownerPool.query('DELETE FROM media_assets WHERE vendor_id = ANY($1)', [allVendors]);
  await ownerPool.query('DELETE FROM vendor_application_events WHERE application_id = ANY($1)', [
    applicationIds,
  ]);
  await ownerPool.query(
    'UPDATE vendor_applications SET approved_vendor_id = NULL WHERE id = ANY($1)',
    [applicationIds],
  );
  await ownerPool.query('DELETE FROM vendor_memberships WHERE vendor_id = ANY($1)', [allVendors]);
  await ownerPool.query('DELETE FROM vendor_payout_accounts WHERE vendor_id = ANY($1)', [
    allVendors,
  ]);
  await ownerPool.query('DELETE FROM vendors WHERE id = ANY($1)', [allVendors]);
  await ownerPool.query('DELETE FROM vendor_applications WHERE id = ANY($1)', [applicationIds]);
  await ownerPool.query('DELETE FROM users WHERE id = ANY($1)', [[admin.id, applicant.id]]);
  await ownerPool.query('DELETE FROM provinces WHERE id = $1', [province.id]);
  await ownerPool.query('DELETE FROM regions WHERE id = $1', [region.id]);
  await Promise.all([appPool.end(), ownerPool.end()]);
});

describe('acceptApplication seeds products (DR-0055 §1)', () => {
  it('creates two DRAFT products with two VERIFIED current certificates and PRIVATE assets', async () => {
    copyObject.mockClear();
    const taxId = `SEEDIT${suffix.slice(0, 6)}A`;
    const applicationId = await insertApplication({ status: 'SUBMITTED', taxId });

    const { vendor } = await review.acceptApplication(applicationId, admin.id);
    vendorIds.push(vendor.id);

    expect(copyObject).toHaveBeenCalledTimes(2);
    const { rows } = await ownerPool.query<{
      status: string;
      province: string;
      cert_status: string;
      is_current: boolean;
      verified_by: string;
      visibility: string;
      asset_status: string;
      asset_vendor: string;
      storage_key: string;
    }>(
      `SELECT p.status, p.origin_province_id AS province, c.status AS cert_status, c.is_current,
              c.verified_by_user_id AS verified_by, m.visibility, m.status AS asset_status,
              m.vendor_id AS asset_vendor, m.storage_key
         FROM products p
         JOIN product_certifications c ON c.product_id = p.id
         JOIN media_assets m ON m.id = c.document_asset_id
        WHERE p.vendor_id = $1`,
      [vendor.id],
    );
    expect(rows).toHaveLength(2);
    for (const row of rows) {
      expect(row).toMatchObject({
        status: 'DRAFT',
        province: province.id,
        cert_status: 'VERIFIED',
        is_current: true,
        verified_by: admin.id,
        visibility: 'PRIVATE',
        asset_status: 'VERIFIED',
        asset_vendor: vendor.id,
      });
      expect(row.storage_key.startsWith(`vendor-certifications/${vendor.id}/`)).toBe(true);
    }
    expect(
      await count(
        `SELECT count(*) AS n FROM vendor_application_events
          WHERE application_id = $1 AND event_type = 'APPLICATION_PRODUCTS_SEEDED'`,
        [applicationId],
      ),
    ).toBe(1);
  });

  it('creates no vendor and deletes the copy when the seeder fails', async () => {
    copyObject
      .mockReset()
      .mockResolvedValueOnce(undefined)
      .mockRejectedValueOnce(new Error('R2 down'));
    deleteObject.mockClear();
    const taxId = `SEEDIT${suffix.slice(0, 6)}B`;
    const applicationId = await insertApplication({ status: 'SUBMITTED', taxId });

    await expect(review.acceptApplication(applicationId, admin.id)).rejects.toThrow('R2 down');
    copyObject.mockReset().mockResolvedValue(undefined);

    expect(await count('SELECT count(*) AS n FROM vendors WHERE tax_id = $1', [taxId])).toBe(0);
    const { rows } = await ownerPool.query<{ status: string }>(
      'SELECT status FROM vendor_applications WHERE id = $1',
      [applicationId],
    );
    expect(rows[0]?.status).toBe('SUBMITTED');
    expect(deleteObject).toHaveBeenCalledTimes(1);
  });

  it('refuses to accept when the province matches nothing', async () => {
    const taxId = `SEEDIT${suffix.slice(0, 6)}C`;
    const applicationId = await insertApplication({ status: 'SUBMITTED', taxId });
    await ownerPool.query('UPDATE vendor_applications SET address_province = $2 WHERE id = $1', [
      applicationId,
      'Không có tỉnh này',
    ]);

    await expect(review.acceptApplication(applicationId, admin.id)).rejects.toMatchObject({
      status: 422,
    });
    expect(await count('SELECT count(*) AS n FROM vendors WHERE tax_id = $1', [taxId])).toBe(0);
  });
});

describe('application products backfill', () => {
  it('lists without writing, applies once, and writes nothing the second time', async () => {
    const taxId = `SEEDIT${suffix.slice(0, 6)}D`;
    const vendorId = randomUUID();
    vendorIds.push(vendorId);
    await ownerPool.query(
      `INSERT INTO vendors (id, name, slug, tax_id, is_active) VALUES ($1, 'Old HTX', $2, $3, true)`,
      [vendorId, `seed-old-${suffix}`, taxId],
    );
    const applicationId = await insertApplication({ status: 'ACCEPTED', taxId, vendorId });
    const only = { onlyApplicationIds: [applicationId] };
    const certificationCount = (): Promise<number> =>
      count('SELECT count(*) AS n FROM product_certifications WHERE vendor_id = $1', [vendorId]);

    const listed = await backfill.run({ apply: false, ...only });
    expect(listed.applications).toMatchObject([
      { applicationId, status: 'WOULD_SEED', seedableCount: 2 },
    ]);
    expect(await certificationCount()).toBe(0);

    const first = await backfill.run({ apply: true, ...only });
    expect(first.applications).toMatchObject([{ applicationId, status: 'SEEDED', seededCount: 2 }]);
    expect(await certificationCount()).toBe(2);
    const { rows } = await ownerPool.query<{ verified_by_user_id: string }>(
      'SELECT verified_by_user_id FROM product_certifications WHERE vendor_id = $1',
      [vendorId],
    );
    expect(rows.every((row) => row.verified_by_user_id === admin.id)).toBe(true);

    const second = await backfill.run({ apply: true, ...only });
    expect(second.applications).toEqual([]);
    expect(await certificationCount()).toBe(2);
  });
});
