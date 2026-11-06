import { Injectable } from '@nestjs/common';
import { and, asc, eq, inArray, isNull, sql } from 'drizzle-orm';

import { type Tx } from '@/core/database/drizzle.module.js';
import {
  auditLogs,
  homeSectionProducts,
  homeSections,
  products,
  type HomeSection,
} from '@/core/database/schema/index.js';

import { type CreateHomeSectionDto, type UpdateHomeSectionDto } from './dto/index.js';

/** One hand-picked product as the admin table needs it. */
export interface HomeSectionProductRow {
  sectionId: string;
  productId: string;
  name: string;
  slug: string;
  status: string;
  isPublic: boolean;
}

/** The public read of a published section's products: ids only, in display order. */
export interface PublicSectionProductRef {
  sectionId: string;
  productId: string;
}

export interface ProductEligibility {
  id: string;
  isPublic: boolean;
}

/**
 * `home_sections` and `home_section_products` (migration 0036). Every method
 * takes the caller's transaction: RLS decides what a mode sees, so the same
 * read returns hidden sections to `admin` and only published ones to
 * `public`.
 */
@Injectable()
export class HomeSectionsRepository {
  async findAll(tx: Tx): Promise<HomeSection[]> {
    return tx
      .select()
      .from(homeSections)
      .orderBy(asc(homeSections.sortOrder), asc(homeSections.createdAt), asc(homeSections.id));
  }

  async findById(id: string, tx: Tx): Promise<HomeSection | null> {
    const [row] = await tx.select().from(homeSections).where(eq(homeSections.id, id)).limit(1);
    return row ?? null;
  }

  async lockById(id: string, tx: Tx): Promise<HomeSection | null> {
    const [row] = await tx
      .select()
      .from(homeSections)
      .where(eq(homeSections.id, id))
      .for('update')
      .limit(1);
    return row ?? null;
  }

  /** Every section id, locked, so a reorder cannot interleave with a create or a delete. */
  async lockAllIds(tx: Tx): Promise<string[]> {
    const rows = await tx.select({ id: homeSections.id }).from(homeSections).for('update');
    return rows.map((row) => row.id);
  }

  async create(dto: CreateHomeSectionDto, tx: Tx): Promise<HomeSection> {
    const [created] = await tx
      .insert(homeSections)
      .values({
        title: dto.title,
        displayType: dto.displayType,
        maxItems: dto.maxItems,
        selectionMode: dto.selectionMode,
        isPublished: false,
        // Last position. Two concurrent creates may share a number; the next
        // reorder from the admin table renumbers every row.
        sortOrder: sql`(SELECT COALESCE(MAX(${homeSections.sortOrder}) + 1, 0) FROM ${homeSections})`,
      })
      .returning();
    if (!created) throw new Error('INSERT home_sections returned no row');
    return created;
  }

  async update(id: string, dto: UpdateHomeSectionDto, tx: Tx): Promise<void> {
    const patch: Partial<typeof homeSections.$inferInsert> = {};
    if (dto.title !== undefined) patch.title = dto.title;
    if (dto.displayType !== undefined) patch.displayType = dto.displayType;
    if (dto.maxItems !== undefined) patch.maxItems = dto.maxItems;
    if (dto.selectionMode !== undefined) patch.selectionMode = dto.selectionMode;
    await tx.update(homeSections).set(patch).where(eq(homeSections.id, id));
  }

  async setPublished(id: string, isPublished: boolean, tx: Tx): Promise<void> {
    await tx.update(homeSections).set({ isPublished }).where(eq(homeSections.id, id));
  }

  /** Hard delete (Figma: "loại bỏ hoàn toàn"); `home_section_products` cascades. */
  async delete(id: string, tx: Tx): Promise<void> {
    await tx.delete(homeSections).where(eq(homeSections.id, id));
  }

  /** Positions 0..n-1 in the order given, in one statement. */
  async reorder(orderedIds: readonly string[], tx: Tx): Promise<void> {
    if (orderedIds.length === 0) return;
    const idArray = sql`ARRAY[${sql.join(
      orderedIds.map((id) => sql`${id}`),
      sql`, `,
    )}]::uuid[]`;
    await tx.execute(sql`
      UPDATE ${homeSections} AS h
      SET sort_order = o.ord - 1
      FROM unnest(${idArray}) WITH ORDINALITY AS o(id, ord)
      WHERE h.id = o.id
    `);
  }

  /** Every attached product of the given sections, with what the admin row shows. */
  async findProductsOfSections(
    sectionIds: readonly string[],
    tx: Tx,
  ): Promise<HomeSectionProductRow[]> {
    if (sectionIds.length === 0) return [];
    return tx
      .select({
        sectionId: homeSectionProducts.sectionId,
        productId: homeSectionProducts.productId,
        name: products.name,
        slug: products.slug,
        status: products.status,
        isPublic: sql<boolean>`public.catalog_product_is_public(${products.id})`,
      })
      .from(homeSectionProducts)
      .innerJoin(products, eq(products.id, homeSectionProducts.productId))
      .where(inArray(homeSectionProducts.sectionId, [...sectionIds]))
      .orderBy(
        asc(homeSectionProducts.sectionId),
        asc(homeSectionProducts.sortOrder),
        asc(homeSectionProducts.createdAt),
      );
  }

  /**
   * The public read. RLS on `home_section_products` already drops rows of a
   * hidden section and products that are not public, so no filter is
   * repeated here.
   */
  async findPublicProductRefs(
    sectionIds: readonly string[],
    tx: Tx,
  ): Promise<PublicSectionProductRef[]> {
    if (sectionIds.length === 0) return [];
    return tx
      .select({
        sectionId: homeSectionProducts.sectionId,
        productId: homeSectionProducts.productId,
      })
      .from(homeSectionProducts)
      .where(inArray(homeSectionProducts.sectionId, [...sectionIds]))
      .orderBy(
        asc(homeSectionProducts.sectionId),
        asc(homeSectionProducts.sortOrder),
        asc(homeSectionProducts.createdAt),
      );
  }

  /** Which of the ids exist (not soft-deleted) and are public right now. */
  async findProductEligibility(
    productIds: readonly string[],
    tx: Tx,
  ): Promise<ProductEligibility[]> {
    if (productIds.length === 0) return [];
    return tx
      .select({
        id: products.id,
        isPublic: sql<boolean>`public.catalog_product_is_public(${products.id})`,
      })
      .from(products)
      .where(and(inArray(products.id, [...productIds]), isNull(products.deletedAt)));
  }

  /** Replaces the whole list: positions follow the order given. */
  async replaceProducts(sectionId: string, productIds: readonly string[], tx: Tx): Promise<void> {
    await tx.delete(homeSectionProducts).where(eq(homeSectionProducts.sectionId, sectionId));
    if (productIds.length === 0) return;
    await tx.insert(homeSectionProducts).values(
      productIds.map((productId, index) => ({
        sectionId,
        productId,
        sortOrder: index,
      })),
    );
  }

  async auditMutation(
    actorId: string,
    sectionId: string | null,
    action: string,
    beforeState: Record<string, unknown> | null,
    afterState: Record<string, unknown> | null,
    tx: Tx,
  ): Promise<void> {
    await tx.insert(auditLogs).values({
      actorId,
      action,
      resourceType: 'HomeSection',
      resourceId: sectionId,
      beforeState: beforeState ?? undefined,
      afterState: afterState ?? undefined,
    });
  }
}
