import { z } from 'zod';

import { ENTITY_TYPES } from './enums.js';

/**
 * The validation rules for a vendor application, in the one place both sides
 * import them.
 *
 * Four things validate this data: the API when it writes a draft, the SPA when
 * it builds the form, the SPA again before it posts, and the API again on
 * submit. Four places, one rule — restate it in the browser and the two drift,
 * and the way that surfaces is a cooperative being told its tax id is invalid
 * after the form said it was fine.
 *
 * Messages are Vietnamese because they are shown to the applicant, not to a
 * developer.
 */

const PHONE_REGEX = /^(0|\+84)[3|5|7|8|9][0-9]{8}$/;
const CCCD_REGEX = /^[0-9]{9,12}$/;

/**
 * A Vietnamese tax id is 10 digits, or 13 for a dependent unit: the 10-digit
 * parent, a hyphen, then a 3-digit branch number.
 *
 * People type the 13-digit form both ways, and the Figma placeholder says "10
 * hoặc 13 số" without mentioning a hyphen, so both are accepted and normalised
 * to the hyphenated form on the way in. Rejecting `0101234567001` would be
 * technically defensible and practically a support ticket per applicant.
 */
const TAX_ID_PATTERN = /^[0-9]{10}(?:-?[0-9]{3})?$/;

export function normalizeTaxId(raw: string): string {
  const digits = raw.replace(/[^0-9]/gu, '');
  if (digits.length === 13) return `${digits.slice(0, 10)}-${digits.slice(10)}`;
  return digits;
}

export const taxIdSchema = z
  .string()
  .trim()
  .refine((value) => TAX_ID_PATTERN.test(value.replace(/\s/gu, '')), {
    message: 'Mã số thuế phải gồm 10 số, hoặc 13 số cho đơn vị trực thuộc',
  })
  .transform(normalizeTaxId);

/** Hàng hoá OCOP phải đạt tối thiểu 3 sao mới được bán trên sàn. */
export const OCOP_MIN_STARS = 3;
export const OCOP_MAX_STARS = 5;

/**
 * The legal seat, in two levels.
 *
 * Province then ward, with nothing between them: the district tier is gone from
 * the administrative map, so there is no source to fill it from — the same
 * reasoning the pickup address follows
 * (docs/ai/decisions/0002-dia-chi-lay-hang-hai-cap.md, extended to this address
 * by docs/ai/decisions/0010-buoc-2-thu-du-truong-cua-schema.md).
 */
const addressFields = {
  addressProvince: z.string().trim().min(1, 'Tỉnh/Thành phố là bắt buộc'),
  addressWard: z.string().trim().min(1, 'Phường/Xã là bắt buộc'),
  addressDetail: z.string().trim().min(3, 'Địa chỉ chi tiết là bắt buộc').max(255),
};

export const createVendorApplicationSchema = z
  .object({
    entityType: z.enum(ENTITY_TYPES, {
      required_error: 'Loại hình chủ thể là bắt buộc',
    }),
    legalName: z
      .string()
      .trim()
      .min(3, 'Tên pháp lý phải có ít nhất 3 ký tự')
      .max(255, 'Tên pháp lý không được vượt quá 255 ký tự'),
    brandName: z
      .string()
      .trim()
      .min(2, 'Tên thương hiệu/gian hàng phải có ít nhất 2 ký tự')
      .max(100, 'Tên thương hiệu không được vượt quá 100 ký tự')
      .optional(),
    taxId: taxIdSchema,
    hotline: z.string().trim().regex(PHONE_REGEX, 'Số điện thoại hotline không hợp lệ'),
    /*
     * Order notifications go out over Zalo, which only works if the hotline is
     * registered there. It is a claim by the applicant, not something the
     * platform can verify, so it is stored rather than trusted.
     */
    /*
     * `.optional()` without `.default()`, for the same reason as
     * `certificateNumber` below: a default makes the output type required, the
     * contract generator reads that as a required request field, and the
     * browser would have to send `false` explicitly for a box nobody ticked.
     * The column is `notNull().default(false)`, so an omitted value is false.
     */
    hotlineZaloEnabled: z.boolean().optional(),
    legalRepName: z
      .string()
      .trim()
      .min(2, 'Tên người đại diện pháp luật phải có ít nhất 2 ký tự')
      .max(100),
    legalRepCccd: z.string().trim().regex(CCCD_REGEX, 'Số CCCD/CMND phải gồm 9 đến 12 chữ số'),
    ...addressFields,
    /*
     * The pickup point is a full address, not a free-text line: a courier
     * integration cannot work with `pickupAddressDetail` alone. Two levels,
     * province then ward, because the district tier is gone from the
     * administrative map (docs/ai/decisions/0002-dia-chi-lay-hang-hai-cap.md).
     * All three are optional together — left empty, the legal seat is the
     * pickup point.
     */
    pickupAddressProvince: z.string().trim().max(100).optional(),
    pickupAddressWard: z.string().trim().max(100).optional(),
    pickupAddressDetail: z.string().trim().max(255).optional(),
    /*
     * The payout bank by code, from `GET /api/v1/banks`. `bankName` travels
     * with it as the name at submission time, so a rename in the catalogue
     * cannot rewrite what an applicant signed off on.
     */
    bankCode: z.string().trim().max(20).optional(),
    bankName: z.string().trim().max(100).optional(),
    bankAccountNumber: z.string().trim().max(50).optional(),
    bankAccountHolder: z.string().trim().max(100).optional(),
  })
  .strict();

