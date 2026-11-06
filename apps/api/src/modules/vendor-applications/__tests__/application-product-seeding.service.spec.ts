import { describe, expect, it, vi } from 'vitest';

import type { Tx } from '@/core/database/drizzle.module.js';
import type { VendorApplication } from '@/core/database/schema/index.js';
import { ApplicationProductSeedError } from '@/modules/products/index.js';
import type { ApplicationProductSeeder } from '@/modules/products/index.js';
import {
  APPLICATION_PRODUCTS_SEEDED_EVENT,
  ApplicationProductSeedingService,
} from '@/modules/vendor-applications/application-product-seeding.service.js';
import { VendorApplicationIncompleteError } from '@/modules/vendor-applications/errors/index.js';
import type { VendorApplicationsRepository } from '@/modules/vendor-applications/vendor-applications.repository.js';

const ISSUED = new Date('2025-01-01');
const EXPIRES = new Date('2028-01-01');

const documents = [
  {
    id: 'doc-1',
    storageKey: 'vendor-applications/a.pdf',
    fileName: 'a.pdf',
    mimeType: 'application/pdf',
    fileSizeBytes: 10,
  },
];

function product(overrides: Record<string, unknown> = {}) {
  return {
    id: 'p-1',
    productName: 'Cà phê',
    starRating: 4,
    certificateNumber: '123/QĐ',
    issuingAuthority: 'UBND tỉnh',
    issuedDate: ISSUED,
    expiresAt: EXPIRES,
    documentFileId: 'doc-1',
    ...overrides,
  };
}

const application = {
  id: 'app-1',
  applicantUserId: 'user-1',
  addressProvince: 'Đắk Lắk',
  pickupAddressProvince: null,
} as unknown as VendorApplication;

function build(options: {
  products?: unknown[];
  provinceRows?: { id: string; name: string }[];
  seed?: ReturnType<typeof vi.fn>;
}) {
  const repo = {
    findProductsByApplicationId: vi.fn().mockResolvedValue(options.products ?? [product()]),
    findDocumentsByApplicationId: vi.fn().mockResolvedValue(documents),
    insertEvent: vi.fn().mockResolvedValue(undefined),
  };
  const seeder = {
    seed:
      options.seed ??
      vi.fn().mockResolvedValue({
        mapping: [{ applicationProductId: 'p-1', productId: 'prod-1', certificationId: 'c-1' }],
        copiedStorageKeys: ['vendor-certifications/v/x.pdf'],
      }),
    discardCopies: vi.fn().mockResolvedValue(undefined),
  };
  const tx = {
    select: () => ({
      from: () => Promise.resolve(options.provinceRows ?? [{ id: 'prov-1', name: 'Đắk Lắk' }]),
    }),
  };
  const service = new ApplicationProductSeedingService(
    repo as unknown as VendorApplicationsRepository,
    seeder as unknown as ApplicationProductSeeder,
  );
  return { service, repo, seeder, tx: tx as unknown as Tx };
}

const params = { application, vendorId: 'vendor-1', adminUserId: 'admin-1' };

