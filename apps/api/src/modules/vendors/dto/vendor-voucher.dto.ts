import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';

export const VENDOR_VOUCHER_SORT_FIELDS = ['createdAt', 'expiresAt', 'code', 'usedCount'] as const;

export const VENDOR_VOUCHER_STATUSES = [
  'SCHEDULED',
  'RUNNING',
  'PAUSED',
  'EXHAUSTED',
  'EXPIRED',
] as const;

export type VendorVoucherStatus = (typeof VENDOR_VOUCHER_STATUSES)[number];

export const QueryVendorVouchersSchema = z
  .object({
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(20),
    // Explicit allow-list: a free-text `sortBy` is an ORDER BY the client
    // writes (rule 06 §B4).
    sortBy: z.enum(VENDOR_VOUCHER_SORT_FIELDS).default('createdAt'),
    sortOrder: z.enum(['asc', 'desc']).default('desc'),
    status: z.enum(VENDOR_VOUCHER_STATUSES).optional(),
    search: z.string().trim().max(100).optional(),
  })
  .strict();

export class QueryVendorVouchersDto extends createZodDto(QueryVendorVouchersSchema) {}

/**
 * `usedCount` is absent on purpose, here and in the update schema: it is the
 * consequence of shoppers redeeming the voucher, never an input of the form
 * (plan/06 §4.1 constraint 1). `.strict()` turns a client that sends it into a
 * 400 instead of a silently ignored field.
 */
const voucherFields = {
  code: z
    .string()
    .trim()
    .min(3)
    .max(32)
    .regex(/^[A-Z0-9_-]+$/, {
      message: 'Mã ưu đãi chỉ gồm chữ in hoa, chữ số, dấu gạch ngang và gạch dưới',
    }),
  title: z.string().trim().min(1).max(255),
  description: z.string().trim().max(2000).nullable().optional(),
  discountType: z.enum(['PERCENTAGE', 'FIXED_AMOUNT']),
  discountValue: z.number().int().positive(),
  minOrderValueMinor: z.number().int().min(0).default(0),
  maxDiscountMinor: z.number().int().positive().nullable().optional(),
  usageLimit: z.number().int().positive().nullable().optional(),
  startsAt: z.string().datetime({ offset: true }),
  expiresAt: z.string().datetime({ offset: true }),
  isActive: z.boolean().default(true),
};

/**
 * The two rules a CHECK constraint cannot carry: a percentage has a ceiling of
 * 100, and a fixed amount has no ceiling to cap (plan/06 §4.1 constraint 4).
 */
function refineDiscountShape(
  value: {
    discountType?: 'PERCENTAGE' | 'FIXED_AMOUNT' | undefined;
    discountValue?: number | undefined;
    maxDiscountMinor?: number | null | undefined;
  },
  ctx: z.RefinementCtx,
): void {
  if (value.discountType === 'PERCENTAGE') {
    if (value.discountValue !== undefined && value.discountValue > 100) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['discountValue'],
        message: 'Giảm theo phần trăm phải nằm trong khoảng 1 đến 100',
      });
    }
  }

  if (value.discountType === 'FIXED_AMOUNT' && typeof value.maxDiscountMinor === 'number') {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['maxDiscountMinor'],
      message: 'Ưu đãi giảm số tiền cố định không có mức giảm tối đa',
    });
  }
}

export const CreateVendorVoucherSchema = z
  .object(voucherFields)
  .strict()
  .superRefine((value, ctx) => {
    refineDiscountShape(value, ctx);

    if (Date.parse(value.expiresAt) <= Date.parse(value.startsAt)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['expiresAt'],
        message: 'Ngày kết thúc phải sau ngày bắt đầu',
      });
    }
  });

export class CreateVendorVoucherDto extends createZodDto(CreateVendorVoucherSchema) {}

/**
 * `code` is editable only while nobody has redeemed the voucher; the service
 * enforces that together with the other four locked fields. Changing the code
 * of a voucher already in shoppers' hands is the same broken promise as
 * changing its discount (plan/06 §4.1 constraint 2).
 */
export const UpdateVendorVoucherSchema = z
  .object({
    code: voucherFields.code.optional(),
    title: voucherFields.title.optional(),
    description: voucherFields.description,
    discountType: voucherFields.discountType.optional(),
    discountValue: voucherFields.discountValue.optional(),
    minOrderValueMinor: z.number().int().min(0).optional(),
    maxDiscountMinor: voucherFields.maxDiscountMinor,
    usageLimit: voucherFields.usageLimit,
    startsAt: voucherFields.startsAt.optional(),
    expiresAt: voucherFields.expiresAt.optional(),
    isActive: z.boolean().optional(),
  })
  .strict()
  .superRefine(refineDiscountShape);

export class UpdateVendorVoucherDto extends createZodDto(UpdateVendorVoucherSchema) {}
