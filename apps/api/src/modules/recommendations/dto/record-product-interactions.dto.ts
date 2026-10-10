import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';

import {
  INTERACTION_EVENT_TYPES,
  INTERACTION_SOURCES,
  MAX_INTERACTION_BATCH_SIZE,
} from '@/modules/recommendations/recommendation.constants.js';

export const InteractionEventItemSchema = z
  .object({
    clientEventId: z.string().uuid({ message: 'clientEventId phải là định dạng UUID hợp lệ' }),
    productId: z.string().uuid({ message: 'productId phải là định dạng UUID hợp lệ' }),
    eventType: z.enum(INTERACTION_EVENT_TYPES, {
      errorMap: () => ({ message: 'eventType chỉ nhận PRODUCT_CLICK hoặc PRODUCT_VIEW' }),
    }),
    occurredAt: z.string().datetime({ message: 'occurredAt phải là chuỗi thời gian ISO 8601' }),
    source: z.enum(INTERACTION_SOURCES, {
      errorMap: () => ({
        message:
          'source chỉ nhận HOME_RECOMMENDATIONS, HOME_FLASH_SALE, HOME_FEATURED, hoặc PRODUCT_DETAIL',
      }),
    }),
  })
  .strict()
  .refine(
    (item) => {
      const timestamp = new Date(item.occurredAt).getTime();
      const now = Date.now();
      const sevenDaysAgo = now - 7 * 24 * 60 * 60 * 1000; // 7 ngày
      const fiveMinutesFuture = now + 5 * 60 * 1000; // 5 phút
      return timestamp >= sevenDaysAgo && timestamp <= fiveMinutesFuture;
    },
    {
      message:
        'occurredAt không được cũ hơn 7 ngày và không được vượt quá 5 phút so với thời gian hiện tại',
      path: ['occurredAt'],
    },
  );

export const RecordProductInteractionsSchema = z
  .object({
    events: z
      .array(InteractionEventItemSchema)
      .min(1, { message: 'Danh sách sự kiện không được để trống' })
      .max(MAX_INTERACTION_BATCH_SIZE, {
        message: `Batch sự kiện tối đa ${String(MAX_INTERACTION_BATCH_SIZE)} phần tử`,
      }),
  })
  .strict();

export class RecordProductInteractionsDto extends createZodDto(RecordProductInteractionsSchema) {}
