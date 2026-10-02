import { createZodDto } from 'nestjs-zod';
import z from 'zod';

export const baseProductDeclarationSchema = z
  .object({
    productName: z.string().trim().min(2, 'Tên sản phẩm có ít nhất 2 ký tự').max(255),
    starRating: z
      .number()
      .int()
      .min(3, 'Sản phẩm OCOP phải đạt tối thiểu 3 sao')
      .max(5, 'Hạng sao tối đa là 5 sao'),
    certificateNumber: z.string().trim().max(100).optional().default(''),
    issuingAuthority: z.string().trim().max(255).optional().default(''),
    issuedDate: z.coerce.date({ required_error: 'Ngày cấp giấy chứng nhận là bắt buộc' }),
    expiresAt: z.coerce.date({ required_error: 'Ngày hết hạn giấy chứng nhận là bắt buộc' }),
    documentFileId: z.string().uuid('ID tài liệu chứng nhận không hợp lệ').optional(),
  })
  .strict();

export const addProductDeclarationSchema = baseProductDeclarationSchema.refine(
  (data) => data.expiresAt > data.issuedDate,
  {
    message: 'Ngày hết hạn phải sau ngày cấp chứng nhận',
    path: ['expiresAt'],
  },
);

export class AddProductDeclarationDto extends createZodDto(addProductDeclarationSchema) {}

export const updateProductDeclarationSchema = baseProductDeclarationSchema.partial().refine(
  (data) => {
    if (data.issuedDate && data.expiresAt) {
      return data.expiresAt > data.issuedDate;
    }
    return true;
  },
  {
    message: 'Ngày hết hạn phải sau ngày cấp chứng nhận',
    path: ['expiresAt'],
  },
);

export class UpdateProductDeclarationDto extends createZodDto(updateProductDeclarationSchema) {}
