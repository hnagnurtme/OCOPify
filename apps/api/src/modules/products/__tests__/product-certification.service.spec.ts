import { beforeEach, describe, expect, it, vi } from 'vitest';

import { type Tx } from '@/core/database/drizzle.module.js';
import { ProductPublicationEligibilityError } from '@/modules/products/errors/product.errors.js';
import { ProductCertificationService } from '@/modules/products/product-certification.service.js';
import type { ProductPublicationService } from '@/modules/products/product-publication.service.js';
import type {
  MediaAssetEntity,
  ProductCertificationEntity,
} from '@/modules/products/product.mapper.js';
import { type ProductsRepository } from '@/modules/products/products.repository.js';

const VENDOR_A = '22222222-2222-2222-2222-222222222222';
const VENDOR_B = '33333333-3333-3333-3333-333333333333';
const PRODUCT_ID = '44444444-4444-4444-4444-444444444444';
const CERT_ID = '88888888-8888-8888-8888-888888888888';
const ASSET_ID = '99999999-9999-9999-9999-999999999999';
const ADMIN_ID = '11111111-1111-1111-1111-111111111111';

function makeCert(overrides: Partial<ProductCertificationEntity> = {}): ProductCertificationEntity {
  const now = Date.now();
  return {
    id: CERT_ID,
    productId: PRODUCT_ID,
    vendorId: VENDOR_A,
    starRating: 4,
    certificateNumber: 'HG-OCOP-2026-0001',
    issuingAuthority: 'UBND tỉnh Yên Bái',
    issuedAt: new Date(now - 30 * 86_400_000),
    expiresAt: new Date(now + 700 * 86_400_000),
    documentAssetId: ASSET_ID,
    status: 'PENDING',
    isCurrent: false,
    verifiedByUserId: null,
    verifiedAt: null,
    createdAt: new Date(now - 30 * 86_400_000),
    updatedAt: new Date(now - 30 * 86_400_000),
    deletedAt: null,
    renewsCertificationId: null,
    reviewNote: null,
    ...overrides,
  };
}

function makeDocument(overrides: Partial<MediaAssetEntity> = {}): MediaAssetEntity {
  return {
    id: ASSET_ID,
    storageKey: `vendor-certifications/${VENDOR_A}/scan.pdf`,
    originalFileName: 'scan.pdf',
    mimeType: 'application/pdf',
    sizeBytes: 4096,
    width: null,
    height: null,
    visibility: 'PRIVATE',
    status: 'PENDING',
    vendorId: VENDOR_A,
    createdByUserId: ADMIN_ID,
    createdAt: new Date('2026-01-01'),
    updatedAt: new Date('2026-01-01'),
    deletedAt: null,
    ...overrides,
  };
}

describe('ProductCertificationService.verifyCertification', () => {
  let service: ProductCertificationService;
  let repo: Partial<ProductsRepository>;
  let document: MediaAssetEntity | undefined;

  const tx = {
    select: vi.fn(() => ({
      from: vi.fn(() => ({
        where: vi.fn(() => ({ for: vi.fn(() => (document === undefined ? [] : [document])) })),
      })),
    })),
  } as unknown as Tx;

  beforeEach(() => {
    document = makeDocument();
    const verified = makeCert({ status: 'VERIFIED', isCurrent: true });
    repo = {
      findCertificationById: vi
        .fn()
        .mockResolvedValueOnce(makeCert())
        .mockResolvedValueOnce(makeCert())
        .mockResolvedValue(verified),
      lockProduct: vi.fn(),
      unsetCurrentCertifications: vi.fn(),
      setCertificationVerification: vi.fn().mockResolvedValue(verified),
      markDocumentVerified: vi.fn(),
      auditCertification: vi.fn(),
    };
    service = new ProductCertificationService(
      repo as ProductsRepository,
      {} as unknown as ProductPublicationService,
    );
  });

  it('xác minh được chứng nhận của gian hàng tự nộp: tệp PENDING cùng gian hàng được nâng lên VERIFIED', async () => {
    const result = await service.verifyCertification(CERT_ID, ADMIN_ID, tx);

    expect(repo.markDocumentVerified).toHaveBeenCalledWith(ASSET_ID, tx);
    expect(repo.setCertificationVerification).toHaveBeenCalledWith(
      CERT_ID,
      'VERIFIED',
      ADMIN_ID,
      tx,
    );
    expect(result.status).toBe('VERIFIED');
  });

  it('xác minh được chứng nhận có tệp đã VERIFIED (admin tạo hoặc chuyển từ hồ sơ) mà không đụng tệp', async () => {
    document = makeDocument({ status: 'VERIFIED' });

    await service.verifyCertification(CERT_ID, ADMIN_ID, tx);

    expect(repo.markDocumentVerified).not.toHaveBeenCalled();
    expect(repo.setCertificationVerification).toHaveBeenCalled();
  });

  it.each([
    ['tệp thuộc gian hàng khác', { vendorId: VENDOR_B }],
    ['tệp không do gian hàng nào sở hữu', { vendorId: null }],
    ['tệp PENDING nằm ngoài tiền tố vendor-certifications/', { storageKey: 'media/public/x.webp' }],
    ['tệp công khai', { visibility: 'PUBLIC' as const }],
    ['tệp bị từ chối', { status: 'REJECTED' as const }],
  ])('từ chối khi %s', async (_label, override) => {
    document = makeDocument(override);

    await expect(service.verifyCertification(CERT_ID, ADMIN_ID, tx)).rejects.toThrow(
      ProductPublicationEligibilityError,
    );
    expect(repo.markDocumentVerified).not.toHaveBeenCalled();
    expect(repo.setCertificationVerification).not.toHaveBeenCalled();
  });

  it('từ chối khi không có tài liệu', async () => {
    document = undefined;

    await expect(service.verifyCertification(CERT_ID, ADMIN_ID, tx)).rejects.toThrow(
      ProductPublicationEligibilityError,
    );
  });
});
