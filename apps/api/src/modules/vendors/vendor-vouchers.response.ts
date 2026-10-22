import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';

import { VENDOR_VOUCHER_STATUSES } from './dto/vendor-voucher.dto.js';

/**
 * `status` is derived, not stored: `vendor_vouchers` has no status column, and
 * deriving it in the mapper is what keeps web and mobile from each inventing
 * their own definition of "Đang chạy" (plan/06 §4.1).
 */
export const VendorVoucherDetailSchema = z.object({
  id: z.string(),
  code: z.string(),
  title: z.string(),
  description: z.union([z.string(), z.null()]),
  discountType: z.enum(['PERCENTAGE', 'FIXED_AMOUNT']),
  discountValue: z.number(),
  minOrderValueMinor: z.number(),
  maxDiscountMinor: z.union([z.number(), z.null()]),
  usageLimit: z.union([z.number(), z.null()]),
  usedCount: z.number(),
  startsAt: z.string(),
  expiresAt: z.string(),
  isActive: z.boolean(),
  status: z.enum(VENDOR_VOUCHER_STATUSES),
  /** Four fields the shop may no longer edit, already decided by the server. */
  lockedFields: z.array(z.string()),
  createdAt: z.string(),
  updatedAt: z.string(),
});

const PageMetaSchema = z.object({
  page: z.number().int(),
  limit: z.number().int(),
  total: z.number().int(),
  totalPages: z.number().int(),
});

export class VendorVoucherDetailResponseDto extends createZodDto(
  z.object({ data: VendorVoucherDetailSchema }),
) {}

export class VendorVoucherPageResponseDto extends createZodDto(
  z.object({ data: z.array(VendorVoucherDetailSchema), meta: PageMetaSchema }),
) {}
