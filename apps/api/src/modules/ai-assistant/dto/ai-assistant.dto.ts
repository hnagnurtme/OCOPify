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

export const VendorAiQuotaSummarySchema = z.object({
  currentPlanCode: z.enum(['FREE_STARTER', 'AI_PACK_30', 'AI_PACK_100', 'AI_PACK_300']),
  totalGrantedCredits: z.number().int().nonnegative(),
  usedCredits: z.number().int().nonnegative(),
  remainingCredits: z.number().int().nonnegative(),
});

export class VendorAiQuotaSummaryDto extends createZodDto(VendorAiQuotaSummarySchema) {}

export const AiAssistantMessageResponseSchema = z.object({
  conversationId: z.string().uuid(),
  answerMarkdown: z.string(),
  suggestedPrompts: z.array(z.string()),
  cards: z.array(AiAssistantCardSchema),
  citations: z.array(z.string()),
  isFallback: z.boolean(),
  vendorQuota: VendorAiQuotaSummarySchema.optional(),
});

export class AiAssistantMessageResponseDto extends createZodDto(AiAssistantMessageResponseSchema) {}

export const AiAssistantStatusResponseSchema = z.object({
  enabled: z.boolean(),
  roles: z.array(z.string()),
  currentPersona: z.string(),
  suggestedPrompts: z.array(z.string()),
  vendorQuota: VendorAiQuotaSummarySchema.optional(),
});

export class AiAssistantStatusResponseDto extends createZodDto(AiAssistantStatusResponseSchema) {}

export const VendorAiPackageItemSchema = z.object({
  planCode: z.enum(['AI_PACK_30', 'AI_PACK_100', 'AI_PACK_300']),
  name: z.string(),
  description: z.string(),
  creditsAdded: z.number().int().positive(),
  priceMinor: z.number().int().positive(),
  currencyCode: z.literal('VND'),
  highlight: z.string().optional(),
});

export class VendorAiPackageItemDto extends createZodDto(VendorAiPackageItemSchema) {}

export const VendorAiPurchaseItemSchema = z.object({
  id: z.string().uuid(),
  planCode: z.enum(['AI_PACK_30', 'AI_PACK_100', 'AI_PACK_300']),
  planName: z.string(),
  creditsAdded: z.number().int().positive(),
  priceMinor: z.number().int().positive(),
  currencyCode: z.string(),
  paymentMethod: z.literal('VIETQR'),
  transferReference: z.string(),
  status: z.enum(['COMPLETED', 'PENDING', 'CANCELLED']),
  createdAt: z.string(),
});

export class VendorAiPurchaseItemDto extends createZodDto(VendorAiPurchaseItemSchema) {}

export const VendorAiQuotaDetailsResponseSchema = z.object({
  quota: VendorAiQuotaSummarySchema,
  packages: z.array(VendorAiPackageItemSchema),
  bankAccount: z.object({
    bankName: z.string(),
    bankCode: z.string(),
    accountNumber: z.string(),
    accountHolder: z.string(),
  }),
  recentPurchases: z.array(VendorAiPurchaseItemSchema),
});

export class VendorAiQuotaDetailsResponseDto extends createZodDto(
  VendorAiQuotaDetailsResponseSchema,
) {}

export const PurchaseVendorAiPackSchema = z
  .object({
    planCode: z
      .enum(['AI_PACK_30', 'AI_PACK_100', 'AI_PACK_300'])
      .describe('Mã gói lượt AI cần mua'),
    returnUrl: z.string().url().optional().describe('URL quay về sau khi thanh toán thành công'),
    cancelUrl: z.string().url().optional().describe('URL quay về khi hủy thanh toán'),
  })
  .strict();

export class PurchaseVendorAiPackDto extends createZodDto(PurchaseVendorAiPackSchema) {}

export const PurchaseVendorAiPackResponseSchema = z.object({
  quota: VendorAiQuotaSummarySchema,
  purchase: VendorAiPurchaseItemSchema,
  checkoutUrl: z.string().optional().describe('Đường link thanh toán PayOS VietQR'),
  qrCode: z.string().optional().describe('Chuỗi mã QR VietQR PayOS'),
});

export class PurchaseVendorAiPackResponseDto extends createZodDto(
  PurchaseVendorAiPackResponseSchema,
) {}

export const VerifyVendorAiPurchaseResponseSchema = z.object({
  success: z.boolean(),
  status: z.enum(['COMPLETED', 'PENDING', 'CANCELLED']),
  message: z.string(),
  quota: VendorAiQuotaSummarySchema.optional(),
  purchase: VendorAiPurchaseItemSchema.optional(),
});

export class VerifyVendorAiPurchaseResponseDto extends createZodDto(
  VerifyVendorAiPurchaseResponseSchema,
) {}
