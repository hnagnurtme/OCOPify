import { type mediaAssets } from '@/core/database/schema/media-assets.js';

export type MediaAssetEntity = typeof mediaAssets.$inferSelect;

export interface MediaAssetResponse {
  id: string;
  storageKey: string;
  originalFileName: string;
  mimeType: string;
  sizeBytes: number;
  width: number | null;
  height: number | null;
  visibility: string;
  status: string;
  publicUrl?: string | undefined;
  createdAt: string;
  updatedAt: string;
}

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
