import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';

export const CreateUserAddressSchema = z.object({
  recipientName: z.string().min(2, { message: 'Họ tên người nhận tối thiểu 2 ký tự' }),
  recipientPhone: z
    .string()
    .regex(/^(0|\+84)[3|5|7|8|9][0-9]{8}$/, { message: 'Số điện thoại không hợp lệ' }),
  provinceId: z.string().uuid({ message: 'provinceId không hợp lệ' }),
  districtName: z.string().optional(),
  wardName: z.string().min(2, { message: 'Phường/Xã không được để trống' }),
  streetAddress: z.string().min(3, { message: 'Địa chỉ chi tiết không được để trống' }),
  addressType: z.enum(['HOME', 'OFFICE']).optional().default('HOME'),
  isDefault: z.boolean().optional().default(false),
});

export const UpdateUserAddressSchema = CreateUserAddressSchema.partial();

export class CreateUserAddressDto extends createZodDto(CreateUserAddressSchema) {}
export class UpdateUserAddressDto extends createZodDto(UpdateUserAddressSchema) {}
