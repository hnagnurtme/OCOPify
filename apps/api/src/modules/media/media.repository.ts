import { Injectable } from '@nestjs/common';
import { and, eq, isNull } from 'drizzle-orm';

import { type Tx } from '@/core/database/drizzle.module.js';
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
}

@Injectable()
export class MediaRepository {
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
    dimensions: { width?: number | undefined; height?: number | undefined },
    tx: Tx,
  ): Promise<MediaAssetEntity | null> {
    const [updated] = await tx
      .update(mediaAssets)
      .set({
        status,
        ...(dimensions.width !== undefined && { width: dimensions.width }),
        ...(dimensions.height !== undefined && { height: dimensions.height }),
        updatedAt: new Date(),
      })
      .where(eq(mediaAssets.id, id))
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
