import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';

export const UpdateVendorOperationSchema = z.object({
  operationalStatus: z.enum(['ONBOARDING', 'READY_FOR_SALE', 'OFFLINE']),
  isActive: z.boolean().optional(),
});

export class UpdateVendorOperationDto extends createZodDto(UpdateVendorOperationSchema) {}