describe('ApplicationProductSeedingService.seedForAcceptance', () => {
  it('seeds every row and records the mapping event', async () => {
    const { service, seeder, repo, tx } = build({});

    const outcome = await service.seedForAcceptance(tx, params);

    expect(seeder.seed).toHaveBeenCalledWith(
      expect.objectContaining({
        vendorId: 'vendor-1',
        adminUserId: 'admin-1',
        applicantUserId: 'user-1',
        originProvinceId: 'prov-1',
      }),
    );
    expect(repo.insertEvent).toHaveBeenCalledWith(
      expect.objectContaining({
        eventType: APPLICATION_PRODUCTS_SEEDED_EVENT,
        actorId: 'admin-1',
        payload: expect.objectContaining({
          mapping: [{ applicationProductId: 'p-1', productId: 'prod-1', certificationId: 'c-1' }],
        }),
      }),
      tx,
    );
    expect(outcome.copiedStorageKeys).toEqual(['vendor-certifications/v/x.pdf']);
  });

  it('matches the province name ignoring case and spacing', async () => {
    const { service, seeder, tx } = build({
      provinceRows: [{ id: 'prov-9', name: '  đắk  lắk ' }],
    });

    await service.seedForAcceptance(tx, params);

    expect(seeder.seed).toHaveBeenCalledWith(
      expect.objectContaining({ originProvinceId: 'prov-9' }),
    );
  });

  it('falls back to the pickup province when the legal seat does not match (Q64)', async () => {
    const { service, seeder, tx } = build({
      provinceRows: [{ id: 'prov-2', name: 'Lâm Đồng' }],
    });

    await service.seedForAcceptance(tx, {
      ...params,
      application: Object.assign({}, application, { pickupAddressProvince: 'Lâm Đồng' }),
    });

    expect(seeder.seed).toHaveBeenCalledWith(
      expect.objectContaining({ originProvinceId: 'prov-2' }),
    );
  });

  it('blocks acceptance when no province matches, writing nothing (Q64)', async () => {
    const { service, seeder, repo, tx } = build({ provinceRows: [{ id: 'x', name: 'Khác' }] });

    await expect(service.seedForAcceptance(tx, params)).rejects.toBeInstanceOf(
      VendorApplicationIncompleteError,
    );
    expect(seeder.seed).not.toHaveBeenCalled();
    expect(repo.insertEvent).not.toHaveBeenCalled();
  });

  it('blocks acceptance naming every incomplete row (Q63)', async () => {
    const { service, seeder, tx } = build({
      products: [
        product({ id: 'p-1', productName: 'A', certificateNumber: '' }),
        product({ id: 'p-2', productName: 'B', documentFileId: null }),
        product({ id: 'p-3', productName: 'C' }),
      ],
    });

    const error = await service.seedForAcceptance(tx, params).catch((e: unknown) => e);

    expect(error).toBeInstanceOf(VendorApplicationIncompleteError);
    const missing = (error as VendorApplicationIncompleteError).details?.['missingRequirements'];
    expect(missing).toEqual([
      'Sản phẩm "A": thiếu số quyết định',
      'Sản phẩm "B": thiếu tệp quyết định',
    ]);
    expect(seeder.seed).not.toHaveBeenCalled();
  });

  it('turns a seeder pre-check failure into the same 422', async () => {
    const seed = vi.fn().mockRejectedValue(new ApplicationProductSeedError('hạn trước ngày cấp'));
    const { service, tx } = build({ seed });

    await expect(service.seedForAcceptance(tx, params)).rejects.toBeInstanceOf(
      VendorApplicationIncompleteError,
    );
  });

  it('does nothing for an application with no preliminary product', async () => {
    const { service, seeder, repo, tx } = build({ products: [] });

    const outcome = await service.seedForAcceptance(tx, params);

    expect(outcome.seededCount).toBe(0);
    expect(seeder.seed).not.toHaveBeenCalled();
    expect(repo.insertEvent).not.toHaveBeenCalled();
  });
});

describe('ApplicationProductSeedingService.seedLenient', () => {
  it('creates the product without a certificate for an incomplete row and reports it (Q63)', async () => {
    const { service, repo, seeder, tx } = build({
      products: [product(), product({ id: 'p-2', productName: 'B', issuingAuthority: ' ' })],
    });

    const { outcome } = await service.seedLenient(tx, params);

    expect(outcome?.skipped).toEqual([
      {
        applicationProductId: 'p-2',
        productName: 'B',
        reason: 'thiếu cơ quan cấp',
        productCreated: true,
      },
    ]);
    expect(seeder.seed).toHaveBeenCalledWith(
      expect.objectContaining({
        rows: [expect.objectContaining({ applicationProductId: 'p-1' })],
        productOnlyRows: [{ applicationProductId: 'p-2', productName: 'B' }],
      }),
    );
    expect(repo.insertEvent).toHaveBeenCalledWith(
      expect.objectContaining({
        payload: expect.objectContaining({ skipped: outcome?.skipped }),
      }),
      tx,
    );
  });

  it('skips the application, writing nothing, when the province is unresolved (Q64)', async () => {
    const { service, seeder, repo, tx } = build({ provinceRows: [] });

    const { outcome, plan } = await service.seedLenient(tx, params);

    expect(outcome).toBeNull();
    expect(plan.originProvinceId).toBeNull();
    expect(seeder.seed).not.toHaveBeenCalled();
    expect(repo.insertEvent).not.toHaveBeenCalled();
  });

  it('skips a row with no product name whole, so no empty event is written', async () => {
    const { service, seeder, repo, tx } = build({
      products: [product({ productName: ' ', certificateNumber: '' })],
    });

    const { outcome, plan } = await service.seedLenient(tx, params);

    expect(outcome).toBeNull();
    expect(plan.problems[0]?.productCreated).toBe(false);
    expect(seeder.seed).not.toHaveBeenCalled();
    expect(repo.insertEvent).not.toHaveBeenCalled();
  });
});
