import type { z } from 'zod';

import { type VendorVoucherStatus } from './dto/vendor-voucher.dto.js';
import type { VendorVoucherEntity } from './vendor-vouchers.repository.js';
import type { VendorVoucherDetailSchema } from './vendor-vouchers.response.js';

export type VendorVoucherDetail = z.infer<typeof VendorVoucherDetailSchema>;

/**
 * The four fields a voucher freezes once somebody has redeemed it. Changing
 * any of them mid-flight changes a promise already made to a shopper
 * (plan/06 §4.1 constraint 2); `code` joins them because a code in a
 * shopper's hands must keep working.
 */
export const VOUCHER_FIELDS_LOCKED_BY_USAGE = [
  'code',
  'discountType',
  'discountValue',
  'maxDiscountMinor',
  'minOrderValueMinor',
] as const;

/**
 * The display status, derived in the order `plan/06` §4.1 lists: a voucher
 * that has both expired and been paused reads as `EXPIRED`.
 */
export function deriveVoucherStatus(
  voucher: Pick<
    VendorVoucherEntity,
    'startsAt' | 'expiresAt' | 'usageLimit' | 'usedCount' | 'isActive'
  >,
  now: Date = new Date(),
): VendorVoucherStatus {
  if (voucher.startsAt.getTime() > now.getTime()) return 'SCHEDULED';
  if (voucher.expiresAt.getTime() <= now.getTime()) return 'EXPIRED';
  if (voucher.usageLimit !== null && voucher.usedCount >= voucher.usageLimit) return 'EXHAUSTED';
  if (!voucher.isActive) return 'PAUSED';
  return 'RUNNING';
}

export function toVendorVoucherDetail(
  entity: VendorVoucherEntity,
  now: Date = new Date(),
): VendorVoucherDetail {
  return {
    id: entity.id,
    code: entity.code,
    title: entity.title,
    description: entity.description,
    discountType: entity.discountType,
    discountValue: entity.discountValue,
    minOrderValueMinor: Number(entity.minOrderValueMinor),
    maxDiscountMinor: entity.maxDiscountMinor === null ? null : Number(entity.maxDiscountMinor),
    usageLimit: entity.usageLimit,
    usedCount: entity.usedCount,
    startsAt: entity.startsAt.toISOString(),
    expiresAt: entity.expiresAt.toISOString(),
    isActive: entity.isActive,
    status: deriveVoucherStatus(entity, now),
    lockedFields: entity.usedCount > 0 ? [...VOUCHER_FIELDS_LOCKED_BY_USAGE] : [],
    createdAt: entity.createdAt.toISOString(),
    updatedAt: entity.updatedAt.toISOString(),
  };
}
