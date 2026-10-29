import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';

export const ReviewMediaItemSchema = z.object({
  type: z.enum(['IMAGE', 'VIDEO']),
  url: z.string().trim().url(),
  thumbnailUrl: z.string().trim().url().optional(),
});

export const CreateProductReviewSchema = z.object({
  orderCode: z.string().trim().min(3, { message: 'Mã đơn hàng không hợp lệ' }),
  variantId: z.string().uuid().optional(),
  rating: z.coerce
    .number()
    .int()
    .min(1, 'Đánh giá tối thiểu 1 sao')
    .max(5, 'Đánh giá tối đa 5 sao'),
  content: z
    .string()
    .trim()
    .min(5, { message: 'Nội dung đánh giá phải có ít nhất 5 ký tự' })
    .max(1000, { message: 'Nội dung đánh giá không vượt quá 1000 ký tự' }),
  media: z
    .array(ReviewMediaItemSchema)
    .max(3, { message: 'Chỉ được đính kèm tối đa 3 hình ảnh thực tế' })
    .optional(),
});

export const GetReviewMediaUploadUrlSchema = z.object({
  fileName: z.string().trim().min(1, { message: 'Tên file không được để trống' }),
  mimeType: z.enum(['image/jpeg', 'image/png', 'image/webp'], {
    message: 'Chỉ chấp nhận định dạng ảnh JPEG, PNG hoặc WebP',
  }),
  fileSizeBytes: z
    .number()
    .positive({ message: 'Dung lượng file phải lớn hơn 0' })
    .max(5 * 1024 * 1024, { message: 'Dung lượng mỗi ảnh tối đa 5MB' }),
});

export class CreateProductReviewDto extends createZodDto(CreateProductReviewSchema) {}
export class GetReviewMediaUploadUrlDto extends createZodDto(GetReviewMediaUploadUrlSchema) {}

export class ReviewMediaPresignedUploadResponseDto {
  uploadUrl!: string;
  storageKey!: string;
  publicUrl!: string;
}
