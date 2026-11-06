import { describe, expect, it, vi } from 'vitest';

import type { CacheService } from '@/core/cache/index.js';
import type { Tx } from '@/core/database/drizzle.module.js';
import type { TransactionManager } from '@/core/database/transaction.manager.js';
import type { StorageProvider } from '@/integrations/storage/index.js';
import type {
  CertificationSnapshot,
  ComplianceRenewalsRepository,
  RenewalHeader,
  RenewalListRow,
} from '@/modules/vendor-applications/compliance-renewals.repository.js';
import {
  ComplianceRenewalsService,
  daysUntil,
} from '@/modules/vendor-applications/compliance-renewals.service.js';
import {
  ProductRenewalNotFoundError,
  ProductRenewalStateError,
} from '@/modules/vendor-applications/errors/index.js';

const TX: Tx = Object.create(null) as Tx;
const ACTOR = '22222222-2222-2222-2222-222222222222';
const VENDOR = '33333333-3333-3333-3333-333333333333';
const PRODUCT = '44444444-4444-4444-4444-444444444444';
const RENEWAL = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';
const PREVIOUS = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb';
const NOW = new Date('2026-10-02T03:00:00Z');

function snapshot(overrides: Partial<CertificationSnapshot> = {}): CertificationSnapshot {
  return {
    id: PREVIOUS,
    status: 'VERIFIED',
    isCurrent: true,
    certificateNumber: 'OCOP-LĐ-4S-0182',
    starRating: 4,
    issuingAuthority: 'UBND tỉnh Lâm Đồng',
    issuedAt: new Date('2023-10-15T00:00:00Z'),
    expiresAt: new Date('2026-10-14T16:59:59Z'),
    createdAt: new Date('2023-10-01T00:00:00Z'),
    verifiedAt: new Date('2023-10-16T00:00:00Z'),
    reviewNote: null,
    renewsCertificationId: null,
    documentFileName: 'CN_OCOP_2023_signed.pdf',
    documentStorageKey: 'private/cert-2023.pdf',
    ...overrides,
  };
}

function header(): RenewalHeader & { previousId: string | null } {
  return {
    certification: snapshot({
      id: RENEWAL,
      status: 'PENDING',
      isCurrent: false,
      certificateNumber: 'OCOP-LĐ-4S-0247',
      issuedAt: new Date('2026-10-15T00:00:00Z'),
      expiresAt: new Date('2029-10-14T16:59:59Z'),
      verifiedAt: null,
      renewsCertificationId: PREVIOUS,
      documentFileName: 'CN_OCOP_2026_giahan.pdf',
      documentStorageKey: 'private/cert-2026.pdf',
    }),
    productId: PRODUCT,
    productName: 'Trà Ô Long Cầu Đất 200g',
    vendorId: VENDOR,
    vendorName: 'HTX Trà và Dược liệu Cầu Đất',
    previousId: PREVIOUS,
  };
}

function makeService(repo: Partial<ComplianceRenewalsRepository>) {
  const runAsAdmin = vi.fn(async (_reason: string, fn: (tx: Tx) => Promise<unknown>) => fn(TX));
  const storage = {
    generateSignedDownloadUrl: vi.fn((key: string) => Promise.resolve(`https://signed/${key}`)),
  } as unknown as StorageProvider;
  const invalidateCatalog = vi.fn(() => Promise.resolve());
  const cache = { invalidateCatalog } as unknown as CacheService;
  return {
    service: new ComplianceRenewalsService(
      { runAsAdmin } as unknown as TransactionManager,
      repo as ComplianceRenewalsRepository,
      storage,
      cache,
    ),
    invalidateCatalog,
  };
}

describe('daysUntil', () => {
  it('rounds up to whole days and goes negative once lapsed', () => {
    expect(daysUntil(new Date('2026-10-14T16:59:59Z'), NOW)).toBe(13);
    expect(daysUntil(new Date('2026-10-01T03:00:00Z'), NOW)).toBe(-1);
  });
});

