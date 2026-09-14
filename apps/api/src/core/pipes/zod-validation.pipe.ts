import { Injectable, type PipeTransform } from '@nestjs/common';
import type { ZodError, ZodSchema } from 'zod';

import type { InvalidParam } from '@repo/shared-types';

/**
 * A validation failure carrying RFC 9457 `invalidParams`.
 *
 * Deliberately a plain class rather than an `HttpException`: the global filter
 * owns the entire response shape, and an exception that can serialise itself
 * is an exception that will eventually disagree with the filter.
 */
export class ZodValidationError extends Error {
  constructor(readonly invalidParams: InvalidParam[]) {
    super('Request validation failed');
    this.name = 'ZodValidationError';
  }
}

export function toInvalidParams(error: ZodError): InvalidParam[] {
  return error.issues.map((issue) => ({
    name: issue.path.length > 0 ? issue.path.join('.') : '(body)',
    reason: issue.message,
  }));
}

/**
 * Validates a payload against a Zod schema and returns the **parsed** value, so
 * defaults and coercions reach the handler instead of the raw strings Express
 * produces for query parameters.
 *
 * Schemas are declared `.strict()`, which is what replaces `ValidationPipe`'s
 * `forbidNonWhitelisted`: an unexpected field is rejected rather than silently
 * dropped (docs/rules/02-backend-nestjs.md E1).
 */
@Injectable()
export class ZodValidationPipe implements PipeTransform {
  constructor(private readonly schema?: ZodSchema) {}

  transform(value: unknown): unknown {
    if (this.schema === undefined) return value;

    const result = this.schema.safeParse(value);
    if (!result.success) throw new ZodValidationError(toInvalidParams(result.error));

    return result.data;
  }
}
