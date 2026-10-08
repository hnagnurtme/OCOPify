import type { z } from 'zod';

import { type mediaAssets } from '@/core/database/schema/media-assets.js';

import type { MediaAssetResponseSchema } from './media.response.js';

export type MediaAssetEntity = typeof mediaAssets.$inferSelect;

export type MediaAssetResponse = z.infer<typeof MediaAssetResponseSchema>;

export function toMediaAssetResponse(
  entity: MediaAssetEntity,
  publicUrl?: string,
): MediaAssetResponse {
  return {
    id: entity.id,
    storageKey: entity.storageKey,
    originalFileName: entity.originalFileName,
    mimeType: entity.mimeType,
    sizeBytes: entity.sizeBytes,
    width: entity.width,
    height: entity.height,
    visibility: entity.visibility,
    status: entity.status,
    publicUrl: entity.visibility === 'PUBLIC' ? publicUrl : undefined,
    createdAt: entity.createdAt.toISOString(),
    updatedAt: entity.updatedAt.toISOString(),
  };
}
