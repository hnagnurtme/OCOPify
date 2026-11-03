import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';

export const ChatProductPayloadSchema = z.object({
  id: z.string().uuid(),
  slug: z.string().min(1),
  name: z.string().min(1),
  thumbnailUrl: z.string().nullable().optional(),
  priceMinor: z.number().int().nonnegative(),
  ocopStarRating: z.number().int().min(1).max(5).nullable().optional(),
});

export const StartConversationSchema = z.object({
  vendorId: z.string().uuid().optional(),
  vendorSlug: z.string().optional(),
  productId: z.string().uuid().optional(),
  productPayload: ChatProductPayloadSchema.optional(),
  orderCode: z.string().optional(),
});

export const SendChatMessageSchema = z
  .object({
    messageType: z.enum(['TEXT', 'IMAGE', 'STICKER', 'PRODUCT_CARD']).default('TEXT'),
    content: z.string().max(2000).optional(),
    stickerId: z.string().max(50).optional(),
    mediaUrls: z.array(z.string().url()).max(4).optional(),
    productPayload: ChatProductPayloadSchema.optional(),
    orderCodeRef: z.string().max(50).optional(),
  })
  .refine(
    (data) => {
      if (data.messageType === 'TEXT') {
        return (
          Boolean(data.content && data.content.trim().length > 0) ||
          data.productPayload !== undefined
        );
      }
      if (data.messageType === 'STICKER') {
        return Boolean(data.stickerId);
      }
      if (data.messageType === 'IMAGE') {
        return Boolean(data.mediaUrls && data.mediaUrls.length > 0);
      }
      return Boolean(data.productPayload);
    },
    {
      message: 'Tin nhắn không hợp lệ hoặc thiếu dữ liệu đính kèm',
    },
  );

export const ListConversationsQuerySchema = z.object({
  filter: z.enum(['all', 'unread']).default('all').optional(),
  search: z.string().optional(),
});

export const PresignedChatMediaSchema = z.object({
  fileName: z.string().trim().min(1, { message: 'Tên file không được để trống' }),
  mimeType: z.enum(['image/jpeg', 'image/png', 'image/webp'], {
    message: 'Chỉ chấp nhận định dạng ảnh JPEG, PNG hoặc WebP',
  }),
  fileSizeBytes: z
    .number()
    .positive({ message: 'Dung lượng file phải lớn hơn 0' })
    .max(5 * 1024 * 1024, { message: 'Dung lượng mỗi ảnh tối đa 5MB' }),
});

export class StartConversationDto extends createZodDto(StartConversationSchema) {}
export class SendChatMessageDto extends createZodDto(SendChatMessageSchema) {}
export class ListConversationsQueryDto extends createZodDto(ListConversationsQuerySchema) {}
export class PresignedChatMediaDto extends createZodDto(PresignedChatMediaSchema) {}

export const ToggleMessageReactionSchema = z.object({
  emoji: z.string().trim().min(1).max(10, { message: 'Biểu tượng cảm xúc không hợp lệ' }),
});
export class ToggleMessageReactionDto extends createZodDto(ToggleMessageReactionSchema) {}

export class PresignedChatMediaResponseDto {
  uploadUrl!: string;
  storageKey!: string;
  publicUrl!: string;
}
