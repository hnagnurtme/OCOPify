import { randomUUID } from 'node:crypto';

import { beforeEach, describe, expect, it, vi } from 'vitest';

import { type Tx } from '@/core/database/drizzle.module.js';
import { mediaAssets, type NewMediaAsset } from '@/core/database/schema/media-assets.js';
import {
  productCertifications,
  type NewProductCertification,
} from '@/core/database/schema/product-certifications.js';
import { products, type NewProduct } from '@/core/database/schema/products.js';
import { type StorageProvider } from '@/integrations/storage/storage.interface.js';
import {
  ApplicationProductSeeder,
  ApplicationProductSeedError,
  slugifyProductName,
  type ApplicationProductSeedParams,
  type ApplicationProductSeedRow,
} from '@/modules/products/application-product.seeder.js';

const VENDOR_ID = '22222222-2222-2222-2222-222222222222';
const ADMIN_ID = '11111111-1111-1111-1111-111111111111';
const APPLICANT_ID = '33333333-3333-3333-3333-333333333333';
const PROVINCE_ID = '77777777-7777-7777-7777-777777777777';
const CATEGORY_ID = '66666666-6666-6666-6666-666666666666';

// `ck_products_slug` from `schema/products.ts`.
const SLUG_PATTERN = /^[a-z0-9]+(-[a-z0-9]+)*$/;

function makeRow(overrides: Partial<ApplicationProductSeedRow> = {}): ApplicationProductSeedRow {
  return {
    applicationProductId: randomUUID(),
    productName: 'Chè Shan Tuyết Tà Xùa',
    starRating: 4,
    certificateNumber: 'QĐ-123/UBND',
    issuingAuthority: 'UBND tỉnh Yên Bái',
    issuedAt: new Date('2024-01-01'),
    expiresAt: new Date('2027-01-01'),
    document: {
      storageKey: `vendor-applications/app-1/OCOP_DECISION-${randomUUID()}.pdf`,
      fileName: 'quyet-dinh.pdf',
      mimeType: 'application/pdf',
      sizeBytes: 2048,
    },
    ...overrides,
  };
}

interface Inserted {
  media: NewMediaAsset[];
  products: NewProduct[];
  certifications: NewProductCertification[];
}

/** Records every insert by table and answers `returning()` with a fresh id. */
function makeTx(options: { placeholder?: boolean; failOnProduct?: number } = {}): {
  tx: Tx;
  inserted: Inserted;
  insert: ReturnType<typeof vi.fn>;
} {
  const inserted: Inserted = { media: [], products: [], certifications: [] };
  let productInserts = 0;
  const insert = vi.fn((table: unknown) => ({
    values: vi.fn((values: NewMediaAsset & NewProduct & NewProductCertification) => {
      if (table === products) {
        productInserts += 1;
        if (options.failOnProduct === productInserts) throw new Error('uq_products_slug');
        inserted.products.push(values);
      } else if (table === mediaAssets) {
        inserted.media.push(values);
      } else if (table === productCertifications) {
        inserted.certifications.push(values);
      } else {
        throw new Error('unexpected table');
      }
      return { returning: vi.fn(() => [{ id: randomUUID() }]) };
    }),
  }));
  const tx = {
    select: vi.fn(() => ({
      from: vi.fn(() => ({
        where: vi.fn(() => ({
          limit: vi.fn(() => (options.placeholder === false ? [] : [{ id: CATEGORY_ID }])),
        })),
      })),
    })),
    insert,
  } as unknown as Tx;
  return { tx, inserted, insert };
}

describe('slugifyProductName', () => {
  it.each([
    ['Chè Shan Tuyết Tà Xùa', 'che-shan-tuyet-ta-xua'],
    ['Đường phèn Đồng Văn', 'duong-phen-dong-van'],
    ['  Mật ong -- rừng (500g)  ', 'mat-ong-rung-500g'],
    ['???', 'san-pham'],
    ['', 'san-pham'],
  ])('%s -> %s', (name, expected) => {
    expect(slugifyProductName(name)).toBe(expected);
  });

  it('không để dấu gạch ngang ở cuối khi cắt ngắn', () => {
    const slug = slugifyProductName(`${'a'.repeat(79)} bbb`);
    expect(slug.length).toBeLessThanOrEqual(80);
    expect(slug).toMatch(SLUG_PATTERN);
  });
});