describe('ComplianceRenewalsService.getRenewal', () => {
  it('returns both certificates with signed links and the affected products', async () => {
    const findAffectedProducts = vi.fn(() =>
      Promise.resolve([
        { id: PRODUCT, name: 'Trà Ô Long Cầu Đất 200g', slug: 'tra-o-long', status: 'PUBLISHED' },
      ]),
    );
    const { service } = makeService({
      findRenewal: vi.fn(() => Promise.resolve(header())),
      findSnapshot: vi.fn(() => Promise.resolve(snapshot())),
      findAffectedProducts,
    });

    const detail = await service.getRenewal(RENEWAL, NOW);

    expect(findAffectedProducts).toHaveBeenCalledWith(PRODUCT, VENDOR, 'OCOP-LĐ-4S-0182', TX);
    expect(detail.renewal.certificateNumber).toBe('OCOP-LĐ-4S-0247');
    expect(detail.previous?.certificateNumber).toBe('OCOP-LĐ-4S-0182');
    expect(detail.renewal.document).toEqual({
      fileName: 'CN_OCOP_2026_giahan.pdf',
      url: 'https://signed/private/cert-2026.pdf',
    });
    expect(detail.daysUntilPreviousExpiry).toBe(13);
    expect(detail.affectedProducts).toHaveLength(1);
  });

  it('tags a renewal as RENEWAL', async () => {
    const { service } = makeService({
      findRenewal: vi.fn(() => Promise.resolve(header())),
      findSnapshot: vi.fn(() => Promise.resolve(snapshot())),
      findAffectedProducts: vi.fn(() => Promise.resolve([])),
    });
    await expect(service.getRenewal(RENEWAL, NOW)).resolves.toMatchObject({ kind: 'RENEWAL' });
  });

  it('returns a new declaration with no previous certificate', async () => {
    const findAffectedProducts = vi.fn(() => Promise.resolve([]));
    const findSnapshot = vi.fn();
    const { service } = makeService({
      findRenewal: vi.fn(() => Promise.resolve({ ...header(), previousId: null })),
      findSnapshot,
      findAffectedProducts,
    });

    const detail = await service.getRenewal(RENEWAL, NOW);

    expect(detail.kind).toBe('NEW');
    expect(detail.previous).toBeNull();
    expect(detail.daysUntilPreviousExpiry).toBeNull();
    expect(detail.renewal.certificateNumber).toBe('OCOP-LĐ-4S-0247');
    expect(findSnapshot).not.toHaveBeenCalled();
    expect(findAffectedProducts).toHaveBeenCalledWith(PRODUCT, VENDOR, null, TX);
  });

  it('answers 404 for a verified first certificate, already in force', async () => {
    const base = header();
    const { service } = makeService({
      findRenewal: vi.fn(() =>
        Promise.resolve({
          ...base,
          certification: { ...base.certification, status: 'VERIFIED' as const, isCurrent: true },
          previousId: null,
        }),
      ),
    });
    await expect(service.getRenewal(RENEWAL, NOW)).rejects.toBeInstanceOf(
      ProductRenewalNotFoundError,
    );
  });

  it('answers 404 for an unknown id', async () => {
    const { service } = makeService({ findRenewal: vi.fn(() => Promise.resolve(null)) });
    await expect(service.getRenewal(RENEWAL, NOW)).rejects.toBeInstanceOf(
      ProductRenewalNotFoundError,
    );
  });
});

describe('ComplianceRenewalsService.listRenewals', () => {
  function listRow(overrides: Partial<RenewalListRow> = {}): RenewalListRow {
    return {
      id: RENEWAL,
      status: 'PENDING',
      certificateNumber: 'OCOP-LĐ-4S-0247',
      starRating: 4,
      createdAt: NOW,
      reviewNote: null,
      productId: PRODUCT,
      productName: 'Trà Ô Long',
      vendorId: VENDOR,
      vendorName: 'HTX Cầu Đất',
      previousId: null,
      previousCertificateNumber: null,
      previousExpiresAt: null,
      ...overrides,
    };
  }

  it('labels rows NEW or RENEWAL and passes the kind filter to the repository', async () => {
    const listRenewals = vi.fn(() =>
      Promise.resolve({
        rows: [
          listRow(),
          listRow({
            id: PREVIOUS,
            previousId: PREVIOUS,
            previousCertificateNumber: 'OCOP-LĐ-4S-0182',
            previousExpiresAt: new Date('2026-10-14T16:59:59Z'),
          }),
        ],
        total: 2,
      }),
    );
    const { service } = makeService({ listRenewals });

    const page = await service.listRenewals({ page: 1, limit: 20, kind: 'NEW' }, NOW);

    expect(listRenewals).toHaveBeenCalledWith(['PENDING', 'NEED_INFO'], 1, 20, TX, 'NEW');
    expect(page.items.map((item) => item.kind)).toEqual(['NEW', 'RENEWAL']);
    expect(page.items[0]).toMatchObject({ previous: null, daysUntilPreviousExpiry: null });
    expect(page.items[1]?.daysUntilPreviousExpiry).toBe(13);
  });

  it('asks for both kinds when none is given', async () => {
    const listRenewals = vi.fn(() => Promise.resolve({ rows: [], total: 0 }));
    const { service } = makeService({ listRenewals });
    await service.listRenewals({ page: 2, limit: 10 }, NOW);
    expect(listRenewals).toHaveBeenCalledWith(['PENDING', 'NEED_INFO'], 2, 10, TX, undefined);
  });
});

