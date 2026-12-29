import { randomUUID } from 'node:crypto';

import { Test, type TestingModule } from '@nestjs/testing';
import { drizzle } from 'drizzle-orm/node-postgres';
import { ClsModule } from 'nestjs-cls';
import { PinoLogger } from 'nestjs-pino';
import { Pool } from 'pg';
import sharp from 'sharp';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import { getEnv } from '@/config/index.js';
import { DATABASE } from '@/core/database/drizzle.module.js';
import * as schema from '@/core/database/schema/index.js';
import { TransactionManager } from '@/core/database/transaction.manager.js';
import { STORAGE_PROVIDER } from '@/integrations/storage/storage.interface.js';
import { ApplicationBrandingService } from '@/modules/vendor-applications/application-branding.service.js';
import {
  PLACEHOLDER_WARD,
  STOREFRONT_BACKFILL_SHOPS,
} from '@/modules/vendor-applications/scripts/application-storefront-backfill.data.js';
import {
  ApplicationStorefrontBackfillService,
  renderMonogramLogo,
  repairBranchTaxId,
} from '@/modules/vendor-applications/scripts/application-storefront-backfill.service.js';
import { VendorApplicationsRepository } from '@/modules/vendor-applications/vendor-applications.repository.js';

/** plan/18 against a real Postgres as `boilerplate_app`. Storage is a double. */
const env = getEnv();
const suffix = randomUUID().slice(0, 8);
const ids = { region: randomUUID(), province: randomUUID(), user: randomUUID() };
const provinceName = `Tỉnh SF ${suffix}`;
const wardName = `Xã SF ${suffix}`;

let appPool: Pool;
let ownerPool: Pool;
let moduleRef: TestingModule;
let service: ApplicationStorefrontBackfillService;
const storage = {
  putObject: vi.fn(),
  copyObject: vi.fn(),
  deleteObject: vi.fn(),
  publishImageFromObject: vi.fn(),
};

interface Shop {
  vendorId: string;
  applicationId: string;
  coverId: string;
  slug: string;
}
const shops: Shop[] = [];
let counter = 0;

const shopData = (ward: string | null) => ({
  ward,
  initials: 'HC',
  background: '#006a43',
  monogram: 'M100 100H400V400Z',
});

async function seedShop(options: { vendorProvince?: string } = {}): Promise<Shop> {
  counter += 1;
  const shop: Shop = {
    vendorId: randomUUID(),
    applicationId: randomUUID(),
    coverId: randomUUID(),
    slug: `sf-${suffix}-${String(counter)}`,
  };
  shops.push(shop);
  const base = String(Math.floor(Math.random() * 1e10)).padStart(10, '0');
  await ownerPool.query(
    `INSERT INTO vendors (id, name, slug, tax_id, address_province, address_detail)
     VALUES ($1, 'Shop', $2, $3, $4, 'Km 19')`,
    [shop.vendorId, shop.slug, `${base}-03`, options.vendorProvince ?? provinceName],
  );
  await ownerPool.query(
    `INSERT INTO media_assets
       (id, storage_key, original_file_name, mime_type, size_bytes, created_by_user_id, vendor_id,
        visibility, status, width, height)
     VALUES ($1, $2, 'p.webp', 'image/webp', 77, $3, $4, 'PUBLIC', 'PUBLISHED', 10, 10)`,
    [shop.coverId, `media/public/${shop.coverId}.webp`, ids.user, shop.vendorId],
  );
  await ownerPool.query(
    'UPDATE vendors SET logo_asset_id = $2, cover_asset_id = $2 WHERE id = $1',
    [shop.vendorId, shop.coverId],
  );
  await ownerPool.query(
    `INSERT INTO vendor_applications
       (id, applicant_user_id, status, entity_type, legal_name, tax_id, hotline, legal_rep_name,
        legal_rep_cccd, address_province, address_ward, address_detail, reviewed_by_user_id,
        approved_vendor_id)
     VALUES ($1, $2, 'ACCEPTED', 'SME', 'Shop', $3, '0900000000', 'A', '012345678', $4, $5,
        'Km 19', $2, $6)`,
    [shop.applicationId, ids.user, base, provinceName, PLACEHOLDER_WARD, shop.vendorId],
  );
  // The account declared on the application, later replaced by another one.
  await ownerPool.query(
    `INSERT INTO vendor_payout_accounts
       (vendor_id, bank_code, bank_name, account_number, account_holder, status,
        source_application_id, activated_at, superseded_at)
     VALUES ($1, 'VCB', 'Vietcombank', '111122223333', 'NGUYEN VAN A', 'SUPERSEDED', $2, now(), now()),
            ($1, 'MB', 'MB Bank', '999988887777', 'NGUYEN VAN A', 'ACTIVE', NULL, now(), NULL)`,
    [shop.vendorId, shop.applicationId],
  );
  return shop;
}

