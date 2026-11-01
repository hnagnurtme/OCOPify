import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';

import { PLATFORM_VOUCHER_STATES } from './dto/platform-voucher.dto.js';

/**
 * `state` is derived, not stored: `platform_vouchers` has no status column.
 * One definition on the server keeps web and mobile from each inventing their
 * own "Đang chạy" (plan/09 §3.4).
 */
export const PlatformVoucherSchema = z.object({
  id: z.string(),
  code: z.string(),
  title: z.string(),
  description: z.union([z.string(), z.null()]),
  voucherScope: z.enum(['ORDER_DISCOUNT', 'SHIPPING_DISCOUNT']),
  discountType: z.enum(['PERCENTAGE', 'FIXED_AMOUNT']),
  discountValue: z.number(),
  minOrderValueMinor: z.number(),
  maxDiscountMinor: z.union([z.number(), z.null()]),
  usageLimit: z.union([z.number(), z.null()]),
  usedCount: z.number(),
  startsAt: z.string(),
  expiresAt: z.string(),
  isActive: z.boolean(),
  state: z.enum(PLATFORM_VOUCHER_STATES),
  /** Fields the admin may no longer edit, already decided by the server. */
  lockedFields: z.array(z.string()),
  createdAt: z.string(),
  updatedAt: z.string(),
});

export const PlatformVoucherStatsSchema = z.object({
  month: z.string().describe('YYYY-MM, theo giờ Việt Nam (UTC+7)'),
  runningCount: z.number().int(),
  monthlyUsageCount: z.number().int(),
  budget: z.object({
    allocatedMinor: z
      .union([z.number(), z.null()])
      .describe('Ngân sách toàn sàn của tháng; null khi tháng đó chưa đặt ngân sách'),
    spentMinor: z
      .number()
      .describe(
        'Đã chi trong tháng. Lớn hơn allocatedMinor là vượt trần: chỉ cảnh báo, không dừng voucher',
      ),
  }),
});

/** The platform-wide promotion budget of one month (plan/09 Q35). */
export const PlatformVoucherBudgetSchema = z.object({
  month: z.string().describe('YYYY-MM, theo giờ Việt Nam (UTC+7)'),
  amountMinor: z.number().int(),
  updatedAt: z.string(),
});

const PageMetaSchema = z.object({
  page: z.number().int(),
  limit: z.number().int(),
  total: z.number().int(),
  totalPages: z.number().int(),
});

export class PlatformVoucherResponseDto extends createZodDto(
  z.object({ data: PlatformVoucherSchema }),
) {}

export class PlatformVoucherPageResponseDto extends createZodDto(
  z.object({ data: z.array(PlatformVoucherSchema), meta: PageMetaSchema }),
) {}

export class PlatformVoucherBudgetResponseDto extends createZodDto(
  z.object({ data: PlatformVoucherBudgetSchema }),
) {}

export class PlatformVoucherStatsResponseDto extends createZodDto(
  z.object({ data: PlatformVoucherStatsSchema }),
) {}
