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
