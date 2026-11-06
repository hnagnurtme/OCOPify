import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';

/**
 * A shop attaches a photo it has uploaded and confirmed (DR-0055 §2). The
 * product is the path's, the shop is the session's, and the position is the
 * server's — the new photo goes last.
 */
export const AttachProductImageSchema = z
  .object({
    assetId: z.string().uuid(),
    altText: z.string().trim().max(255).optional(),
  })
  .strict();

export class AttachProductImageDto extends createZodDto(AttachProductImageSchema) {}