async function state(shop: Shop) {
  const query = async (sql: string, id: string): Promise<Record<string, unknown>[]> =>
    (await ownerPool.query<Record<string, unknown>>(sql, [id])).rows;
  return {
    application: (
      await query('SELECT * FROM vendor_applications WHERE id = $1', shop.applicationId)
    )[0],
    vendor: (await query('SELECT * FROM vendors WHERE id = $1', shop.vendorId))[0],
    documents: await query(
      'SELECT * FROM vendor_application_documents WHERE application_id = $1 ORDER BY document_type',
      shop.applicationId,
    ),
    accounts: await query(
      'SELECT * FROM vendor_payout_accounts WHERE vendor_id = $1 ORDER BY bank_code',
      shop.vendorId,
    ),
    audits: await query('SELECT * FROM audit_logs WHERE vendor_id = $1', shop.vendorId),
  };
}

beforeAll(async () => {
  appPool = new Pool({ connectionString: env.DATABASE_URL, max: 2 });
  ownerPool = new Pool({ connectionString: env.MIGRATION_DATABASE_URL, max: 1 });
  await ownerPool.query(
    `INSERT INTO regions (id, code, slug, name, is_active) VALUES ($1, $2, $2, 'SF', true)`,
    [ids.region, `sf-${suffix}`],
  );
  await ownerPool.query(
    `INSERT INTO provinces (id, code, name, region_id, is_active) VALUES ($1, $2, $3, $4, true)`,
    [ids.province, `sf-${suffix}`, provinceName, ids.region],
  );
  await ownerPool.query(
    `INSERT INTO wards (code, name, province_id, is_active) VALUES ($1, $2, $3, true)`,
    [`sf-${suffix}`, wardName, ids.province],
  );
  await ownerPool.query(
    `INSERT INTO users (id, email, password_hash, full_name, role)
     VALUES ($1, $2, 'x', 'SF', 'PLATFORM_ADMIN')`,
    [ids.user, `sf-${suffix}@ocopify.test`],
  );
  moduleRef = await Test.createTestingModule({
    imports: [ClsModule.forRoot()],
    providers: [
      TransactionManager,
      VendorApplicationsRepository,
      ApplicationBrandingService,
      ApplicationStorefrontBackfillService,
      { provide: DATABASE, useValue: drizzle(appPool, { schema, casing: 'snake_case' }) },
      { provide: PinoLogger, useValue: { setContext: vi.fn(), warn: vi.fn() } },
      { provide: STORAGE_PROVIDER, useValue: storage },
    ],
  }).compile();
  service = moduleRef.get(ApplicationStorefrontBackfillService);
});

beforeEach(() => {
  for (const mock of Object.values(storage)) mock.mockReset().mockResolvedValue(undefined);
  storage.publishImageFromObject.mockImplementation(() =>
    Promise.resolve({
      storageKey: `media/public/${randomUUID()}.webp`,
      mimeType: 'image/webp',
      sizeBytes: 5,
      width: 512,
      height: 512,
    }),
  );
});

afterAll(async () => {
  await moduleRef.close();
  const vendorIds = shops.map((shop) => shop.vendorId);
  const applicationIds = shops.map((shop) => shop.applicationId);
  await ownerPool.query('DELETE FROM audit_logs WHERE vendor_id = ANY($1)', [vendorIds]);
  await ownerPool.query('DELETE FROM vendor_payout_accounts WHERE vendor_id = ANY($1)', [
    vendorIds,
  ]);
  await ownerPool.query('DELETE FROM vendor_applications WHERE id = ANY($1)', [applicationIds]);
  await ownerPool.query(
    'UPDATE vendors SET logo_asset_id = NULL, cover_asset_id = NULL WHERE id = ANY($1)',
    [vendorIds],
  );
  await ownerPool.query('DELETE FROM media_assets WHERE vendor_id = ANY($1)', [vendorIds]);
  await ownerPool.query('DELETE FROM vendors WHERE id = ANY($1)', [vendorIds]);
  await ownerPool.query('DELETE FROM users WHERE id = $1', [ids.user]);
  await ownerPool.query('DELETE FROM wards WHERE province_id = $1', [ids.province]);
  await ownerPool.query('DELETE FROM provinces WHERE id = $1', [ids.province]);
  await ownerPool.query('DELETE FROM regions WHERE id = $1', [ids.region]);
  await Promise.all([appPool.end(), ownerPool.end()]);
});

