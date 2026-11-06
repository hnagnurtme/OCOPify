import { HttpStatus, Inject, Injectable } from '@nestjs/common';

import { type Tx } from '@/core/database/drizzle.module.js';
import { type HomeSection } from '@/core/database/schema/index.js';
import { TransactionManager } from '@/core/database/transaction.manager.js';
import { AppError } from '@/core/errors/app.error.js';
import { ProductsService } from '@/modules/products/index.js';
import { PromotionsService } from '@/modules/promotions/index.js';
import { VendorsService } from '@/modules/vendors/index.js';

import {
  type CreateHomeSectionDto,
  type ReorderHomeSectionsDto,
  type SetHomeSectionProductsDto,
  type UpdateHomeSectionDto,
} from './dto/index.js';
import {
  HomeSectionNotFoundError,
  HomeSectionOrderMismatchError,
  HomeSectionProductsInvalidError,
} from './errors/home-section.errors.js';
import { HomeSectionsRepository, type HomeSectionProductRow } from './home-sections.repository.js';
import { type AdminHomeSection, type PublicHomeSection } from './home-sections.response.js';

/** `AppError.status` is a plain number; compare it with one. */
const NOT_FOUND: number = HttpStatus.NOT_FOUND;

type FlashSaleBlock = PublicHomeSection['flashSale'];
type VendorCards = PublicHomeSection['vendors'];

function toAdminHomeSection(
  section: HomeSection,
  productRows: readonly HomeSectionProductRow[],
): AdminHomeSection {
  return {
    id: section.id,
    title: section.title,
    displayType: section.displayType,
    maxItems: section.maxItems,
    selectionMode: section.selectionMode,
    sortOrder: section.sortOrder,
    isPublished: section.isPublished,
    products: productRows.map((row) => ({
      id: row.productId,
      name: row.name,
      slug: row.slug,
      status: row.status,
      isPublic: row.isPublic,
    })),
    createdAt: section.createdAt.toISOString(),
    updatedAt: section.updatedAt.toISOString(),
  };
}

function snapshot(section: HomeSection): Record<string, unknown> {
  return {
    title: section.title,
    displayType: section.displayType,
    maxItems: section.maxItems,
    selectionMode: section.selectionMode,
    sortOrder: section.sortOrder,
    isPublished: section.isPublished,
  };
}

function groupBy<T>(rows: readonly T[], keyOf: (row: T) => string): Map<string, T[]> {
  const groups = new Map<string, T[]>();
  for (const row of rows) {
    const key = keyOf(row);
    const group = groups.get(key);
    if (group) group.push(row);
    else groups.set(key, [row]);
  }
  return groups;
}

/**
 * "Phân khu Nổi bật" (plan/09 §3.5, Q39): the admin table of home-page blocks
 * and the one public read the home page renders them from.
 *
 * Only `CAROUSEL` owns content (`home_section_products`). `FLASH_SALE` shows
 * the flash sale running now and `BRAND_LIST` the featured cooperatives, both
 * read through their own module's public service so the eligibility rules
 * live in one place.
 */
@Injectable()
export class HomeSectionsService {
  constructor(
    @Inject(HomeSectionsRepository) private readonly repo: HomeSectionsRepository,
    @Inject(TransactionManager) private readonly txManager: TransactionManager,
    @Inject(ProductsService) private readonly productsService: ProductsService,
    @Inject(PromotionsService) private readonly promotionsService: PromotionsService,
    @Inject(VendorsService) private readonly vendorsService: VendorsService,
  ) {}

  /* ==========================================================================
     Public storefront
     ========================================================================== */

