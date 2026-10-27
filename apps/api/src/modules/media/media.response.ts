import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';

export const MediaAssetResponseSchema = z.object({
  id: z.string(),
  storageKey: z.string(),
  originalFileName: z.string(),
  mimeType: z.string(),
  sizeBytes: z.number(),
  width: z.union([z.number(), z.null()]),
  height: z.union([z.number(), z.null()]),
  visibility: z.string(),
  status: z.string(),
  publicUrl: z.union([z.string(), z.undefined()]).optional(),
  /**
   * Present only for a `PRIVATE` asset read by its owner: a short-lived signed
   * URL, because a certificate scan must never be reachable without one
   * (DR-0023).
   */
  signedUrl: z.union([z.string(), z.undefined()]).optional(),
  createdAt: z.string(),
  updatedAt: z.string(),
});

export const PresignedUploadResponseSchema = z.object({
  asset: MediaAssetResponseSchema,
  uploadUrl: z.string(),
});

export class PresignedUploadResponseResponseDto extends createZodDto(
  z.object({ data: PresignedUploadResponseSchema }),
) {}

export class MediaAssetResponseResponseDto extends createZodDto(
  z.object({ data: MediaAssetResponseSchema }),
) {}
