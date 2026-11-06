import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';

export const SendAiMessageSchema = z
  .object({
    message: z.string().trim().min(1).max(2000).describe('Nội dung câu hỏi của người dùng'),
    conversationId: z.string().uuid().optional().describe('ID hội thoại để tiếp tục ngữ cảnh'),
    persona: z
      .enum(['CUSTOMER_CONCIERGE', 'VENDOR_STRATEGIST', 'ADMIN_COPILOT'])
      .optional()
      .describe('Ngữ cảnh vai trò trợ lý'),
  })
  .strict();

export class SendAiMessageDto extends createZodDto(SendAiMessageSchema) {}

export const AiAssistantCardSchema = z.object({
  type: z.enum(['PRODUCT_CARD', 'KPI_CARD', 'INSIGHT_CARD', 'APPLICATION_CARD']),
  title: z.string(),
  data: z.record(z.unknown()),
});

export const AiAssistantMessageResponseSchema = z.object({
  conversationId: z.string().uuid(),
  answerMarkdown: z.string(),
  suggestedPrompts: z.array(z.string()),
  cards: z.array(AiAssistantCardSchema),
  citations: z.array(z.string()),
  isFallback: z.boolean(),
});

export class AiAssistantMessageResponseDto extends createZodDto(AiAssistantMessageResponseSchema) {}

export const AiAssistantStatusResponseSchema = z.object({
  enabled: z.boolean(),
  roles: z.array(z.string()),
  currentPersona: z.string(),
  suggestedPrompts: z.array(z.string()),
});

export class AiAssistantStatusResponseDto extends createZodDto(AiAssistantStatusResponseSchema) {}
