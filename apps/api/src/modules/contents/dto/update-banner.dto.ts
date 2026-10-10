import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';

import { BannerTargetSchema } from './create-banner.dto.js';

export const UpdateBannerSchema = z
  .object({
    title: z.string().trim().min(1).max(255).optional(),
    description: z.string().trim().max(1000).optional(),
    desktopAssetId: z.string().uuid().optional(),
    mobileAssetId: z.string().uuid().nullable().optional(),
    cta: BannerTargetSchema.nullable().optional(),
    startsAt: z.coerce.date().optional(),
    endsAt: z.coerce.date().nullable().optional(),
    sortOrder: z.number().int().min(0).optional(),
  })
  .strict()
  .refine(
    (data) => {
      if (data.startsAt !== undefined && data.endsAt !== undefined && data.endsAt !== null) {
        return data.endsAt > data.startsAt;
      }
      return true;
    },
    {
      message: 'Thời gian kết thúc phải sau thời gian bắt đầu',
      path: ['endsAt'],
    },
  );

export class UpdateBannerDto extends createZodDto(UpdateBannerSchema) {}