  /**
   * The published sections in order, each with what it shows. A section with
   * nothing to show — no running flash sale, no featured cooperative, every
   * picked product offline — is left out, so the home page never draws an
   * empty block.
   */
  async getPublicSections(): Promise<PublicHomeSection[]> {
    const { sections, cardsBySection } = await this.txManager.runAsPublic(async (tx) => {
      const published = await this.repo.findAll(tx);
      const carouselIds = published
        .filter((section) => section.displayType === 'CAROUSEL')
        .map((section) => section.id);
      const refs = await this.repo.findPublicProductRefs(carouselIds, tx);
      const cards = await this.productsService.getPublicCardsByIds(
        refs.map((ref) => ref.productId),
        tx,
      );
      const cardById = new Map(cards.map((card) => [card.id, card]));
      const bySection = new Map<string, PublicHomeSection['products']>();
      for (const [sectionId, sectionRefs] of groupBy(refs, (ref) => ref.sectionId)) {
        bySection.set(
          sectionId,
          sectionRefs.flatMap((ref) => {
            const card = cardById.get(ref.productId);
            return card ? [card] : [];
          }),
        );
      }
      return { sections: published, cardsBySection: bySection };
    });

    const flashSaleLimit = this.largestMaxItems(sections, 'FLASH_SALE');
    const brandLimit = this.largestMaxItems(sections, 'BRAND_LIST');
    const [flashSale, vendors] = await Promise.all([
      flashSaleLimit === 0 ? Promise.resolve(null) : this.loadFlashSale(flashSaleLimit),
      brandLimit === 0 ? Promise.resolve([]) : this.loadFeaturedVendors(brandLimit),
    ]);

    const result: PublicHomeSection[] = [];
    for (const section of sections) {
      const block: PublicHomeSection = {
        id: section.id,
        title: section.title,
        displayType: section.displayType,
        sortOrder: section.sortOrder,
        products: [],
        flashSale: null,
        vendors: [],
      };
      switch (section.displayType) {
        case 'CAROUSEL':
          block.products = (cardsBySection.get(section.id) ?? []).slice(0, section.maxItems);
          if (block.products.length === 0) continue;
          break;
        case 'FLASH_SALE':
          if (flashSale === null) continue;
          block.flashSale = {
            campaign: flashSale.campaign,
            items: flashSale.items.slice(0, section.maxItems),
          };
          if (block.flashSale.items.length === 0) continue;
          break;
        case 'BRAND_LIST':
          block.vendors = vendors.slice(0, section.maxItems);
          if (block.vendors.length === 0) continue;
          break;
      }
      result.push(block);
    }
    return result;
  }

  private largestMaxItems(
    sections: readonly HomeSection[],
    displayType: HomeSection['displayType'],
  ): number {
    return sections
      .filter((section) => section.displayType === displayType)
      .reduce((largest, section) => Math.max(largest, section.maxItems), 0);
  }

  private async loadFlashSale(limit: number): Promise<FlashSaleBlock> {
    const campaign = await this.promotionsService.getCurrentPublicCampaign();
    if (campaign === null) return null;
    try {
      const { items } = await this.promotionsService.getPublicFlashSaleProducts(campaign.id, {
        page: 1,
        limit,
      });
      return { campaign, items };
    } catch (error) {
      // The campaign ended between the two reads: the block simply disappears
      // rather than failing the whole home page.
      if (error instanceof AppError && error.status === NOT_FOUND) return null;
      throw error;
    }
  }

  private async loadFeaturedVendors(limit: number): Promise<VendorCards> {
    const { items } = await this.vendorsService.getPublicVendors({
      page: 1,
      limit,
      isFeatured: true,
    });
    return items;
  }

  /* ==========================================================================
     Admin
     ========================================================================== */

  async listForAdmin(userId: string): Promise<AdminHomeSection[]> {
    return this.txManager.runAsAdmin(userId, (tx) => this.readAllInTx(tx));
  }

  async create(dto: CreateHomeSectionDto, userId: string): Promise<AdminHomeSection> {
    return this.txManager.runAsAdmin(userId, async (tx) => {
      const created = await this.repo.create(dto, tx);
      await this.repo.auditMutation(
        userId,
        created.id,
        'CREATE_HOME_SECTION',
        null,
        snapshot(created),
        tx,
      );
      return toAdminHomeSection(created, []);
    });
  }

  async update(id: string, dto: UpdateHomeSectionDto, userId: string): Promise<AdminHomeSection> {
    return this.txManager.runAsAdmin(userId, async (tx) => {
      const before = await this.requireLocked(id, tx);
      await this.repo.update(id, dto, tx);
      const after = await this.readOneInTx(id, tx);
      await this.repo.auditMutation(
        userId,
        id,
        'UPDATE_HOME_SECTION',
        snapshot(before),
        {
          title: dto.title,
          displayType: dto.displayType,
          maxItems: dto.maxItems,
          selectionMode: dto.selectionMode,
        },
        tx,
      );
      return after;
    });
  }

