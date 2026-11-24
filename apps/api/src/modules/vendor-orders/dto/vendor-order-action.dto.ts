import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';

/**
 * Handing the package to the courier.
 *
 * `carrierNotes` is the only thing the shop may add: the tracking code and the
 * carrier were fixed when checkout created the shipment, and letting the shop
 * rewrite either would detach the row from the courier's own record.
 */
export const HandoverSubOrderSchema = z
  .object({
    carrierNotes: z.string().trim().max(500).optional(),
  })
  .strict();

export class HandoverSubOrderDto extends createZodDto(HandoverSubOrderSchema) {}

/**
 * The shop's answer to a buyer's cancellation request, or — `approved` with
 * no request pending — the shop cancelling the order itself (`cancelReason`).
 * Same shape as
 * `ReviewCancelRequestDto` of the logistics simulator because the same service
 * executes it — this module only decides whether the caller owns the row.
 */
export const ReviewVendorCancelSchema = z
  .object({
    approved: z.boolean(),
    rejectionReason: z.string().trim().max(300).optional(),
    cancelReason: z.string().trim().max(300).optional(),
  })
  .strict();

export class ReviewVendorCancelDto extends createZodDto(ReviewVendorCancelSchema) {}

/**
 * "Đã nhận lại hàng" for a parcel that came back to the shop (DR-0057):
 * a delivery the buyer did not take (RTO), or goods the dispute desk sent a
 * courier to retrieve. `MISMATCH` — the goods are not what the buyer
 * complained about — only exists for a retrieval; it sends the case back to
 * the desk.
 */
export const ReturnReceiptSchema = z
  .object({
    condition: z.enum(['RESELLABLE', 'DISCARDED', 'MISMATCH']),
    note: z.string().trim().max(500).optional(),
  })
  .strict();

export class ReturnReceiptDto extends createZodDto(ReturnReceiptSchema) {}
