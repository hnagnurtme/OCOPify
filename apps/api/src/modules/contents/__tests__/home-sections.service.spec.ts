import { beforeEach, describe, expect, it, vi } from 'vitest';

import { type Tx } from '@/core/database/drizzle.module.js';
import { type HomeSection } from '@/core/database/schema/index.js';
import { type TransactionManager } from '@/core/database/transaction.manager.js';
import { CreateHomeSectionSchema, UpdateHomeSectionSchema } from '@/modules/contents/dto/index.js';
import {
  HomeSectionNotFoundError,
  HomeSectionOrderMismatchError,
  HomeSectionProductsInvalidError,
} from '@/modules/contents/errors/home-section.errors.js';
import { type HomeSectionsRepository } from '@/modules/contents/home-sections.repository.js';
import { HomeSectionsService } from '@/modules/contents/home-sections.service.js';
import { type ProductCard, type ProductsService } from '@/modules/products/index.js';
import { type PromotionsService } from '@/modules/promotions/index.js';
import { type VendorCard, type VendorsService } from '@/modules/vendors/index.js';

const tx = {} as unknown as Tx;
const ADMIN_ID = 'admin-1';

function section(overrides: Partial<HomeSection> = {}): HomeSection {
  return {
    id: 's-1',
    title: 'Gợi ý cho bạn',
    displayType: 'CAROUSEL',
    maxItems: 2,
    selectionMode: 'MANUAL',
    sortOrder: 0,
    isPublished: true,
    createdAt: new Date('2026-01-01T00:00:00.000Z'),
    updatedAt: new Date('2026-01-01T00:00:00.000Z'),
    ...overrides,
  };
}

function card(id: string): ProductCard {
  return {
    id,
    slug: id,
    name: `Sản phẩm ${id}`,
    summary: '',
    thumbnail: null,
    origin: null,
    vendor: { id: 'v', slug: 'v', displayName: 'HTX' },
    ocopStarRating: 4,
    defaultVariantId: `${id}-var`,
    defaultVariantName: '500g',
    priceMinor: 100000,
    currencyCode: 'VND',
    soldCount: 0,
    ratingAverage: null,
    ratingCount: 0,
  };
}

function vendor(id: string): VendorCard {
  return {
    id,
    slug: id,
    displayName: `HTX ${id}`,
    description: '',
    logo: null,
    cover: null,
    location: null,
    publishedProductCount: 1,
    fiveStarProductCount: 0,
    ratingAverage: null,
    ratingCount: 0,
    followerCount: 0,
    chatResponseRate: 95,
    farmerCount: 0,
    totalSoldCount: 0,
  };
}