describe('ApplicationStorefrontBackfillService', () => {
  it('writes nothing when listing', async () => {
    const shop = await seedShop();
    const before = await state(shop);
    const [report] = await service.run({
      apply: false,
      shops: { [shop.slug]: shopData(wardName) },
    });

    expect(report?.changes.map((change) => change.field)).toEqual([
      'application.addressWard',
      'vendor.addressWard',
      'application.pickupAddress',
      'application.bankAccount',
      'vendor.taxId',
      'application.STORE_LOGO',
      'vendor.logoAssetId',
      'application.STORE_COVER',
    ]);
    expect(await state(shop)).toEqual(before);
    expect(storage.putObject).not.toHaveBeenCalled();
    expect(storage.copyObject).not.toHaveBeenCalled();
  });

  it('completes the shop from its own records and is a no-op the second time', async () => {
    const shop = await seedShop();
    const before = await state(shop);
    const options = { apply: true, shops: { [shop.slug]: shopData(wardName) } };
    const [report] = await service.run(options);
    expect(report?.error).toBeUndefined();

    const after = await state(shop);
    expect(after.application).toMatchObject({
      address_ward: wardName,
      pickup_address_province: provinceName,
      pickup_address_ward: wardName,
      pickup_address_detail: 'Km 19',
      // The declared account, not the one that replaced it.
      bank_code: 'VCB',
      bank_account_number: '111122223333',
      bank_account_holder: 'NGUYEN VAN A',
      status: 'ACCEPTED',
      reviewed_at: before.application?.['reviewed_at'],
    });
    expect(after.vendor).toMatchObject({ address_ward: wardName, cover_asset_id: shop.coverId });
    expect(after.vendor?.['tax_id']).toMatch(/^\d{10}-003$/);
    expect(after.vendor?.['logo_asset_id']).not.toBe(shop.coverId);
    expect(after.documents.map((row) => row['document_type'])).toEqual([
      'STORE_COVER',
      'STORE_LOGO',
    ]);
    expect(after.accounts).toEqual(before.accounts);
    expect(after.audits).toHaveLength(1);
    expect(JSON.stringify(after.audits)).not.toContain('111122223333');

    const [second] = await service.run(options);
    expect(second?.changes).toEqual([]);
    expect(await state(shop)).toEqual(after);
  });

  it('leaves the ward alone when it is unknown or the shop moved province', async () => {
    const unknown = await seedShop();
    const moved = await seedShop({ vendorProvince: 'Tỉnh khác' });
    await service.run({
      apply: true,
      shops: { [unknown.slug]: shopData(null), [moved.slug]: shopData(wardName) },
    });

    const unknownState = await state(unknown);
    expect(unknownState.application).toMatchObject({
      address_ward: PLACEHOLDER_WARD,
      pickup_address_ward: null,
      pickup_address_detail: 'Km 19',
    });
    expect((await state(moved)).vendor?.['address_ward']).toBeNull();
  });

  it('rolls the shop back and removes its files when an upload fails', async () => {
    const shop = await seedShop();
    const before = await state(shop);
    storage.copyObject.mockRejectedValue(new Error('R2 down'));
    const [report] = await service.run({
      apply: true,
      shops: { [shop.slug]: shopData(wardName) },
    });

    expect(report?.error).toBe('R2 down');
    expect(await state(shop)).toEqual(before);
    // Private logo, public logo, private cover.
    expect(storage.deleteObject).toHaveBeenCalledTimes(3);
  });

  it('refuses a ward that is not in the province', async () => {
    const shop = await seedShop();
    const [report] = await service.run({
      apply: true,
      shops: { [shop.slug]: shopData('Xã không có') },
    });
    expect(report?.error).toContain('Xã không có');
  });
});

describe('repairBranchTaxId', () => {
  it.each([
    ['0309829579-03', '0309829579-003'],
    ['0309829579-12', '0309829579-012'],
    ['0309829579-003', null],
    ['0309829579', null],
    ['12-03', null],
    [null, null],
  ])('%s becomes %s', (input, expected) => {
    expect(repairBranchTaxId(input)).toBe(expected);
  });
});

describe('renderMonogramLogo', () => {
  it.each(Object.entries(STOREFRONT_BACKFILL_SHOPS))('draws %s', async (_slug, shop) => {
    const { data, info } = await sharp(await renderMonogramLogo(shop))
      .greyscale()
      .raw()
      .toBuffer({ resolveWithObject: true });
    expect([info.width, info.height]).toEqual([512, 512]);
    expect(data.reduce((max, value) => Math.max(max, value), 0)).toBe(255);
  });
});
