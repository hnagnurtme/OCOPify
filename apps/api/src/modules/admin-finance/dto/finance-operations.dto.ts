import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';

import {
  REFUND_SCOPES,
  SHIPPING_ADJUSTMENT_STATUSES,
} from '@/modules/admin-finance/admin-finance.constants.js';

/*
 * Write and list DTOs of the finance desk's escrow freeze (Q50) and step 4d
 * (partial refund allocation, RTO debt, shipping fee differences). Money is
 * integer đồng.
 */

const reasonField = z.string().trim().min(5).max(500);

const pageFields = {
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
};

const searchField = z.string().trim().min(1).max(100).optional();

/** "Phong tỏa" and "Mở phong tỏa" both need a reason (Q50). */
export const EscrowHoldSchema = z.object({ reason: reasonField }).strict();
export class EscrowHoldDto extends createZodDto(EscrowHoldSchema) {}

/**
 * `PARTIAL` splits the refund pro-rata on the sub-order's commission rate;
 * `FULL` records the same split for the whole sub-order. The server computes
 * the split (DR-0045 §5): the client only names the scope.
 */
export const RefundAllocationSchema = z
  .object({
    refundScope: z.enum(REFUND_SCOPES),
  })
  .strict();
export class RefundAllocationDto extends createZodDto(RefundAllocationSchema) {}

export const QueryRtoChargesSchema = z
  .object({
    q: searchField,
    recorded: z.enum(['true', 'false']).optional(),
    ...pageFields,
  })
  .strict();
export class QueryRtoChargesDto extends createZodDto(QueryRtoChargesSchema) {}

export const QueryShippingAdjustmentsSchema = z
  .object({
    q: searchField,
    status: z.enum(SHIPPING_ADJUSTMENT_STATUSES).optional(),
    ...pageFields,
  })
  .strict();
export class QueryShippingAdjustmentsDto extends createZodDto(QueryShippingAdjustmentsSchema) {}

const millimetres = z.number().int().min(0).max(10_000).optional();

/**
 * The carrier's measured parcel. Declared weight and fee are read from the
 * shipment, never sent by the client.
 */
export const CreateShippingAdjustmentSchema = z
  .object({
    shipmentId: z.string().uuid(),
    actualWeightGrams: z.number().int().min(0).max(1_000_000),
    actualFeeMinor: z.number().int().min(0).max(100_000_000),
    actualLengthMm: millimetres,
    actualWidthMm: millimetres,
    actualHeightMm: millimetres,
  })
  .strict();
export class CreateShippingAdjustmentDto extends createZodDto(CreateShippingAdjustmentSchema) {}

export const ShippingAdjustmentNoteSchema = z.object({ note: reasonField }).strict();
export class ShippingAdjustmentNoteDto extends createZodDto(ShippingAdjustmentNoteSchema) {}
