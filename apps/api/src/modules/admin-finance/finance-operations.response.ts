import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';

import {
  RTO_ASSESSMENT_STATUSES,
  SHIPPING_ADJUSTMENT_STATUSES,
} from './admin-finance.constants.js';

/* Step 4d responses: RTO charges and shipping fee differences (DR-0045 §6). */

const PageMetaSchema = z.object({
  page: z.number().int(),
  limit: z.number().int(),
  total: z.number().int(),
  totalPages: z.number().int(),
});

const VendorRefSchema = z.object({ id: z.string(), name: z.string() });

/**
 * One returned parcel ("Hạch toán Đơn Chuyển Hoàn", Figma 287:11328). The
 * charge is the return leg's fee; the shop owes it unless the dispute desk
 * assessed the carrier at fault or charged the customer.
 */
export const RtoChargeRowSchema = z.object({
  shipmentId: z.string(),
  trackingCode: z.string(),
  carrierCode: z.string(),
  subOrderCode: z.string(),
  orderCode: z.string(),
  vendor: VendorRefSchema,
  outboundFeeMinor: z.number().int(),
  returnFeeMinor: z.number().int(),
  /** What a debt entry would record: the return fee, or the outbound fee when unassessed. */
  chargeMinor: z.number().int(),
  assessmentStatus: z.union([z.enum(RTO_ASSESSMENT_STATUSES), z.null()]),
  /** `false` when the carrier or the customer bears the return leg. */
  isVendorLiable: z.boolean(),
  /** When `SHIPPING_DEBT_RETURN` was written to the shop's ledger. */
  debtRecordedAt: z.union([z.string(), z.null()]),
  debtAmountMinor: z.union([z.number().int(), z.null()]),
  returnedAt: z.string(),
});

const MeasureSchema = z.object({
  weightGrams: z.number().int(),
  lengthMm: z.union([z.number().int(), z.null()]),
  widthMm: z.union([z.number().int(), z.null()]),
  heightMm: z.union([z.number().int(), z.null()]),
  feeMinor: z.number().int(),
});

/** "Đối soát chênh lệch vận chuyển" (Figma 504:51006). */
export const ShippingAdjustmentRowSchema = z.object({
  id: z.string(),
  shipmentId: z.string(),
  trackingCode: z.string(),
  carrierCode: z.string(),
  subOrderCode: z.string(),
  vendor: VendorRefSchema,
  declared: MeasureSchema,
  actual: MeasureSchema,
  /** `actual − declared`; negative means the carrier billed less. */
  adjustmentMinor: z.number().int(),
  status: z.enum(SHIPPING_ADJUSTMENT_STATUSES),
  disputeNote: z.union([z.string(), z.null()]),
  resolvedAt: z.union([z.string(), z.null()]),
  createdAt: z.string(),
});

export class RtoChargePageResponseDto extends createZodDto(
  z.object({ data: z.array(RtoChargeRowSchema), meta: PageMetaSchema }),
) {}

export class RtoChargeResponseDto extends createZodDto(z.object({ data: RtoChargeRowSchema })) {}

export class ShippingAdjustmentPageResponseDto extends createZodDto(
  z.object({ data: z.array(ShippingAdjustmentRowSchema), meta: PageMetaSchema }),
) {}

export class ShippingAdjustmentResponseDto extends createZodDto(
  z.object({ data: ShippingAdjustmentRowSchema }),
) {}

export type RtoChargeRow = z.infer<typeof RtoChargeRowSchema>;
export type ShippingAdjustmentRow = z.infer<typeof ShippingAdjustmentRowSchema>;
