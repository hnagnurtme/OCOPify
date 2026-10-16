import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';

export const UpdateProfileSchema = z.object({
  fullName: z.string().min(2, { message: 'Họ và tên tối thiểu 2 ký tự' }),
  phoneNumber: z
    .string()
    .regex(/^(0|\+84)[3|5|7|8|9][0-9]{8}$/, { message: 'Số điện thoại không hợp lệ' })
    .optional()
    .nullable(),
  gender: z.enum(['MALE', 'FEMALE', 'OTHER']).optional().nullable(),
  dateOfBirth: z.string().optional().nullable(),
  avatarUrl: z.string().optional().nullable(),
});

export const CreateBankAccountSchema = z.object({
  bankCode: z.string().min(1, { message: 'Mã ngân hàng không được để trống' }),
  bankName: z.string().min(1, { message: 'Tên ngân hàng không được để trống' }),
  accountNumber: z.string().min(6, { message: 'Số tài khoản tối thiểu 6 ký tự' }),
  accountHolderName: z.string().min(2, { message: 'Tên chủ tài khoản tối thiểu 2 ký tự' }),
  branchName: z.string().optional().nullable(),
});

export const CreatePaymentCardSchema = z.object({
  cardNumber: z.string().min(12, { message: 'Số thẻ không hợp lệ' }),
  expiryDate: z.string().min(4, { message: 'Ngày hết hạn không hợp lệ' }),
  cardholderName: z.string().min(2, { message: 'Tên chủ thẻ tối thiểu 2 ký tự' }),
  billingAddress: z.string().optional().nullable(),
});

export const GetAvatarUploadUrlSchema = z.object({
  fileName: z.string().min(1, { message: 'Tên file không được để trống' }),
  mimeType: z.enum(['image/jpeg', 'image/png', 'image/webp'], {
    message: 'Chỉ chấp nhận định dạng JPEG, PNG hoặc WebP',
  }),
  fileSizeBytes: z
    .number()
    .max(5 * 1024 * 1024, { message: 'Dung lượng ảnh tối đa 5MB' })
    .positive({ message: 'Dung lượng file phải lớn hơn 0' }),
});

export class UpdateProfileDto extends createZodDto(UpdateProfileSchema) {}
export class CreateBankAccountDto extends createZodDto(CreateBankAccountSchema) {}
export class CreatePaymentCardDto extends createZodDto(CreatePaymentCardSchema) {}
export class GetAvatarUploadUrlDto extends createZodDto(GetAvatarUploadUrlSchema) {}