describe('HomeSectionsService', () => {
  let repo: { [K in keyof HomeSectionsRepository]: ReturnType<typeof vi.fn> };
  let products: { getPublicCardsByIds: ReturnType<typeof vi.fn> };
  let promotions: {
    getCurrentPublicCampaign: ReturnType<typeof vi.fn>;
    getPublicFlashSaleProducts: ReturnType<typeof vi.fn>;
  };
  let vendors: { getPublicVendors: ReturnType<typeof vi.fn> };
  let service: HomeSectionsService;

  beforeEach(() => {
    repo = {
      findAll: vi.fn().mockResolvedValue([]),
      findById: vi.fn(),
      lockById: vi.fn(),
      lockAllIds: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
      setPublished: vi.fn(),
      delete: vi.fn(),
      reorder: vi.fn(),
      findProductsOfSections: vi.fn().mockResolvedValue([]),
      findPublicProductRefs: vi.fn().mockResolvedValue([]),
      findProductEligibility: vi.fn().mockResolvedValue([]),
      replaceProducts: vi.fn(),
      auditMutation: vi.fn(),
    };
    products = { getPublicCardsByIds: vi.fn().mockResolvedValue([]) };
    promotions = {
      getCurrentPublicCampaign: vi.fn().mockResolvedValue(null),
      getPublicFlashSaleProducts: vi.fn(),
    };
    vendors = { getPublicVendors: vi.fn() };
    const txManager = {
      runAsPublic: vi.fn((fn: (t: Tx) => Promise<unknown>) => fn(tx)),
      runAsAdmin: vi.fn((_user: string, fn: (t: Tx) => Promise<unknown>) => fn(tx)),
    } as unknown as TransactionManager;

    service = new HomeSectionsService(
      repo as unknown as HomeSectionsRepository,
      txManager,
      products as unknown as ProductsService,
      promotions as unknown as PromotionsService,
      vendors as unknown as VendorsService,
    );
  });

  describe('getPublicSections', () => {
    it('keeps the picked order, drops offline products and trims to maxItems', async () => {
      repo.findAll.mockResolvedValue([section({ maxItems: 2 })]);
      repo.findPublicProductRefs.mockResolvedValue([
        { sectionId: 's-1', productId: 'p-3' },
        { sectionId: 's-1', productId: 'p-gone' },
        { sectionId: 's-1', productId: 'p-1' },
        { sectionId: 's-1', productId: 'p-2' },
      ]);
      // The products service answers in its own order and without the offline one.
      products.getPublicCardsByIds.mockResolvedValue([card('p-1'), card('p-2'), card('p-3')]);

      const [block] = await service.getPublicSections();

      expect(block?.products.map((item) => item.id)).toEqual(['p-3', 'p-1']);
      expect(block?.flashSale).toBeNull();
      expect(block?.vendors).toEqual([]);
      expect(products.getPublicCardsByIds).toHaveBeenCalledTimes(1);
    });

    it('leaves out a section with nothing to show', async () => {
      repo.findAll.mockResolvedValue([
        section({ id: 'empty-carousel' }),
        section({ id: 'flash', displayType: 'FLASH_SALE' }),
      ]);

      await expect(service.getPublicSections()).resolves.toEqual([]);
      expect(promotions.getPublicFlashSaleProducts).not.toHaveBeenCalled();
      expect(vendors.getPublicVendors).not.toHaveBeenCalled();
    });

    it('fills a flash sale block from the running campaign and a brand block from featured vendors', async () => {
      const campaign = {
        id: 'fs-1',
        name: 'Săn Sale Giá Sốc',
        slug: 'san-sale',
        startsAt: '2026-01-01T00:00:00.000Z',
        endsAt: '2026-01-02T00:00:00.000Z',
        serverTime: '2026-01-01T01:00:00.000Z',
      };
      repo.findAll.mockResolvedValue([
        section({ id: 'flash', displayType: 'FLASH_SALE', maxItems: 1, sortOrder: 0 }),
        section({ id: 'brands', displayType: 'BRAND_LIST', maxItems: 3, sortOrder: 1 }),
        section({ id: 'brands-2', displayType: 'BRAND_LIST', maxItems: 1, sortOrder: 2 }),
      ]);
      promotions.getCurrentPublicCampaign.mockResolvedValue(campaign);
      promotions.getPublicFlashSaleProducts.mockResolvedValue({
        items: [{ id: 'e-1' }, { id: 'e-2' }],
        meta: {},
      });
      vendors.getPublicVendors.mockResolvedValue({
        items: [vendor('a'), vendor('b')],
        meta: {},
      });

      const blocks = await service.getPublicSections();

      expect(blocks.map((block) => block.id)).toEqual(['flash', 'brands', 'brands-2']);
      expect(blocks[0]?.flashSale?.campaign).toEqual(campaign);
      expect(blocks[0]?.flashSale?.items).toHaveLength(1);
      expect(blocks[1]?.vendors.map((item) => item.id)).toEqual(['a', 'b']);
      expect(blocks[2]?.vendors.map((item) => item.id)).toEqual(['a']);
      // One read per source, at the largest maxItems of that type.
      expect(vendors.getPublicVendors).toHaveBeenCalledTimes(1);
      expect(vendors.getPublicVendors).toHaveBeenCalledWith({
        page: 1,
        limit: 3,
        isFeatured: true,
      });
      expect(promotions.getPublicFlashSaleProducts).toHaveBeenCalledWith('fs-1', {
        page: 1,
        limit: 1,
      });
    });
  });

  describe('admin writes', () => {
    it('audits a create with the new state', async () => {
      repo.create.mockResolvedValue(section({ isPublished: false }));

      const created = await service.create(
        CreateHomeSectionSchema.parse({ title: 'A', displayType: 'CAROUSEL', maxItems: 2 }),
        ADMIN_ID,
      );

      expect(created.isPublished).toBe(false);
      expect(repo.auditMutation).toHaveBeenCalledWith(
        ADMIN_ID,
        's-1',
        'CREATE_HOME_SECTION',
        null,
        expect.objectContaining({ displayType: 'CAROUSEL' }),
        tx,
      );
    });

    it('answers 404 when the section to update is gone', async () => {
      repo.lockById.mockResolvedValue(null);

      await expect(
        service.update('missing', UpdateHomeSectionSchema.parse({ title: 'B' }), ADMIN_ID),
      ).rejects.toBeInstanceOf(HomeSectionNotFoundError);
      expect(repo.update).not.toHaveBeenCalled();
    });

    it('publishes once and audits only a real change', async () => {
      repo.lockById.mockResolvedValue(section({ isPublished: false }));
      repo.findById.mockResolvedValue(section({ isPublished: true }));

      await service.setPublished('s-1', true, ADMIN_ID);
      expect(repo.setPublished).toHaveBeenCalledWith('s-1', true, tx);
      expect(repo.auditMutation).toHaveBeenCalledTimes(1);

      repo.lockById.mockResolvedValue(section({ isPublished: true }));
      await service.setPublished('s-1', true, ADMIN_ID);
      expect(repo.setPublished).toHaveBeenCalledTimes(1);
      expect(repo.auditMutation).toHaveBeenCalledTimes(1);
    });

    it('deletes and audits the state it removed', async () => {
      repo.lockById.mockResolvedValue(section());

      await service.remove('s-1', ADMIN_ID);

      expect(repo.delete).toHaveBeenCalledWith('s-1', tx);
      expect(repo.auditMutation).toHaveBeenCalledWith(
        ADMIN_ID,
        's-1',
        'DELETE_HOME_SECTION',
        expect.objectContaining({ title: 'Gợi ý cho bạn' }),
        null,
        tx,
      );
    });

    it('refuses an order that does not name every section exactly once', async () => {
      repo.lockAllIds.mockResolvedValue(['a', 'b', 'c']);

      await expect(service.reorder({ sectionIds: ['a', 'b'] }, ADMIN_ID)).rejects.toBeInstanceOf(
        HomeSectionOrderMismatchError,
      );
      await expect(
        service.reorder({ sectionIds: ['a', 'b', 'x'] }, ADMIN_ID),
      ).rejects.toBeInstanceOf(HomeSectionOrderMismatchError);
      expect(repo.reorder).not.toHaveBeenCalled();
    });

    it('reorders and audits the new order', async () => {
      repo.lockAllIds.mockResolvedValue(['a', 'b']);

      await service.reorder({ sectionIds: ['b', 'a'] }, ADMIN_ID);

      expect(repo.reorder).toHaveBeenCalledWith(['b', 'a'], tx);
      expect(repo.auditMutation).toHaveBeenCalledWith(
        ADMIN_ID,
        null,
        'REORDER_HOME_SECTIONS',
        null,
        { sectionIds: ['b', 'a'] },
        tx,
      );
    });

    it('refuses products for a section that is not a carousel', async () => {
      repo.lockById.mockResolvedValue(section({ displayType: 'BRAND_LIST' }));

      await expect(
        service.setProducts('s-1', { productIds: ['p-1'] }, ADMIN_ID),
      ).rejects.toBeInstanceOf(HomeSectionProductsInvalidError);
      expect(repo.replaceProducts).not.toHaveBeenCalled();
    });

    it('refuses a product that is not on the storefront and names it', async () => {
      repo.lockById.mockResolvedValue(section());
      repo.findProductEligibility.mockResolvedValue([
        { id: 'p-1', isPublic: true },
        { id: 'p-2', isPublic: false },
      ]);

      const failure = service.setProducts(
        's-1',
        { productIds: ['p-1', 'p-2', 'p-missing'] },
        ADMIN_ID,
      );

      await expect(failure).rejects.toBeInstanceOf(HomeSectionProductsInvalidError);
      await expect(failure).rejects.toMatchObject({
        details: { productIds: ['p-2', 'p-missing'] },
      });
      expect(repo.replaceProducts).not.toHaveBeenCalled();
    });

    it('replaces the product list in the order given', async () => {
      repo.lockById.mockResolvedValue(section());
      repo.findById.mockResolvedValue(section());
      repo.findProductEligibility.mockResolvedValue([
        { id: 'p-1', isPublic: true },
        { id: 'p-2', isPublic: true },
      ]);

      await service.setProducts('s-1', { productIds: ['p-2', 'p-1'] }, ADMIN_ID);

      expect(repo.replaceProducts).toHaveBeenCalledWith('s-1', ['p-2', 'p-1'], tx);
      expect(repo.auditMutation).toHaveBeenCalledWith(
        ADMIN_ID,
        's-1',
        'SET_HOME_SECTION_PRODUCTS',
        null,
        { productIds: ['p-2', 'p-1'] },
        tx,
      );
    });
  });

  describe('DTO validation', () => {
    it('rejects maxItems above the table ceiling and an unknown display type', () => {
      expect(
        CreateHomeSectionSchema.safeParse({ title: 'A', displayType: 'CAROUSEL', maxItems: 51 })
          .success,
      ).toBe(false);
      expect(
        CreateHomeSectionSchema.safeParse({ title: 'A', displayType: 'CATEGORY', maxItems: 5 })
          .success,
      ).toBe(false);
    });

    it('rejects an empty update', () => {
      expect(UpdateHomeSectionSchema.safeParse({}).success).toBe(false);
    });
  });
});