describe('ApplicationProductSeeder', () => {
  let storage: { copyObject: ReturnType<typeof vi.fn>; deleteObject: ReturnType<typeof vi.fn> };
  let seeder: ApplicationProductSeeder;

  function params(tx: Tx, rows: ApplicationProductSeedRow[]): ApplicationProductSeedParams {
    return {
      tx,
      vendorId: VENDOR_ID,
      adminUserId: ADMIN_ID,
      applicantUserId: APPLICANT_ID,
      originProvinceId: PROVINCE_ID,
      rows,
    };
  }

  beforeEach(() => {
    storage = {
      copyObject: vi.fn().mockResolvedValue(undefined),
      deleteObject: vi.fn().mockResolvedValue(undefined),
    };
    seeder = new ApplicationProductSeeder(storage as unknown as StorageProvider);
  });

  it('mỗi dòng sinh một tệp riêng tư, một sản phẩm DRAFT và một chứng nhận VERIFIED hiện hành', async () => {
    const { tx, inserted } = makeTx();
    const rows = [makeRow(), makeRow({ productName: 'Mật ong rừng' })];

    const result = await seeder.seed(params(tx, rows));

    expect(result.mapping).toHaveLength(2);
    expect(result.mapping.map((m) => m.applicationProductId)).toEqual(
      rows.map((row) => row.applicationProductId),
    );
    expect(inserted.media).toHaveLength(2);
    expect(inserted.products).toHaveLength(2);
    expect(inserted.certifications).toHaveLength(2);

    for (const media of inserted.media) {
      expect(media).toMatchObject({
        visibility: 'PRIVATE',
        status: 'VERIFIED',
        vendorId: VENDOR_ID,
        createdByUserId: APPLICANT_ID,
      });
      expect(media.storageKey).toMatch(
        new RegExp(`^vendor-certifications/${VENDOR_ID}/[0-9a-f-]{36}\\.pdf$`),
      );
      expect(media.sizeBytes).toBeGreaterThan(0);
    }
    for (const product of inserted.products) {
      expect(product).toMatchObject({
        vendorId: VENDOR_ID,
        categoryId: CATEGORY_ID,
        originProvinceId: PROVINCE_ID,
        status: 'DRAFT',
      });
    }
  });

  it('dòng chỉ-sản-phẩm chỉ tạo sản phẩm DRAFT, không sao chép tệp, không ghi chứng nhận (Q63)', async () => {
    const { tx, inserted } = makeTx();
    const row = makeRow();
    const productOnlyId = randomUUID();

    const result = await seeder.seed({
      ...params(tx, [row]),
      productOnlyRows: [{ applicationProductId: productOnlyId, productName: 'Mật ong rừng' }],
    });

    expect(storage.copyObject).toHaveBeenCalledTimes(1);
    expect(inserted.products).toHaveLength(2);
    expect(inserted.products[1]).toMatchObject({ name: 'Mật ong rừng', status: 'DRAFT' });
    expect(inserted.products[1]?.slug).toMatch(SLUG_PATTERN);
    expect(inserted.certifications).toHaveLength(1);
    expect(inserted.media).toHaveLength(1);
    expect(result.mapping[1]).toMatchObject({
      applicationProductId: productOnlyId,
      certificationId: null,
    });
  });

  it('sinh slug khớp ck_products_slug, khác nhau giữa hai sản phẩm trùng tên', async () => {
    const { tx, inserted } = makeTx();

    await seeder.seed(params(tx, [makeRow(), makeRow()]));

    const slugs = inserted.products.map((product) => product.slug);
    for (const slug of slugs) expect(slug).toMatch(SLUG_PATTERN);
    expect(slugs[0]).toMatch(/^che-shan-tuyet-ta-xua-[0-9a-f]{6}$/);
    expect(new Set(slugs).size).toBe(2);
  });

  it('sinh chứng nhận thoả mọi ck_product_certifications_*', async () => {
    const { tx, inserted } = makeTx();

    await seeder.seed(params(tx, [makeRow()]));

    const cert = inserted.certifications[0];
    if (cert === undefined) throw new Error('no certification inserted');
    // status / verification / current
    expect(cert.status).toBe('VERIFIED');
    expect(cert.isCurrent).toBe(true);
    expect(cert.verifiedByUserId).toBe(ADMIN_ID);
    expect(cert.verifiedAt).toBeInstanceOf(Date);
    // star, number, authority, dates
    expect([3, 4, 5]).toContain(cert.starRating);
    expect(cert.certificateNumber.trim().length).toBeGreaterThan(0);
    expect(cert.issuingAuthority.trim().length).toBeGreaterThan(0);
    expect((cert.expiresAt as Date).getTime()).toBeGreaterThan((cert.issuedAt as Date).getTime());
    // not a renewal, no review note, document is the copy
    expect(cert.renewsCertificationId).toBeUndefined();
    expect(cert.reviewNote).toBeUndefined();
    expect(cert.documentAssetId).toBeTypeOf('string');
  });

  it('vẫn chuyển chứng nhận đã hết hạn lúc duyệt (Q65)', async () => {
    const { tx, inserted } = makeTx();

    const result = await seeder.seed(
      params(tx, [
        makeRow({ issuedAt: new Date('2020-01-01'), expiresAt: new Date('2023-01-01') }),
      ]),
    );

    expect(result.mapping).toHaveLength(1);
    expect(inserted.certifications[0]).toMatchObject({ status: 'VERIFIED', isCurrent: true });
  });

  it('sao chép tệp quyết định sang khoá mới, không dùng chung khoá hồ sơ', async () => {
    const { tx, inserted } = makeTx();
    const row = makeRow();

    const result = await seeder.seed(params(tx, [row]));

    expect(storage.copyObject).toHaveBeenCalledTimes(1);
    const [source, target] = storage.copyObject.mock.calls[0] ?? [];
    expect(source).toBe(row.document.storageKey);
    expect(target).toBe(inserted.media[0]?.storageKey);
    expect(target).not.toBe(source);
    expect(result.copiedStorageKeys).toEqual([target]);
  });

  it('sao chép mọi tệp trước khi ghi DB', async () => {
    const { tx, insert } = makeTx();

    await seeder.seed(params(tx, [makeRow(), makeRow()]));

    const lastCopy = Math.max(...storage.copyObject.mock.invocationCallOrder);
    const firstInsert = Math.min(...insert.mock.invocationCallOrder);
    expect(lastCopy).toBeLessThan(firstInsert);
  });

  it('xoá các bản sao vừa tạo khi ghi DB lỗi giữa chừng, rồi ném lại lỗi', async () => {
    const { tx } = makeTx({ failOnProduct: 2 });

    await expect(seeder.seed(params(tx, [makeRow(), makeRow()]))).rejects.toThrow(
      'uq_products_slug',
    );

    const copied = storage.copyObject.mock.calls.map((call: unknown[]) => call[1]);
    expect(copied).toHaveLength(2);
    expect(storage.deleteObject.mock.calls.map((call: unknown[]) => call[0])).toEqual(copied);
  });

  it('xoá các bản sao đã tạo khi một lần sao chép lỗi', async () => {
    const { tx, inserted } = makeTx();
    storage.copyObject.mockResolvedValueOnce(undefined).mockRejectedValueOnce(new Error('R2 down'));

    await expect(seeder.seed(params(tx, [makeRow(), makeRow()]))).rejects.toThrow('R2 down');

    expect(storage.deleteObject).toHaveBeenCalledTimes(1);
    expect(storage.deleteObject.mock.calls[0]?.[0]).toBe(storage.copyObject.mock.calls[0]?.[1]);
    expect(inserted.media).toHaveLength(0);
  });

  it('discardCopies xoá từng bản sao cho người gọi khi giao dịch của họ rollback, và không bao giờ ném', async () => {
    storage.deleteObject.mockRejectedValueOnce(new Error('R2 down')).mockResolvedValue(undefined);

    await expect(seeder.discardCopies(['k1', 'k2'])).resolves.toBeUndefined();

    expect(storage.deleteObject.mock.calls.map((call: unknown[]) => call[0])).toEqual(['k1', 'k2']);
  });

  it.each([
    ['thiếu số quyết định', { certificateNumber: '  ' }],
    ['thiếu cơ quan cấp', { issuingAuthority: '' }],
    ['hạng sao ngoài 3–5', { starRating: 2 }],
    ['hạn không sau ngày cấp', { expiresAt: new Date('2024-01-01') }],
    ['thiếu tên', { productName: ' ' }],
  ])('từ chối dòng %s trước khi sao chép bất kỳ tệp nào', async (_label, override) => {
    const { tx } = makeTx();
    const bad = makeRow(override);

    await expect(seeder.seed(params(tx, [makeRow(), bad]))).rejects.toThrow(
      ApplicationProductSeedError,
    );
    expect(storage.copyObject).not.toHaveBeenCalled();
  });

  it('từ chối dòng không có tệp quyết định', async () => {
    const { tx } = makeTx();
    const bad = makeRow();
    bad.document.storageKey = '';

    await expect(seeder.seed(params(tx, [bad]))).rejects.toThrow(ApplicationProductSeedError);
  });

  it('báo rõ khi danh mục chưa phân loại chưa có (chưa chạy migration 0048)', async () => {
    const { tx } = makeTx({ placeholder: false });

    await expect(seeder.seed(params(tx, [makeRow()]))).rejects.toThrow(/migration 0048/);
    expect(storage.copyObject).not.toHaveBeenCalled();
  });

  it('không làm gì khi không có dòng nào', async () => {
    const { tx } = makeTx();

    await expect(seeder.seed(params(tx, []))).resolves.toEqual({
      mapping: [],
      copiedStorageKeys: [],
    });
  });
});
