import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { AuthContext } from '@/common/index.js';
import { type Tx } from '@/core/database/drizzle.module.js';
import { type TransactionManager } from '@/core/database/transaction.manager.js';
import { type StorageProvider } from '@/integrations/storage/storage.interface.js';
import { UpdateVendorSelfProfileSchema } from '@/modules/vendors/dto/vendor-profile.dto.js';
import { VendorMediaAssetInvalidError } from '@/modules/vendors/errors/vendor-ops.errors.js';
import {
  type MediaAssetEntity,
  type VendorProfileRepository,
  type VendorProfileRow,
} from '@/modules/vendors/vendor-profile.repository.js';
import { VendorProfileService } from '@/modules/vendors/vendor-profile.service.js';

const VENDOR_A = '11111111-1111-1111-1111-111111111111';
const VENDOR_B = '22222222-2222-2222-2222-222222222222';
const ASSET_ID = '33333333-3333-3333-3333-333333333333';
const USER_ID = '44444444-4444-4444-4444-444444444444';

const dummyTx = {} as unknown as Tx;

function profileRow(overrides: Record<string, unknown> = {}): VendorProfileRow {
  return {
    vendor: {
      id: VENDOR_A,
      name: 'HTX Trà Suối Giàng',
      displayName: 'Trà Suối Giàng',
      slug: 'tra-suoi-giang',
      entityType: 'COOPERATIVE',
      taxId: '5200-123-456-789',
      hotline: '0292 123 456',
      legalRepresentativeName: 'Giàng A Páo',
      addressProvince: 'Yên Bái',
      addressDistrict: null,
      addressWard: 'Suối Giàng',
      addressDetail: 'Thôn Pang Cáng',
      operationalStatus: 'READY_FOR_SALE',
      description: null,
      followerCount: 0,
      chatResponseRate: 0,
      farmerCount: 0,
      totalSoldCount: 0,
      logoAssetId: null,
      coverAssetId: null,
      provinceId: null,
      isFeatured: false,
      featuredSortOrder: 0,
      isActive: true,
      createdAt: new Date('2026-01-01T00:00:00Z'),
      updatedAt: new Date('2026-01-01T00:00:00Z'),
      deletedAt: null,
      ...overrides,
    },
    logoAsset: null,
    coverAsset: null,
    province: null,
    region: null,
    ocopStarRating: 5,
  };
}

function asset(overrides: Partial<MediaAssetEntity> = {}): MediaAssetEntity {
  return {
    id: ASSET_ID,
    storageKey: 'media/public/logo.webp',
    originalFileName: 'logo.png',
    mimeType: 'image/webp',
    sizeBytes: 2048,
    width: 512,
    height: 512,
    visibility: 'PUBLIC',
    status: 'PUBLISHED',
    vendorId: VENDOR_A,
    createdByUserId: USER_ID,
    createdAt: new Date('2026-01-01T00:00:00Z'),
    updatedAt: new Date('2026-01-01T00:00:00Z'),
    deletedAt: null,
    ...overrides,
  };
}

const user: AuthContext = {
  id: USER_ID,
  jti: 'test-session',
  email: 'owner@htx.test',
  role: 'VENDOR_ADMIN',
  activeVendorId: VENDOR_A,
  activeVendorRole: 'OWNER',
};

describe('UpdateVendorSelfProfileSchema', () => {
  /*
   * The forbidden columns are refused by *not being declared*, with
   * `.strict()` turning an unknown key into a 400. A deny-list would have to
   * be kept in step with every column added later; this cannot drift.
   */
  it.each([
    'slug',
    'name',
    'taxId',
    'legalRepresentativeName',
    'entityType',
    'operationalStatus',
    'isActive',
    'isFeatured',
    'featuredSortOrder',
    'followerCount',
    'chatResponseRate',
    'farmerCount',
    'totalSoldCount',
  ])('refuses the request outright when it carries %s', (field) => {
    const result = UpdateVendorSelfProfileSchema.safeParse({
      displayName: 'Tên mới',
      [field]: 'bất kỳ',
    });

    expect(result.success).toBe(false);
  });

  it('accepts the seven columns the shop owns', () => {
    const result = UpdateVendorSelfProfileSchema.safeParse({
      displayName: 'Trà Suối Giàng',
      hotline: '0292 123 456',
      description: 'Trà shan tuyết cổ thụ',
      addressProvince: 'Yên Bái',
      addressDistrict: null,
      addressWard: 'Suối Giàng',
      addressDetail: 'Thôn Pang Cáng',
    });

    expect(result.success).toBe(true);
  });
});

describe('VendorProfileService', () => {
  let service: VendorProfileService;
  let repo: Partial<VendorProfileRepository>;
  let txManager: Partial<TransactionManager>;
  let storage: Partial<StorageProvider>;

  beforeEach(() => {
    repo = {
      findOwnProfile: vi.fn().mockResolvedValue(profileRow()),
      findOwnAsset: vi.fn().mockResolvedValue(asset()),
      updateOwnProfile: vi.fn().mockResolvedValue(profileRow().vendor),
      audit: vi.fn(),
    };

    txManager = {
      runInRequestContext: vi
        .fn()
        .mockImplementation((callback: (tx: Tx) => Promise<unknown>) => callback(dummyTx)),
    };

    storage = { getPublicUrl: vi.fn().mockReturnValue('https://cdn.example/logo.webp') };

    service = new VendorProfileService(
      repo as VendorProfileRepository,
      txManager as TransactionManager,
      storage as StorageProvider,
    );
  });

  it('shows the operating badge only when the shop is active and ready for sale', async () => {
    const operating = await service.getOwnProfile(user);
    expect(operating.isOperating).toBe(true);

    vi.mocked(repo.findOwnProfile!).mockResolvedValue(
      profileRow({ operationalStatus: 'ONBOARDING' }),
    );
    const onboarding = await service.getOwnProfile(user);
    expect(onboarding.isOperating).toBe(false);
  });

  it('passes the derived OCOP star through without inventing a zero', async () => {
    const withStar = await service.getOwnProfile(user);
    expect(withStar.ocopStarRating).toBe(5);

    vi.mocked(repo.findOwnProfile!).mockResolvedValue({
      ...profileRow(),
      ocopStarRating: null,
    });
    const withoutStar = await service.getOwnProfile(user);
    expect(withoutStar.ocopStarRating).toBeNull();
  });

  it('refuses a logo that belongs to another cooperative', async () => {
    vi.mocked(repo.findOwnAsset!).mockResolvedValue(asset({ vendorId: VENDOR_B }));

    await expect(service.updateOwnProfile({ logoAssetId: ASSET_ID }, user)).rejects.toBeInstanceOf(
      VendorMediaAssetInvalidError,
    );
    expect(repo.updateOwnProfile).not.toHaveBeenCalled();
  });

  it('refuses a logo that is still a private, unpublished upload', async () => {
    vi.mocked(repo.findOwnAsset!).mockResolvedValue(
      asset({ visibility: 'PRIVATE', status: 'PENDING' }),
    );

    await expect(service.updateOwnProfile({ logoAssetId: ASSET_ID }, user)).rejects.toBeInstanceOf(
      VendorMediaAssetInvalidError,
    );
  });

  it('writes an audit entry naming a branding change', async () => {
    await service.updateOwnProfile({ logoAssetId: ASSET_ID }, user);

    expect(repo.audit).toHaveBeenCalledWith(USER_ID, VENDOR_A, 'VENDOR_BRANDING_UPDATED', dummyTx);
  });
});
