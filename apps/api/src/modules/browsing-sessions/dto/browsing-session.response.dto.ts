import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';

export const BrowsingSessionMetadataSchema = z
  .object({
    id: z.string().uuid().describe('ID định danh của phiên duyệt web'),
    expiresAt: z.string().datetime().describe('Thời điểm hết hạn của phiên (ISO 8601 UTC)'),
  })
  .strict();

export class BrowsingSessionMetadataDto extends createZodDto(BrowsingSessionMetadataSchema) {}

export const BrowsingSessionResponseSchema = z.object({
  data: BrowsingSessionMetadataSchema,
});

export class BrowsingSessionResponseDto extends createZodDto(BrowsingSessionResponseSchema) {}
