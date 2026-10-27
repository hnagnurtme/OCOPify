import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { AuthContext } from '@/common/index.js';
import { type Tx } from '@/core/database/drizzle.module.js';
import { type TransactionManager } from '@/core/database/transaction.manager.js';
import { type StorageProvider } from '@/integrations/storage/storage.interface.js';
import {
  VendorCertificationNotFoundError,
  VendorCertificationStateError,
  VendorMediaAssetInvalidError,
} from '@/modules/vendors/errors/vendor-ops.errors.js';
import { deriveValidityState } from '@/modules/vendors/vendor-certifications.mapper.js';
import {
  type MediaAssetEntity,
  type VendorCertificationEntity,
  type VendorCertificationRow,
  type VendorCertificationsRepository,
} from '@/modules/vendors/vendor-certifications.repository.js';
import { VendorCertificationsService } from '@/modules/vendors/vendor-certifications.service.js';

const VENDOR_A = '11111111-1111-1111-1111-111111111111';
const VENDOR_B = '22222222-2222-2222-2222-222222222222';
const CERT_ID = '33333333-3333-3333-3333-333333333333';
const ASSET_ID = '44444444-4444-4444-4444-444444444444';
const USER_ID = '55555555-5555-5555-5555-555555555555';

const dummyTx = {} as unknown as Tx;

function certification(
  overrides: Partial<VendorCertificationEntity> = {},
): VendorCertificationEntity {
  return {
    id: CERT_ID,
    vendorId: VENDOR_A,
    certificationType: 'FOOD_SAFETY',
    certificateNumber: 'ATTP-2026-001',
    issuingAuthority: 'Chi cục An toàn thực phẩm Yên Bái',
    issuedAt: new Date('2026-01-01T00:00:00Z'),
    expiresAt: new Date('2027-01-01T00:00:00Z'),
    documentAssetId: ASSET_ID,
    status: 'DRAFT',
    isCurrent: false,
    verifiedByUserId: null,
    verifiedAt: null,
    rejectionReason: null,
    createdAt: new Date('2026-01-01T00:00:00Z'),
    updatedAt: new Date('2026-01-01T00:00:00Z'),
    deletedAt: null,
    ...overrides,
  };
}

function row(overrides: Partial<VendorCertificationEntity> = {}): VendorCertificationRow {
  return { certification: certification(overrides), documentAsset: null, vendorName: 'HTX A' };
}

function asset(overrides: Partial<MediaAssetEntity> = {}): MediaAssetEntity {
  return {
    id: ASSET_ID,
    storageKey: `vendor-certifications/${VENDOR_A}/scan.pdf`,
    originalFileName: 'scan.pdf',
    mimeType: 'application/pdf',
    sizeBytes: 1024,
    width: null,
    height: null,
    visibility: 'PRIVATE',
    status: 'PENDING',
    vendorId: VENDOR_A,
    createdByUserId: USER_ID,
    createdAt: new Date('2026-01-01T00:00:00Z'),
    updatedAt: new Date('2026-01-01T00:00:00Z'),
    deletedAt: null,
    ...overrides,
  };
}

const vendorUser: AuthContext = {
  id: USER_ID,
  jti: 'test-session',
  email: 'owner@htx.test',
  role: 'VENDOR_ADMIN',
  activeVendorId: VENDOR_A,
  activeVendorRole: 'OWNER',
};

const adminUser: AuthContext = {
  id: USER_ID,
  jti: 'test-session',
  email: 'admin@ocopify.test',
  role: 'PLATFORM_ADMIN',
};

describe('deriveValidityState', () => {
  const now = new Date('2026-06-01T00:00:00Z');

  it('calls a certificate with a year left VALID', () => {
    expect(deriveValidityState(new Date('2027-06-01T00:00:00Z'), now)).toBe('VALID');
  });

  /* The threshold is 30 days (DR-0025 Q28), including the boundary itself. */
  it('calls one exactly 30 days out EXPIRING_SOON', () => {
    expect(deriveValidityState(new Date('2026-07-01T00:00:00Z'), now)).toBe('EXPIRING_SOON');
  });

  it('calls one 31 days out VALID', () => {
    expect(deriveValidityState(new Date('2026-07-02T00:00:00Z'), now)).toBe('VALID');
  });

  it('calls a lapsed certificate EXPIRED rather than expiring', () => {
    expect(deriveValidityState(new Date('2026-05-31T23:59:59Z'), now)).toBe('EXPIRED');
  });
});

