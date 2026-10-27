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
  media: z.array(ReviewMediaItemSchema).optional(),
});

export class CreateProductReviewDto extends createZodDto(CreateProductReviewSchema) {}
