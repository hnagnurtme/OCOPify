import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';

export const SetDeliveryAddressSchema = z.object({
  addressId: z.string().uuid(),
});

export class SetDeliveryAddressDto extends createZodDto(SetDeliveryAddressSchema) {}