describe('VendorCertificationsService', () => {
  let service: VendorCertificationsService;
  let repo: Partial<VendorCertificationsRepository>;
  let txManager: Partial<TransactionManager>;
  let storage: Partial<StorageProvider>;

  beforeEach(() => {
    repo = {
      findById: vi.fn().mockResolvedValue(row()),
      lockById: vi.fn(),
      findOwnAsset: vi.fn().mockResolvedValue(asset()),
      insert: vi.fn().mockResolvedValue(certification()),
      update: vi.fn().mockResolvedValue(certification()),
      submit: vi.fn().mockResolvedValue(certification({ status: 'PENDING' })),
      demoteCurrent: vi.fn(),
      setVerification: vi.fn().mockResolvedValue(certification({ status: 'VERIFIED' })),
      setRefusal: vi.fn().mockResolvedValue(certification({ status: 'REJECTED' })),
      softDelete: vi.fn(),
      countExpiringSoon: vi.fn().mockResolvedValue(0),
      audit: vi.fn(),
    };

    txManager = {
      runInRequestContext: vi
        .fn()
        .mockImplementation((callback: (tx: Tx) => Promise<unknown>) => callback(dummyTx)),
      runAsAdmin: vi
        .fn()
        .mockImplementation((_reason: string, callback: (tx: Tx) => Promise<unknown>) =>
          callback(dummyTx),
        ),
    };

    storage = { generateSignedDownloadUrl: vi.fn().mockResolvedValue('https://signed.example') };

    service = new VendorCertificationsService(
      repo as VendorCertificationsRepository,
      txManager as TransactionManager,
      storage as StorageProvider,
    );
  });

  it("answers 404 for another cooperative's certificate", async () => {
    vi.mocked(repo.findById!).mockResolvedValue(row({ vendorId: VENDOR_B }));

    await expect(service.getOwn(CERT_ID, vendorUser)).rejects.toBeInstanceOf(
      VendorCertificationNotFoundError,
    );
  });

  it('refuses to edit a certificate that is already under review', async () => {
    vi.mocked(repo.lockById!).mockResolvedValue(certification({ status: 'PENDING' }));

    await expect(
      service.updateOwn(CERT_ID, { certificateNumber: 'ATTP-2026-002' }, vendorUser),
    ).rejects.toBeInstanceOf(VendorCertificationStateError);
    expect(repo.update).not.toHaveBeenCalled();
  });

  it('refuses a document that belongs to another cooperative', async () => {
    vi.mocked(repo.findOwnAsset!).mockResolvedValue(asset({ vendorId: VENDOR_B }));

    await expect(
      service.createOwn(
        {
          certificationType: 'FOOD_SAFETY',
          certificateNumber: 'ATTP-2026-001',
          issuingAuthority: 'Chi cục ATTP',
          issuedAt: '2026-01-01T00:00:00.000Z',
          expiresAt: '2027-01-01T00:00:00.000Z',
          documentAssetId: ASSET_ID,
        },
        vendorUser,
      ),
    ).rejects.toBeInstanceOf(VendorMediaAssetInvalidError);
  });

  it('refuses a document that was not uploaded as a certification scan', async () => {
    vi.mocked(repo.findOwnAsset!).mockResolvedValue(
      asset({ visibility: 'PUBLIC', storageKey: 'media/public/logo.webp' }),
    );

    await expect(
      service.createOwn(
        {
          certificationType: 'FOOD_SAFETY',
          certificateNumber: 'ATTP-2026-001',
          issuingAuthority: 'Chi cục ATTP',
          issuedAt: '2026-01-01T00:00:00.000Z',
          expiresAt: '2027-01-01T00:00:00.000Z',
          documentAssetId: ASSET_ID,
        },
        vendorUser,
      ),
    ).rejects.toBeInstanceOf(VendorMediaAssetInvalidError);
  });

  it('creates every certificate as a draft', async () => {
    await service.createOwn(
      {
        certificationType: 'FOOD_SAFETY',
        certificateNumber: 'ATTP-2026-001',
        issuingAuthority: 'Chi cục ATTP',
        issuedAt: '2026-01-01T00:00:00.000Z',
        expiresAt: '2027-01-01T00:00:00.000Z',
        documentAssetId: ASSET_ID,
      },
      vendorUser,
    );

    expect(repo.insert).toHaveBeenCalledWith(VENDOR_A, expect.anything(), dummyTx);
  });

  /*
   * The order is the point: demote first, promote second, inside one
   * transaction. `uq_vendor_certifications_current` is a unique index, so two
   * rows marked current for one (vendor, type) is a violation at the instant
   * the second write lands, not at commit.
   */
  it('demotes the previous certificate before promoting the new one', async () => {
    vi.mocked(repo.lockById!).mockResolvedValue(certification({ status: 'PENDING' }));
    const order: string[] = [];
    vi.mocked(repo.demoteCurrent!).mockImplementation(() => {
      order.push('demote');
      return Promise.resolve();
    });
    vi.mocked(repo.setVerification!).mockImplementation(() => {
      order.push('promote');
      return Promise.resolve(certification({ status: 'VERIFIED', isCurrent: true }));
    });

    await service.verifyForAdmin(CERT_ID, adminUser);

    expect(order).toEqual(['demote', 'promote']);
    expect(repo.demoteCurrent).toHaveBeenCalledWith(VENDOR_A, 'FOOD_SAFETY', CERT_ID, dummyTx);
  });

  it('refuses to approve anything that is not waiting for review', async () => {
    vi.mocked(repo.lockById!).mockResolvedValue(certification({ status: 'DRAFT' }));

    await expect(service.verifyForAdmin(CERT_ID, adminUser)).rejects.toBeInstanceOf(
      VendorCertificationStateError,
    );
  });

  it('sends a pending certificate back as REJECTED and an approved one as REVOKED', async () => {
    vi.mocked(repo.lockById!).mockResolvedValue(certification({ status: 'PENDING' }));
    await service.revokeForAdmin(CERT_ID, 'Thiếu trang 2', adminUser);
    expect(repo.setRefusal).toHaveBeenCalledWith(CERT_ID, 'REJECTED', 'Thiếu trang 2', dummyTx);

    vi.mocked(repo.lockById!).mockResolvedValue(
      certification({ status: 'VERIFIED', isCurrent: true }),
    );
    vi.mocked(repo.setRefusal!).mockResolvedValue(certification({ status: 'REVOKED' }));
    await service.revokeForAdmin(CERT_ID, 'Giấy bị thu hồi', adminUser);
    expect(repo.setRefusal).toHaveBeenLastCalledWith(
      CERT_ID,
      'REVOKED',
      'Giấy bị thu hồi',
      dummyTx,
    );
  });

  it('only lets a draft be submitted', async () => {
    vi.mocked(repo.lockById!).mockResolvedValue(certification({ status: 'REJECTED' }));

    await expect(service.submitOwn(CERT_ID, vendorUser)).rejects.toBeInstanceOf(
      VendorCertificationStateError,
    );
  });
});
