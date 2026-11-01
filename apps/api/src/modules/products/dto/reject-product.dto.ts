import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';

import { PRODUCT_REJECTION_REASON_CODES } from '@/core/database/schema/products.js';

/**
 * Same ceiling as the refusal note of the onboarding review, and the
 * `maxLength` the "Từ chối sản phẩm" textarea already enforces.
 */
export const PRODUCT_REJECTION_NOTE_MAX_LENGTH = 1000;

/**
 * Body of `POST admin/products/:id/rejection` (Q37, plan/09 §7.1).
 *
 * The Figma modal (`419:20796`, DR-0042 §2) ticks one or more of six reasons
 * and adds an optional note, so the contract is codes plus note rather than
 * the single `reason` string plan/09 §3.2 first sketched. At least one code is
 * required — the same rule `ck_products_rejection_codes` enforces — and a
 * repeated code is folded away by the service rather than refused, because the
 * checkbox group can never produce one and a 422 for it would help nobody.
 *
 * A note that is only whitespace is no note: the service stores `NULL`.
 */
export const RejectProductSchema = z
  .object({
    reasonCodes: z
      .array(z.enum(PRODUCT_REJECTION_REASON_CODES))
      .min(1)
      .max(PRODUCT_REJECTION_REASON_CODES.length),
    note: z.string().trim().max(PRODUCT_REJECTION_NOTE_MAX_LENGTH).optional(),
  })
  .strict();

export class RejectProductDto extends createZodDto(RejectProductSchema) {}