describe('ComplianceRenewalsService decisions', () => {
  const pendingRow = {
    id: RENEWAL,
    productId: PRODUCT,
    vendorId: VENDOR,
    status: 'PENDING' as const,
    deletedAt: null,
  };
  const readers = {
    findRenewal: vi.fn(() => Promise.resolve(header())),
    findSnapshot: vi.fn(() => Promise.resolve(snapshot())),
    findAffectedProducts: vi.fn(() => Promise.resolve([])),
  };

  it('sends a pending renewal back for more papers, with an audit row', async () => {
    const markNeedInfo = vi.fn(() => Promise.resolve(true));
    const audit = vi.fn(() => Promise.resolve());
    const { service } = makeService({
      ...readers,
      lockForDecision: vi.fn(() => Promise.resolve(pendingRow)),
      markNeedInfo,
      audit,
    });

    await service.requestInfo(RENEWAL, 'Thiếu bản scan quyết định', ACTOR, NOW);

    expect(markNeedInfo).toHaveBeenCalledWith(RENEWAL, 'Thiếu bản scan quyết định', NOW, TX);
    expect(audit).toHaveBeenCalledWith(
      expect.objectContaining({
        actorId: ACTOR,
        vendorId: VENDOR,
        action: 'PRODUCT_CERTIFICATION_RENEWAL_NEED_INFO',
        resourceId: RENEWAL,
      }),
      TX,
    );
  });

  it('refuses to send back a renewal already waiting on the gian hàng', async () => {
    const { service } = makeService({
      lockForDecision: vi.fn(() =>
        Promise.resolve({ ...pendingRow, status: 'NEED_INFO' as const }),
      ),
    });
    await expect(service.requestInfo(RENEWAL, 'Ghi chú', ACTOR, NOW)).rejects.toBeInstanceOf(
      ProductRenewalStateError,
    );
  });

  it('rejects an open renewal and refuses a decided one', async () => {
    const markRejected = vi.fn(() => Promise.resolve(true));
    const ok = makeService({
      ...readers,
      lockForDecision: vi.fn(() =>
        Promise.resolve({ ...pendingRow, status: 'NEED_INFO' as const }),
      ),
      markRejected,
      audit: vi.fn(() => Promise.resolve()),
    });
    await ok.service.reject(RENEWAL, 'Quyết định không khớp sản phẩm', ACTOR, NOW);
    expect(markRejected).toHaveBeenCalledWith(
      RENEWAL,
      'Quyết định không khớp sản phẩm',
      ACTOR,
      NOW,
      TX,
    );

    const decided = makeService({
      lockForDecision: vi.fn(() => Promise.resolve({ ...pendingRow, status: 'VERIFIED' as const })),
    });
    await expect(decided.service.reject(RENEWAL, 'Lý do', ACTOR, NOW)).rejects.toBeInstanceOf(
      ProductRenewalStateError,
    );

    const missing = makeService({ lockForDecision: vi.fn(() => Promise.resolve(null)) });
    await expect(missing.service.reject(RENEWAL, 'Lý do', ACTOR, NOW)).rejects.toBeInstanceOf(
      ProductRenewalNotFoundError,
    );
  });
});

describe('ComplianceRenewalsService.hideProductsWithLapsedCertificates', () => {
  it('hides each lapsed product once, audits it as the system, then clears the cache', async () => {
    const hideProduct = vi
      .fn<(id: string) => Promise<boolean>>()
      .mockResolvedValueOnce(true)
      .mockResolvedValueOnce(false);
    const audit = vi.fn(() => Promise.resolve());
    const { service, invalidateCatalog } = makeService({
      findPublishedWithLapsedCertificate: vi.fn(() =>
        Promise.resolve([
          { productId: PRODUCT, vendorId: VENDOR, certificationId: PREVIOUS, expiresAt: NOW },
          { productId: RENEWAL, vendorId: VENDOR, certificationId: PREVIOUS, expiresAt: NOW },
        ]),
      ),
      hideProduct,
      audit,
    });

    await expect(service.hideProductsWithLapsedCertificates(NOW)).resolves.toBe(1);
    expect(audit).toHaveBeenCalledTimes(1);
    expect(audit).toHaveBeenCalledWith(
      expect.objectContaining({
        actorId: null,
        action: 'PRODUCT_AUTO_HIDDEN_CERTIFICATION_EXPIRED',
        resourceType: 'Product',
        resourceId: PRODUCT,
      }),
      TX,
    );
    expect(invalidateCatalog).toHaveBeenCalledTimes(1);
  });

  it('leaves the cache alone when nothing was hidden', async () => {
    const { service, invalidateCatalog } = makeService({
      findPublishedWithLapsedCertificate: vi.fn(() => Promise.resolve([])),
    });
    await expect(service.hideProductsWithLapsedCertificates(NOW)).resolves.toBe(0);
    expect(invalidateCatalog).not.toHaveBeenCalled();
  });
});
