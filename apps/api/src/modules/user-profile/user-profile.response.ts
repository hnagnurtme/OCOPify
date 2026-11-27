import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';

export const UserProfileResponseSchema = z.object({
  id: z.string().uuid(),
  username: z.string(),
  email: z.string(),
  maskedEmail: z.string(),
  fullName: z.string(),
  phoneNumber: z.string().nullable(),
  maskedPhoneNumber: z.string().nullable(),
  gender: z.enum(['MALE', 'FEMALE', 'OTHER']).nullable(),
  dateOfBirth: z.string().nullable(),
  avatarUrl: z.string().nullable(),
  role: z.string(),
  vendorId: z.string().uuid().nullable().optional(),
  hasPassword: z.boolean(),
  linkedProviders: z.array(z.enum(['GOOGLE'])),
});

export const UserBankAccountResponseSchema = z.object({
  id: z.string().uuid(),
  bankCode: z.string(),
  bankName: z.string(),
  accountNumberMasked: z.string(),
  last4: z.string(),
  accountHolderName: z.string(),
  branchName: z.string().nullable(),
  isDefault: z.boolean(),
  createdAt: z.string(),
});

export const UserPaymentCardResponseSchema = z.object({
  id: z.string().uuid(),
  cardBrand: z.string(),
  cardNumberMasked: z.string(),
  last4: z.string(),
  expiryDate: z.string(),
  cardholderName: z.string(),
  billingAddress: z.string().nullable(),
  isDefault: z.boolean(),
  createdAt: z.string(),
});

export const UserBanksResponseSchema = z.object({
  bankAccounts: z.array(UserBankAccountResponseSchema),
  cards: z.array(UserPaymentCardResponseSchema),
});

export const UserVoucherItemSchema = z.object({
  id: z.string().uuid(),
  code: z.string(),
  title: z.string(),
  description: z.string().nullable(),
  voucherType: z.enum(['PLATFORM', 'VENDOR', 'FREESHIP']),
  vendorName: z.string().nullable(),
  vendorSlug: z.string().nullable(),
  discountType: z.enum(['PERCENTAGE', 'FIXED_AMOUNT']),
  discountValue: z.number(),
  minOrderValueMinor: z.number(),
  maxDiscountMinor: z.number().nullable(),
  expiresAt: z.string(),
  isExpiringSoon: z.boolean(),
  badgeLabel: z.string().nullable(),
});

export const UserOrderItemProductSchema = z.object({
  id: z.string(),
  name: z.string(),
  variantName: z.string(),
  thumbnailUrl: z.string().nullable(),
  quantity: z.number(),
  priceMinor: z.number(),
  hasReviewed: z.boolean().optional(),
  userRating: z.number().optional(),
  userReviewContent: z.string().optional(),
  userReviewMedia: z
    .array(
      z.object({
        type: z.enum(['IMAGE', 'VIDEO']),
        url: z.string(),
        thumbnailUrl: z.string().optional(),
      }),
    )
    .optional(),
});

export const UserOrderItemSchema = z.object({
  id: z.string(),
  orderCode: z.string(),
  subOrderId: z.string().optional(),
  vendorId: z.string(),
  vendorName: z.string(),
  vendorSlug: z.string(),
  shippingCarrier: z.string(),
  status: z.enum([
    'PENDING_PAYMENT',
    'PROCESSING',
    'SHIPPING',
    'DELIVERING',
    'DELIVERED',
    'COMPLETED',
    'CANCELLED',
    'RETURN_REFUND',
  ]),
  statusLabel: z.string(),
  items: z.array(UserOrderItemProductSchema),
  totalPayableMinor: z.number(),
  createdAt: z.string(),
});

export const UserNotificationItemSchema = z.object({
  id: z.string(),
  category: z.enum(['ORDER', 'PROMOTION', 'SYSTEM']),
  title: z.string(),
  content: z.string(),
  createdAt: z.string(),
  isRead: z.boolean(),
  actionType: z.enum(['VIEW_ORDER', 'USE_VOUCHER', 'EXPLORE_VENDOR']),
  actionLink: z.string(),
});

export const UnreadNotificationCountResponseSchema = z.object({
  unreadCount: z.number().int().nonnegative(),
});

export const MarkNotificationReadResponseSchema = z.object({
  id: z.string(),
  isRead: z.boolean(),
});

export const MarkAllNotificationsReadResponseSchema = z.object({
  updatedCount: z.number().int().nonnegative(),
});

export const AvatarPresignedUploadResponseSchema = z.object({
  uploadUrl: z.string(),
  storageKey: z.string(),
  publicUrl: z.string(),
});

export const PaginationMetaSchema = z.object({
  page: z.number().int(),
  limit: z.number().int(),
  total: z.number().int(),
  totalPages: z.number().int(),
});

export const UserOrdersPageResponseSchema = z.object({
  data: z.array(UserOrderItemSchema),
  meta: PaginationMetaSchema,
});

export const UserVouchersPageResponseSchema = z.object({
  data: z.array(UserVoucherItemSchema),
  meta: PaginationMetaSchema,
});

export class UserProfileResponseDto extends createZodDto(UserProfileResponseSchema) {}
export class UserBanksResponseDto extends createZodDto(UserBanksResponseSchema) {}
export class UserBankAccountResponseDto extends createZodDto(UserBankAccountResponseSchema) {}
export class UserPaymentCardResponseDto extends createZodDto(UserPaymentCardResponseSchema) {}
export class UserVoucherItemDto extends createZodDto(UserVoucherItemSchema) {}
export class UserVouchersPageResponseDto extends createZodDto(UserVouchersPageResponseSchema) {}
export class UserOrderItemDto extends createZodDto(UserOrderItemSchema) {}
export class UserOrdersPageResponseDto extends createZodDto(UserOrdersPageResponseSchema) {}
export class UserNotificationItemDto extends createZodDto(UserNotificationItemSchema) {}
export class UnreadNotificationCountResponseDto extends createZodDto(
  UnreadNotificationCountResponseSchema,
) {}
export class MarkNotificationReadResponseDto extends createZodDto(
  MarkNotificationReadResponseSchema,
) {}
export class MarkAllNotificationsReadResponseDto extends createZodDto(
  MarkAllNotificationsReadResponseSchema,
) {}
export class AvatarPresignedUploadResponseDto extends createZodDto(
  AvatarPresignedUploadResponseSchema,
) {}
