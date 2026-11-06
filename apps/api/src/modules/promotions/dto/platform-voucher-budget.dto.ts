import { Injectable, type PipeTransform } from '@nestjs/common';
import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';

/** `YYYY-MM`, a Vietnamese calendar month — the same shape `stats?month=` takes. */
export const MONTH_PATTERN = /^\d{4}-(0[1-9]|1[0-2])$/;

export const MONTH_PATTERN_MESSAGE = 'Tháng phải có dạng YYYY-MM';

/**
 * The platform-wide promotion budget of one month (plan/09 Q35). `0` is a
 * valid ceiling ("no subsidy this month"); a negative one is not, and the
 * column CHECK `ck_platform_promotion_budgets_amount_non_negative` is only the
 * last line behind this schema. The upper bound keeps the integer exact in
 * JavaScript, which is how `bigint` columns are read here (`mode: 'number'`).
 */
export const UpsertPlatformVoucherBudgetSchema = z
  .object({
    amountMinor: z.number().int().min(0).max(Number.MAX_SAFE_INTEGER),
  })
  .strict();

export class UpsertPlatformVoucherBudgetDto extends createZodDto(
  UpsertPlatformVoucherBudgetSchema,
) {}

const MonthParamSchema = z.object({
  month: z.string().regex(MONTH_PATTERN, MONTH_PATTERN_MESSAGE),
});

/**
 * Validates the `:month` path segment. A `ZodError` reaches the client as the
 * same 422 `VALIDATION_FAILED` with `invalidParams[0].name = 'month'` that a
 * bad body field produces, rather than a bare 400.
 */
@Injectable()
export class ParseMonthPipe implements PipeTransform<string, string> {
  transform(value: string): string {
    return MonthParamSchema.parse({ month: value }).month;
  }
}
