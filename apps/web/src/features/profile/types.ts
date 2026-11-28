import type { ProductReviewMediaItem } from '@/features/products';

export interface UserProfileData {
  id: string;
  username: string;
  email: string;
  maskedEmail: string;
  fullName: string;
  phoneNumber: string | null;
  maskedPhoneNumber: string | null;
  gender: 'MALE' | 'FEMALE' | 'OTHER' | null;
  dateOfBirth: string | null;
  avatarUrl: string | null;
  role: string;
  vendorId?: string | null;
  hasPassword: boolean;
  linkedProviders: 'GOOGLE'[];
}

export interface UserBankAccount {
  id: string;
  bankCode: string;
  bankName: string;
  accountNumberMasked: string;
  last4: string;
  accountHolderName: string;
  branchName: string | null;
  isDefault: boolean;
  createdAt: string;
}

export interface UserPaymentCard {
  id: string;
  cardBrand: string;
  cardNumberMasked: string;
  last4: string;
  expiryDate: string;
  cardholderName: string;
  billingAddress: string | null;
  isDefault: boolean;
  createdAt: string;
}

export interface UserBanksData {
  bankAccounts: UserBankAccount[];
  cards: UserPaymentCard[];
}

export interface UserVoucherItem {
  id: string;
  code: string;
  title: string;
  description: string | null;
  voucherType: 'PLATFORM' | 'VENDOR' | 'FREESHIP';
  vendorName: string | null;
  vendorSlug: string | null;
  discountType: 'PERCENTAGE' | 'FIXED_AMOUNT';
  discountValue: number;
  minOrderValueMinor: number;
  maxDiscountMinor: number | null;
  expiresAt: string;
  isExpiringSoon: boolean;
  badgeLabel: string | null;
}

export interface UserOrderItemProduct {
  id: string;
  name: string;
  variantName: string;
  thumbnailUrl: string | null;
  quantity: number;
  priceMinor: number;
  hasReviewed?: boolean;
  userRating?: number;
  userReviewContent?: string;
  userReviewMedia?: ProductReviewMediaItem[];
}

export interface UserOrderItem {
  id: string;
  orderCode: string;
  subOrderId?: string;
  vendorId: string;
  vendorName: string;
  vendorSlug: string;
  shippingCarrier: string;
  status:
    | 'PENDING_PAYMENT'
    | 'PROCESSING'
    | 'SHIPPING'
    | 'DELIVERING'
    | 'DELIVERED'
    | 'COMPLETED'
    | 'CANCELLED'
    | 'RETURN_REFUND';
  statusLabel: string;
  items: UserOrderItemProduct[];
  totalPayableMinor: number;
  createdAt: string;
}

export interface UserNotificationItem {
  id: string;
  category: 'ORDER' | 'PROMOTION' | 'SYSTEM';
  title: string;
  content: string;
  createdAt: string;
  isRead: boolean;
  actionType: 'VIEW_ORDER' | 'USE_VOUCHER' | 'EXPLORE_VENDOR';
  actionLink: string;
}

export interface UnreadNotificationCountResponse {
  unreadCount: number;
}

export interface MarkNotificationReadResponse {
  id: string;
  isRead: boolean;
}

export interface MarkAllNotificationsReadResponse {
  updatedCount: number;
}

export interface UpdateProfilePayload {
  fullName: string;
  phoneNumber?: string | null;
  gender?: 'MALE' | 'FEMALE' | 'OTHER' | null;
  dateOfBirth?: string | null;
  avatarUrl?: string | null;
}

export interface CreateBankAccountPayload {
  bankCode: string;
  bankName: string;
  accountNumber: string;
  accountHolderName: string;
  branchName?: string | null;
}

export interface CreatePaymentCardPayload {
  cardNumber: string;
  expiryDate: string;
  cardholderName: string;
  billingAddress?: string | null;
}

export interface AvatarPresignedUploadResponse {
  uploadUrl: string;
  storageKey: string;
  publicUrl: string;
}

export interface PaginationMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export interface UserOrdersPaginatedResult {
  items: UserOrderItem[];
  meta: PaginationMeta;
}

export interface UserVouchersPaginatedResult {
  items: UserVoucherItem[];
  meta: PaginationMeta;
}