export const updateVendorApplicationSchema = createVendorApplicationSchema.partial().strict();

/**
 * A calendar date on the wire, `YYYY-MM-DD`.
 *
 * Not `z.coerce.date()`: that accepts anything `new Date()` swallows — including
 * `"banana"` becoming `Invalid Date` — and it has no OpenAPI representation, so
 * the generated contract types it as `unknown` and the SPA loses the field. A
 * string with a shape is checkable on both sides and readable in a payload.
 */
const isoDateSchema = z
  .string()
  .trim()
  .regex(/^\d{4}-\d{2}-\d{2}$/u, 'Ngày phải theo định dạng YYYY-MM-DD')
  .refine((value) => !Number.isNaN(Date.parse(value)), { message: 'Ngày không hợp lệ' });

export const baseProductDeclarationSchema = z
  .object({
    productName: z.string().trim().min(2, 'Tên sản phẩm có ít nhất 2 ký tự').max(255),
    starRating: z
      .number()
      .int()
      .min(OCOP_MIN_STARS, `Sản phẩm OCOP phải đạt tối thiểu ${String(OCOP_MIN_STARS)} sao`)
      .max(OCOP_MAX_STARS, `Hạng sao tối đa là ${String(OCOP_MAX_STARS)} sao`),
    /*
     * `.optional()` without `.default()`. A default makes the *output* type
     * required, which the contract generator reads as a required request field
     * — so the browser would have to send an empty string for something the
     * applicant may genuinely not have to hand.
     */
    certificateNumber: z.string().trim().max(100).optional(),
    issuingAuthority: z.string().trim().max(255).optional(),
    issuedDate: isoDateSchema,
    expiresAt: isoDateSchema,
    documentFileId: z.string().uuid('ID tài liệu chứng nhận không hợp lệ').optional(),
  })
  .strict();

export const addProductDeclarationSchema = baseProductDeclarationSchema.refine(
  // `YYYY-MM-DD` sorts lexicographically, so this needs no Date round-trip.
  (data) => data.expiresAt > data.issuedDate,
  { message: 'Ngày hết hạn phải sau ngày cấp chứng nhận', path: ['expiresAt'] },
);

export const updateProductDeclarationSchema = baseProductDeclarationSchema.partial().refine(
  (data) => {
    if (data.issuedDate && data.expiresAt) return data.expiresAt > data.issuedDate;
    return true;
  },
  { message: 'Ngày hết hạn phải sau ngày cấp chứng nhận', path: ['expiresAt'] },
);

export type CreateVendorApplicationInput = z.infer<typeof createVendorApplicationSchema>;
export type UpdateVendorApplicationInput = z.infer<typeof updateVendorApplicationSchema>;
export type AddProductDeclarationInput = z.infer<typeof addProductDeclarationSchema>;

/**
 * The four wizard steps, and which fields each one owns.
 *
 * It is here rather than in the web app because two things need it: the form
 * picks a step's schema with `.pick()`, and the admin's "yêu cầu bổ sung" modal
 * turns a chosen field into the step the applicant has to return to. Keep them
 * apart and an officer can flag a field the wizard never highlights.
 */
export const VENDOR_APPLICATION_STEPS = [
  { step: 1, key: 'account', fields: [] },
  /*
   * Step 2 carries everything `getOrCreateDraft` needs, because the draft row
   * is created when this step is completed and the table's NOT NULL columns
   * decide what that takes.
   *
   * This is wider than the Figma frame, which puts the hotline and the address
   * on step 4. The paperwork is the tie-breaker: the business licence carries
   * the registered name, the tax id, the seat address and a contact number, so
   * they are read off one document in one sitting. Step 4's address is a
   * different fact — where a courier collects goods — and stays there.
   */
  {
    step: 2,
    key: 'legal',
    fields: [
      'entityType',
      'legalName',
      'taxId',
      'hotline',
      'legalRepName',
      'legalRepCccd',
      'addressProvince',
      'addressWard',
      'addressDetail',
    ],
  },
  { step: 3, key: 'certification', fields: [] },
  {
    step: 4,
    key: 'storefront',
    fields: [
      'brandName',
      'hotlineZaloEnabled',
      'pickupAddressProvince',
      'pickupAddressWard',
      'pickupAddressDetail',
      'bankCode',
      'bankName',
      'bankAccountNumber',
      'bankAccountHolder',
    ],
  },
] as const;

export type VendorApplicationStep = (typeof VENDOR_APPLICATION_STEPS)[number]['step'];

/**
 * Which step a field belongs to, so `?step=` can point at the field an admin
 * sent back. Step 4 is the fallback: it owns the longest list, and sending
 * somebody to a step with nothing to fix is less harmful than sending them to
 * step 1.
 */
export function stepForField(field: string): VendorApplicationStep {
  const found = VENDOR_APPLICATION_STEPS.find((entry) =>
    (entry.fields as readonly string[]).includes(field),
  );
  return found?.step ?? 4;
}