  /** "Xóa" (`449:27205`): gone for good, its product list with it. */
  async remove(id: string, userId: string): Promise<void> {
    return this.txManager.runAsAdmin(userId, async (tx) => {
      const before = await this.requireLocked(id, tx);
      await this.repo.delete(id, tx);
      await this.repo.auditMutation(userId, id, 'DELETE_HOME_SECTION', snapshot(before), null, tx);
    });
  }

  /**
   * "Hiển thị" / "Ẩn" (`449:27511`, `449:25218`). Idempotent: asking for the
   * state a section is already in answers with the section and writes no
   * audit row, because nothing changed.
   */
  async setPublished(id: string, isPublished: boolean, userId: string): Promise<AdminHomeSection> {
    return this.txManager.runAsAdmin(userId, async (tx) => {
      const before = await this.requireLocked(id, tx);
      if (before.isPublished !== isPublished) {
        await this.repo.setPublished(id, isPublished, tx);
        await this.repo.auditMutation(
          userId,
          id,
          isPublished ? 'PUBLISH_HOME_SECTION' : 'UNPUBLISH_HOME_SECTION',
          { isPublished: before.isPublished },
          { isPublished },
          tx,
        );
      }
      return this.readOneInTx(id, tx);
    });
  }

  /** The "Thứ tự" column: the whole order, so two arrows never race on one swap. */
  async reorder(dto: ReorderHomeSectionsDto, userId: string): Promise<AdminHomeSection[]> {
    return this.txManager.runAsAdmin(userId, async (tx) => {
      const existing = await this.repo.lockAllIds(tx);
      const requested = new Set(dto.sectionIds);
      if (existing.length !== requested.size || existing.some((id) => !requested.has(id))) {
        throw new HomeSectionOrderMismatchError();
      }
      await this.repo.reorder(dto.sectionIds, tx);
      await this.repo.auditMutation(
        userId,
        null,
        'REORDER_HOME_SECTIONS',
        null,
        { sectionIds: dto.sectionIds },
        tx,
      );
      return this.readAllInTx(tx);
    });
  }

  /**
   * The hand-picked list of a `CAROUSEL`. Every product must be on the
   * storefront when it is picked; one that goes offline later simply drops
   * out of the public read (RLS on `home_section_products`).
   */
  async setProducts(
    id: string,
    dto: SetHomeSectionProductsDto,
    userId: string,
  ): Promise<AdminHomeSection> {
    return this.txManager.runAsAdmin(userId, async (tx) => {
      const section = await this.requireLocked(id, tx);
      if (section.displayType !== 'CAROUSEL') {
        throw new HomeSectionProductsInvalidError(
          'chỉ phân khu kiểu Carousel mới có danh sách sản phẩm tuyển tay',
          { displayType: section.displayType },
        );
      }

      const eligibility = await this.repo.findProductEligibility(dto.productIds, tx);
      const publicIds = new Set(eligibility.filter((row) => row.isPublic).map((row) => row.id));
      const rejected = dto.productIds.filter((productId) => !publicIds.has(productId));
      if (rejected.length > 0) {
        throw new HomeSectionProductsInvalidError(
          `${String(rejected.length)} sản phẩm không tồn tại hoặc chưa hiển thị trên sàn`,
          { productIds: rejected },
        );
      }

      await this.repo.replaceProducts(id, dto.productIds, tx);
      await this.repo.auditMutation(
        userId,
        id,
        'SET_HOME_SECTION_PRODUCTS',
        null,
        { productIds: dto.productIds },
        tx,
      );
      return this.readOneInTx(id, tx);
    });
  }

  private async requireLocked(id: string, tx: Tx): Promise<HomeSection> {
    const section = await this.repo.lockById(id, tx);
    if (!section) throw new HomeSectionNotFoundError(id);
    return section;
  }

  private async readOneInTx(id: string, tx: Tx): Promise<AdminHomeSection> {
    const section = await this.repo.findById(id, tx);
    if (!section) throw new HomeSectionNotFoundError(id);
    const rows = await this.repo.findProductsOfSections([id], tx);
    return toAdminHomeSection(section, rows);
  }

  private async readAllInTx(tx: Tx): Promise<AdminHomeSection[]> {
    const sections = await this.repo.findAll(tx);
    const rows = await this.repo.findProductsOfSections(
      sections.map((section) => section.id),
      tx,
    );
    const bySection = groupBy(rows, (row) => row.sectionId);
    return sections.map((section) => toAdminHomeSection(section, bySection.get(section.id) ?? []));
  }
}
