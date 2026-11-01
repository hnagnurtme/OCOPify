import type { z } from 'zod';

import { type PlatformVoucher } from '@/core/database/schema/platform-vouchers.js';

import { type PlatformVoucherState } from './dto/platform-voucher.dto.js';
import type { PlatformVoucherSchema } from './platform-voucher.response.js';

export type PlatformVoucherView = z.infer<typeof PlatformVoucherSchema>;

/**
 * Q36 (plan/09 §7.1): sau lượt dùng đầu chỉ còn sửa được `title`,
 * `description`, `usageLimit` (không nhỏ hơn `used_count`), `expiresAt` và
 * `isActive`. Mọi trường quyết định giá trị của voucher đã được một đơn dùng
 * thì khoá. Đổi luật này thì đổi ở đây và ở service.
 */
export const PLATFORM_VOUCHER_FIELDS_LOCKED_BY_USAGE = [
  'code',
  'discountType',
  'discountValue',
  'minOrderValueMinor',
  'maxDiscountMinor',
  'startsAt',
] as const;

/**
 * The derived state, in the same order as the SQL `CASE` in the repository.
 * An exhausted voucher (`used_count >= usage_limit`) reads as `EXPIRED`: the
 * table has only four states and it can no longer be redeemed.
 */
export function derivePlatformVoucherState(
  voucher: Pick<
    PlatformVoucher,
    'startsAt' | 'expiresAt' | 'usageLimit' | 'usedCount' | 'isActive'
  >,
  now: Date = new Date(),
): PlatformVoucherState {
  if (voucher.startsAt.getTime() > now.getTime()) return 'SCHEDULED';
  if (voucher.expiresAt.getTime() <= now.getTime()) return 'EXPIRED';
  if (voucher.usageLimit !== null && voucher.usedCount >= voucher.usageLimit) return 'EXPIRED';
  if (!voucher.isActive) return 'PAUSED';
  return 'RUNNING';
}

export function toPlatformVoucherView(
  entity: PlatformVoucher,
  now: Date = new Date(),
): PlatformVoucherView {
  return {
    id: entity.id,
    code: entity.code,
    title: entity.title,
    description: entity.description,
    voucherScope: entity.voucherScope,
    discountType: entity.discountType,
    discountValue: entity.discountValue,
    minOrderValueMinor: Number(entity.minOrderValueMinor),
    maxDiscountMinor: entity.maxDiscountMinor === null ? null : Number(entity.maxDiscountMinor),
    usageLimit: entity.usageLimit,
    usedCount: entity.usedCount,
    startsAt: entity.startsAt.toISOString(),
    expiresAt: entity.expiresAt.toISOString(),
    isActive: entity.isActive,
    state: derivePlatformVoucherState(entity, now),
    lockedFields: entity.usedCount > 0 ? [...PLATFORM_VOUCHER_FIELDS_LOCKED_BY_USAGE] : [],
    createdAt: entity.createdAt.toISOString(),
    updatedAt: entity.updatedAt.toISOString(),
  };
}
