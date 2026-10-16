import { createZodDto } from 'nestjs-zod';

import { createVendorApplicationSchema } from '@repo/shared-types';

/**
 * The rules live in `@repo/shared-types` so the SPA's form is generated from
 * the same schema this validates against (plan/01-plan.md §6). Nothing but the
 * Nest wrapper belongs here.
 */
export class CreateVendorApplicationDto extends createZodDto(createVendorApplicationSchema) {}

export { createVendorApplicationSchema };
