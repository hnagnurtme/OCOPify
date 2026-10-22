import { Injectable } from '@nestjs/common';
import { and, eq, isNull, sql } from 'drizzle-orm';

import { type Tx } from '@/core/database/drizzle.module.js';
import { auditLogs } from '@/core/database/schema/audit-logs.js';
import {
  mediaAssets,
  type MediaAssetStatus,
  type MediaAssetVisibility,
} from '@/core/database/schema/media-assets.js';

export type MediaAssetEntity = typeof mediaAssets.$inferSelect;

export interface InsertMediaAssetParams {
  storageKey: string;
  originalFileName: string;
  mimeType: string;
  sizeBytes: number;
  width?: number | undefined;
  height?: number | undefined;
  visibility: MediaAssetVisibility;
  status: MediaAssetStatus;
  createdByUserId: string;
  /** The owning shop, or undefined for an asset the platform created. */
  vendorId?: string | undefined;
}

@Injectable()
export class MediaRepository {
  async lock(id: string, tx: Tx, mode: 'share' | 'update'): Promise<MediaAssetEntity | null> {
    const [row] = await tx
      .select()
      .from(mediaAssets)
      .where(and(eq(mediaAssets.id, id), isNull(mediaAssets.deletedAt)))
      .for(mode);
    return row ?? null;
  }
  async hasReferences(id: string, tx: Tx): Promise<boolean> {
    const result = await tx.execute<{ used: boolean }>(sql`SELECT
      EXISTS(SELECT 1 FROM public.categories WHERE image_asset_id = ${id} AND deleted_at IS NULL)
      OR EXISTS(SELECT 1 FROM public.vendors WHERE (logo_asset_id = ${id} OR cover_asset_id = ${id}) AND deleted_at IS NULL)
      OR EXISTS(SELECT 1 FROM public.product_images WHERE asset_id = ${id} AND deleted_at IS NULL)
      OR EXISTS(SELECT 1 FROM public.product_certifications WHERE document_asset_id = ${id} AND deleted_at IS NULL)
      OR EXISTS(SELECT 1 FROM public.banners WHERE (desktop_asset_id = ${id} OR mobile_asset_id = ${id}) AND deleted_at IS NULL)
      OR EXISTS(SELECT 1 FROM public.stories WHERE cover_asset_id = ${id} AND deleted_at IS NULL)
      AS used`);
    return result.rows[0]?.used === true;
  }
  async audit(actorId: string, id: string, action: string, tx: Tx): Promise<void> {
    await tx
      .insert(auditLogs)
      .values({ actorId, resourceType: 'MediaAsset', resourceId: id, action });
  }

  async findById(id: string, tx: Tx): Promise<MediaAssetEntity | null> {
    const results = await tx
      .select()
      .from(mediaAssets)
      .where(and(eq(mediaAssets.id, id), isNull(mediaAssets.deletedAt)))
      .limit(1);

    return results[0] ?? null;
  }

  async insert(params: InsertMediaAssetParams, tx: Tx): Promise<MediaAssetEntity> {
    const [inserted] = await tx
      .insert(mediaAssets)
      .values({
        storageKey: params.storageKey,
        originalFileName: params.originalFileName,
        mimeType: params.mimeType,
        sizeBytes: params.sizeBytes,
        width: params.width ?? null,
        height: params.height ?? null,
        visibility: params.visibility,
        status: params.status,
        createdByUserId: params.createdByUserId,
        vendorId: params.vendorId ?? null,
      })
      .returning();

    if (!inserted) {
      throw new Error('Không thể thêm mới media asset vào cơ sở dữ liệu');
    }

    return inserted;
  }

  async updateStatus(
    id: string,
    status: MediaAssetStatus,
    verified: {
      storageKey: string;
      mimeType: string;
      sizeBytes: number;
      width: number;
      height: number;
    },
    tx: Tx,
  ): Promise<MediaAssetEntity | null> {
    const [updated] = await tx
      .update(mediaAssets)
      .set({
        status,
        ...verified,
        updatedAt: new Date(),
      })
      .where(
        and(
          eq(mediaAssets.id, id),
          eq(mediaAssets.status, 'PENDING'),
          isNull(mediaAssets.deletedAt),
        ),
      )
      .returning();

    return updated ?? null;
  }

  async softDelete(id: string, tx: Tx): Promise<MediaAssetEntity | null> {
    const [deleted] = await tx
      .update(mediaAssets)
      .set({
        deletedAt: new Date(),
        updatedAt: new Date(),
      })
      .where(and(eq(mediaAssets.id, id), isNull(mediaAssets.deletedAt)))
      .returning();

    return deleted ?? null;
  }
}
