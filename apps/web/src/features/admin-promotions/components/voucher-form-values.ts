import type { FieldNamesMarkedBoolean } from 'react-hook-form';

import {
  localInputToIso,
  optionalInt,
  requiredInt,
  toLocalInput,
} from '@/features/admin-promotions/format';
import type {
  CreatePlatformVoucherBody,
  PlatformVoucher,
  UpdatePlatformVoucherBody,
  VoucherDiscountType,
} from '@/features/admin-promotions/types';

/** Same expression as `voucherFields.code` on the server. */
export const VOUCHER_CODE_PATTERN = /^[A-Z0-9_-]+$/;

/** Numbers stay strings while typed: an empty optional field means `null`. */
export interface VoucherFormValues {
  code: string;
  title: string;
  /** Optional; `''` clears the column. */
  description: string;
  discountType: VoucherDiscountType;
  discountValue: string;
  maxDiscountMinor: string;
  minOrderValueMinor: string;
  usageLimit: string;
  startsAt: string;
  expiresAt: string;
}

export const VOUCHER_FORM_FIELDS = [
  'code',
  'title',
  'description',
  'discountType',
  'discountValue',
  'maxDiscountMinor',
  'minOrderValueMinor',
  'usageLimit',
  'startsAt',
  'expiresAt',
] as const satisfies readonly (keyof VoucherFormValues)[];

/** Figma opens "Loại giảm" on "Cố định". */
export const BLANK_VOUCHER_FORM: VoucherFormValues = {
  code: '',
  title: '',
  description: '',
  discountType: 'FIXED_AMOUNT',
  discountValue: '',
  maxDiscountMinor: '',
  minOrderValueMinor: '0',
  usageLimit: '',
  startsAt: '',
  expiresAt: '',
};

export function toVoucherFormValues(voucher: PlatformVoucher): VoucherFormValues {
  return {
    code: voucher.code,
    title: voucher.title,
    description: voucher.description ?? '',
    discountType: voucher.discountType,
    discountValue: String(voucher.discountValue),
    maxDiscountMinor: voucher.maxDiscountMinor === null ? '' : String(voucher.maxDiscountMinor),
    minOrderValueMinor: String(voucher.minOrderValueMinor),
    usageLimit: voucher.usageLimit === null ? '' : String(voucher.usageLimit),
    startsAt: toLocalInput(voucher.startsAt),
    expiresAt: toLocalInput(voucher.expiresAt),
  };
}

/** `''` is "no description", which the column stores as `null`. */
function optionalText(value: string): string | null {
  const trimmed = value.trim();
  return trimmed === '' ? null : trimmed;
}

/** A fixed amount has no ceiling to cap, so its `maxDiscountMinor` is always `null`. */
function pricing(values: VoucherFormValues): {
  discountType: VoucherDiscountType;
  discountValue: number;
  maxDiscountMinor: number | null;
} {
  return {
    discountType: values.discountType,
    discountValue: requiredInt(values.discountValue),
    maxDiscountMinor:
      values.discountType === 'PERCENTAGE' ? optionalInt(values.maxDiscountMinor) : null,
  };
}

export function toCreateBody(values: VoucherFormValues): CreatePlatformVoucherBody {
  return {
    code: values.code.trim(),
    title: values.title.trim(),
    description: optionalText(values.description),
    ...pricing(values),
    minOrderValueMinor: requiredInt(values.minOrderValueMinor),
    usageLimit: optionalInt(values.usageLimit),
    startsAt: localInputToIso(values.startsAt),
    expiresAt: localInputToIso(values.expiresAt),
    isActive: true,
  };
}

/**
 * Only what changed and is not locked. The three pricing fields travel
 * together: the server checks their shape as a whole (a percentage ceiling, no
 * cap on a fixed amount), and half of a pair is a 422 waiting to happen.
 */
export function toUpdateBody(
  values: VoucherFormValues,
  dirty: Partial<Readonly<FieldNamesMarkedBoolean<VoucherFormValues>>>,
  isLocked: (field: string) => boolean,
): UpdatePlatformVoucherBody {
  const changed = (field: keyof VoucherFormValues): boolean =>
    dirty[field] === true && !isLocked(field);

  const pricingChanged =
    (changed('discountType') || changed('discountValue') || changed('maxDiscountMinor')) &&
    !isLocked('discountType') &&
    !isLocked('discountValue');

  return {
    ...(changed('code') ? { code: values.code.trim() } : {}),
    ...(changed('title') ? { title: values.title.trim() } : {}),
    ...(changed('description') ? { description: optionalText(values.description) } : {}),
    ...(pricingChanged ? pricing(values) : {}),
    ...(changed('minOrderValueMinor')
      ? { minOrderValueMinor: requiredInt(values.minOrderValueMinor) }
      : {}),
    ...(changed('usageLimit') ? { usageLimit: optionalInt(values.usageLimit) } : {}),
    ...(changed('startsAt') ? { startsAt: localInputToIso(values.startsAt) } : {}),
    ...(changed('expiresAt') ? { expiresAt: localInputToIso(values.expiresAt) } : {}),
  };
}
