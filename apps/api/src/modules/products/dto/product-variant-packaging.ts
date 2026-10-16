import { z } from 'zod';

/**
 * The seven packaging columns migration 0019 added to `product_variants`
 * (DR-0012 Q13). They live here rather than being spelled out twice because
 * create and update must accept exactly the same set — a column accepted on
 * create but silently dropped on update is the kind of divergence nobody
 * notices until a courier quotes the wrong freight.
 *
 * Every field is optional: all seven columns are nullable and a `DRAFT` is
 * allowed to be incomplete. Completeness is the platform's publication check,
 * not this DTO's job.
 *
 * The upper bounds mirror the `integer` column type, not a business rule: the
 * CHECK constraints in the schema only require `> 0`, and a value above
 * 2_147_483_647 would be rejected by Postgres as an out-of-range integer with
 * a message no cooperative can act on.
 */
const PG_INT_MAX = 2_147_483_647;

export const PRODUCT_VARIANT_PACKAGING_SHAPE = {
  netWeightGrams: z.number().int().positive().max(PG_INT_MAX).optional(),
  grossWeightGrams: z.number().int().positive().max(PG_INT_MAX).optional(),
  lengthCm: z.number().int().positive().max(PG_INT_MAX).optional(),
  widthCm: z.number().int().positive().max(PG_INT_MAX).optional(),
  heightCm: z.number().int().positive().max(PG_INT_MAX).optional(),
  shelfLifeDays: z.number().int().positive().max(PG_INT_MAX).optional(),
  packagingSpec: z.string().trim().min(1).max(255).optional(),
} as const;

/**
 * `ck_product_variants_weight_order` says the same thing at the table level,
 * but a CHECK violation surfaces as "a value violates a database constraint"
 * with no field name attached. Checking it here puts the message on
 * `grossWeightGrams`, where the form can show it.
 */
export function checkPackagingWeightOrder(
  value: { netWeightGrams?: number | undefined; grossWeightGrams?: number | undefined },
  ctx: z.RefinementCtx,
): void {
  const { netWeightGrams, grossWeightGrams } = value;
  if (
    netWeightGrams !== undefined &&
    grossWeightGrams !== undefined &&
    grossWeightGrams < netWeightGrams
  ) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['grossWeightGrams'],
      message: 'Khối lượng cả bao bì phải lớn hơn hoặc bằng khối lượng tịnh',
    });
  }
}
