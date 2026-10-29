import { randomUUID } from 'node:crypto';

import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import { and, asc, desc, eq, inArray, isNull } from 'drizzle-orm';

import * as schema from '@/core/database/schema/index.js';
import { TransactionManager } from '@/core/database/transaction.manager.js';
import {
  STORAGE_PROVIDER,
  type StorageProvider,
} from '@/integrations/storage/storage.interface.js';

import type {
  CreateBankAccountDto,
  CreatePaymentCardDto,
  GetAvatarUploadUrlDto,
  UpdateProfileDto,
} from './dto/index.js';
import type {
  AvatarPresignedUploadResponseDto,
  UserBankAccountResponseDto,
  UserBanksResponseDto,
  UserNotificationItemDto,
  UserOrderItemDto,
  UserPaymentCardResponseDto,
  UserProfileResponseDto,
  UserVoucherItemDto,
} from './user-profile.response.js';

@Injectable()
export class UserProfileService {
  constructor(
    @Inject(TransactionManager) private readonly txManager: TransactionManager,
    @Inject(STORAGE_PROVIDER) private readonly storage: StorageProvider,
  ) {}

  /** Mask email: tr*******@gmail.com */
  private maskEmail(email: string): string {
    const parts = email.split('@');
    const name = parts[0];
    const domain = parts[1];
    if (!name || !domain) return email;
    if (name.length <= 2) return `${name}***@${domain}`;
    return `${name.slice(0, 2)}${'*'.repeat(Math.max(3, name.length - 2))}@${domain}`;
  }

  /** Mask phone: ********89 */
  private maskPhone(phone: string | null | undefined): string | null {
    if (!phone) return null;
    const clean = phone.trim();
    if (clean.length <= 3) return '***';
    return `${'*'.repeat(clean.length - 2)}${clean.slice(-2)}`;
  }

  /** Lấy thông tin hồ sơ chi tiết */
  async getProfile(userId: string): Promise<UserProfileResponseDto> {
    return this.txManager.run({ accessMode: 'admin', reason: 'get-user-profile' }, async (tx) => {
      const [u] = await tx
        .select()
        .from(schema.users)
        .where(and(eq(schema.users.id, userId), isNull(schema.users.deletedAt)))
        .limit(1);

      if (!u) throw new NotFoundException('Không tìm thấy tài khoản');

      const username = u.email.split('@')[0] ?? 'user';

      return {
        id: u.id,
        username,
        email: u.email,
        maskedEmail: this.maskEmail(u.email),
        fullName: u.fullName,
        phoneNumber: u.phoneNumber,
        maskedPhoneNumber: this.maskPhone(u.phoneNumber),
        gender: u.gender as 'MALE' | 'FEMALE' | 'OTHER' | null,
        dateOfBirth: u.dateOfBirth,
        avatarUrl: u.avatarUrl,
        role: u.role,
        vendorId: u.vendorId,
      };
    });
  }

  /** Cập nhật thông tin hồ sơ */
  async updateProfile(userId: string, dto: UpdateProfileDto): Promise<UserProfileResponseDto> {
    return this.txManager.run(
      { accessMode: 'admin', reason: 'update-user-profile' },
      async (tx) => {
        const [updated] = await tx
          .update(schema.users)
          .set({
            fullName: dto.fullName,
            phoneNumber: dto.phoneNumber !== undefined ? dto.phoneNumber : undefined,
            gender: dto.gender !== undefined ? dto.gender : undefined,
            dateOfBirth: dto.dateOfBirth !== undefined ? dto.dateOfBirth : undefined,
            avatarUrl: dto.avatarUrl !== undefined ? dto.avatarUrl : undefined,
            updatedAt: new Date(),
          })
          .where(eq(schema.users.id, userId))
          .returning();

        if (!updated) throw new NotFoundException('Không tìm thấy tài khoản để cập nhật');

        const username = updated.email.split('@')[0] ?? 'user';

        return {
          id: updated.id,
          username,
          email: updated.email,
          maskedEmail: this.maskEmail(updated.email),
          fullName: updated.fullName,
          phoneNumber: updated.phoneNumber,
          maskedPhoneNumber: this.maskPhone(updated.phoneNumber),
          gender: updated.gender as 'MALE' | 'FEMALE' | 'OTHER' | null,
          dateOfBirth: updated.dateOfBirth,
          avatarUrl: updated.avatarUrl,
          role: updated.role,
          vendorId: updated.vendorId,
        };
      },
    );
  }

  /** Lấy Cloudflare R2 Presigned URL để upload ảnh avatar */
  async getAvatarPresignedUrl(
    userId: string,
    dto: GetAvatarUploadUrlDto,
  ): Promise<AvatarPresignedUploadResponseDto> {
    const extensionByMimeType: Record<string, string> = {
      'image/jpeg': 'jpg',
      'image/png': 'png',
      'image/webp': 'webp',
    };
    const ext = extensionByMimeType[dto.mimeType] ?? 'jpg';
    const storageKey = `avatars/${userId}/${randomUUID()}.${ext}`;

    const presigned = await this.storage.generatePresignedUploadUrl({
      path: storageKey,
      mimeType: dto.mimeType,
      maxSizeBytes: dto.fileSizeBytes,
      originalFileName: dto.fileName,
      isPublic: true,
      expiresInSeconds: 900,
    });

    let publicUrl = presigned.publicUrl;
    if (!publicUrl) {
      try {
        publicUrl = this.storage.getPublicUrl(presigned.storageKey);
      } catch {
        publicUrl = `/${presigned.storageKey}`;
      }
    }

    return {
      uploadUrl: presigned.uploadUrl,
      storageKey: presigned.storageKey,
      publicUrl,
    };
  }

  /** Lấy danh sách tài khoản ngân hàng & thẻ liên kết */
  async getBanks(userId: string): Promise<UserBanksResponseDto> {
    return this.txManager.run({ accessMode: 'admin', reason: 'get-user-banks' }, async (tx) => {
      const bankRows = await tx
        .select()
        .from(schema.userBankAccounts)
        .where(
          and(
            eq(schema.userBankAccounts.userId, userId),
            isNull(schema.userBankAccounts.deletedAt),
          ),
        )
        .orderBy(desc(schema.userBankAccounts.isDefault), desc(schema.userBankAccounts.createdAt));

      const cardRows = await tx
        .select()
        .from(schema.userPaymentCards)
        .where(
          and(
            eq(schema.userPaymentCards.userId, userId),
            isNull(schema.userPaymentCards.deletedAt),
          ),
        )
        .orderBy(desc(schema.userPaymentCards.isDefault), desc(schema.userPaymentCards.createdAt));

      return {
        bankAccounts: bankRows.map((b) => ({
          id: b.id,
          bankCode: b.bankCode,
          bankName: b.bankName,
          accountNumberMasked: b.accountNumberMasked,
          last4: b.last4,
          accountHolderName: b.accountHolderName,
          branchName: b.branchName,
          isDefault: b.isDefault,
          createdAt: b.createdAt.toISOString(),
        })),
        cards: cardRows.map((c) => ({
          id: c.id,
          cardBrand: c.cardBrand,
          cardNumberMasked: c.cardNumberMasked,
          last4: c.last4,
          expiryDate: c.expiryDate,
          cardholderName: c.cardholderName,
          billingAddress: c.billingAddress,
          isDefault: c.isDefault,
          createdAt: c.createdAt.toISOString(),
        })),
      };
    });
  }

  /** Thêm tài khoản ngân hàng */
  async addBankAccount(
    userId: string,
    dto: CreateBankAccountDto,
  ): Promise<UserBankAccountResponseDto> {
    return this.txManager.run({ accessMode: 'admin', reason: 'add-bank-account' }, async (tx) => {
      const cleanAcc = dto.accountNumber.trim();
      const last4 = cleanAcc.slice(-4);
      const accountNumberMasked = `**** **** **** ${last4}`;

      const existing = await tx
        .select({ id: schema.userBankAccounts.id })
        .from(schema.userBankAccounts)
        .where(
          and(
            eq(schema.userBankAccounts.userId, userId),
            isNull(schema.userBankAccounts.deletedAt),
          ),
        );

      const isDefault = existing.length === 0;

      const [created] = await tx
        .insert(schema.userBankAccounts)
        .values({
          userId,
          bankCode: dto.bankCode.toUpperCase(),
          bankName: dto.bankName.toUpperCase(),
          accountNumberMasked,
          last4,
          accountHolderName: dto.accountHolderName.toUpperCase(),
          branchName: dto.branchName ?? null,
          isDefault,
        })
        .returning();

      if (!created) throw new Error('Không thể thêm tài khoản ngân hàng');

      return {
        id: created.id,
        bankCode: created.bankCode,
        bankName: created.bankName,
        accountNumberMasked: created.accountNumberMasked,
        last4: created.last4,
        accountHolderName: created.accountHolderName,
        branchName: created.branchName,
        isDefault: created.isDefault,
        createdAt: created.createdAt.toISOString(),
      };
    });
  }

  /** Đặt tài khoản ngân hàng làm mặc định */
  async setDefaultBankAccount(userId: string, bankAccountId: string): Promise<void> {
    await this.txManager.run(
      { accessMode: 'admin', reason: 'set-default-bank-account' },
      async (tx) => {
        await tx
          .update(schema.userBankAccounts)
          .set({ isDefault: false })
          .where(eq(schema.userBankAccounts.userId, userId));

        await tx
          .update(schema.userBankAccounts)
          .set({ isDefault: true, updatedAt: new Date() })
          .where(
            and(
              eq(schema.userBankAccounts.id, bankAccountId),
              eq(schema.userBankAccounts.userId, userId),
            ),
          );
      },
    );
  }

  /** Xóa tài khoản ngân hàng */
  async deleteBankAccount(userId: string, bankAccountId: string): Promise<void> {
    await this.txManager.run({ accessMode: 'admin', reason: 'delete-bank-account' }, async (tx) => {
      await tx
        .update(schema.userBankAccounts)
        .set({ deletedAt: new Date() })
        .where(
          and(
            eq(schema.userBankAccounts.id, bankAccountId),
            eq(schema.userBankAccounts.userId, userId),
          ),
        );
    });
  }

  /** Thêm thẻ thanh toán */
  async addPaymentCard(
    userId: string,
    dto: CreatePaymentCardDto,
  ): Promise<UserPaymentCardResponseDto> {
    return this.txManager.run({ accessMode: 'admin', reason: 'add-payment-card' }, async (tx) => {
      const cleanNum = dto.cardNumber.replace(/\s+/g, '');
      const last4 = cleanNum.slice(-4);
      const cardNumberMasked = `**** **** **** ${last4}`;

      let cardBrand = 'VISA';
      if (cleanNum.startsWith('5')) cardBrand = 'MASTERCARD';
      else if (cleanNum.startsWith('35')) cardBrand = 'JCB';

      const existing = await tx
        .select({ id: schema.userPaymentCards.id })
        .from(schema.userPaymentCards)
        .where(
          and(
            eq(schema.userPaymentCards.userId, userId),
            isNull(schema.userPaymentCards.deletedAt),
          ),
        );

      const isDefault = existing.length === 0;

      const [created] = await tx
        .insert(schema.userPaymentCards)
        .values({
          userId,
          cardBrand,
          cardNumberMasked,
          last4,
          expiryDate: dto.expiryDate,
          cardholderName: dto.cardholderName.toUpperCase(),
          billingAddress: dto.billingAddress ?? null,
          isDefault,
        })
        .returning();

      if (!created) throw new Error('Không thể thêm thẻ');

      return {
        id: created.id,
        cardBrand: created.cardBrand,
        cardNumberMasked: created.cardNumberMasked,
        last4: created.last4,
        expiryDate: created.expiryDate,
        cardholderName: created.cardholderName,
        billingAddress: created.billingAddress,
        isDefault: created.isDefault,
        createdAt: created.createdAt.toISOString(),
      };
    });
  }

  /** Xóa thẻ thanh toán */
  async deletePaymentCard(userId: string, cardId: string): Promise<void> {
    await this.txManager.run({ accessMode: 'admin', reason: 'delete-payment-card' }, async (tx) => {
      await tx
        .update(schema.userPaymentCards)
        .set({ deletedAt: new Date() })
        .where(
          and(eq(schema.userPaymentCards.id, cardId), eq(schema.userPaymentCards.userId, userId)),
        );
    });
  }

  /** Lấy danh sách Voucher khả dụng trong Kho Voucher */
  async getVouchers(
    _userId: string,
    filterType?: 'ALL' | 'PLATFORM' | 'VENDOR',
    query?: string,
  ): Promise<UserVoucherItemDto[]> {
    return this.txManager.run({ accessMode: 'admin', reason: 'get-user-vouchers' }, async (tx) => {
      const items: UserVoucherItemDto[] = [];
      const now = new Date();

      // 1. Platform Vouchers
      if (!filterType || filterType === 'ALL' || filterType === 'PLATFORM') {
        const platVouchers = await tx
          .select()
          .from(schema.platformVouchers)
          .where(
            and(
              eq(schema.platformVouchers.isActive, true),
              isNull(schema.platformVouchers.deletedAt),
            ),
          )
          .limit(20);

        for (const pv of platVouchers) {
          const isFreeship = pv.voucherScope === 'SHIPPING_DISCOUNT';
          const msLeft = pv.expiresAt.getTime() - now.getTime();
          const daysLeft = Math.ceil(msLeft / (1000 * 60 * 60 * 24));
          const isExpiringSoon = daysLeft <= 3 && daysLeft > 0;

          items.push({
            id: pv.id,
            code: pv.code,
            title: pv.title,
            description: pv.description,
            voucherType: isFreeship ? 'FREESHIP' : 'PLATFORM',
            vendorName: null,
            vendorSlug: null,
            discountType: pv.discountType,
            discountValue: pv.discountValue,
            minOrderValueMinor: Number(pv.minOrderValueMinor),
            maxDiscountMinor: pv.maxDiscountMinor ? Number(pv.maxDiscountMinor) : null,
            expiresAt: pv.expiresAt.toISOString(),
            isExpiringSoon,
            badgeLabel: isExpiringSoon
              ? `Sắp hết hạn: Còn ${String(daysLeft)} ngày`
              : 'Số lượng có hạn',
          });
        }
      }

      // 2. Vendor Vouchers
      if (!filterType || filterType === 'ALL' || filterType === 'VENDOR') {
        const venVouchers = await tx
          .select({
            v: schema.vendorVouchers,
            vendorName: schema.vendors.name,
            vendorSlug: schema.vendors.slug,
          })
          .from(schema.vendorVouchers)
          .innerJoin(schema.vendors, eq(schema.vendorVouchers.vendorId, schema.vendors.id))
          .where(
            and(eq(schema.vendorVouchers.isActive, true), isNull(schema.vendorVouchers.deletedAt)),
          )
          .limit(20);

        for (const row of venVouchers) {
          const vv = row.v;
          const msLeft = vv.expiresAt.getTime() - now.getTime();
          const daysLeft = Math.ceil(msLeft / (1000 * 60 * 60 * 24));
          const isExpiringSoon = daysLeft <= 5 && daysLeft > 0;

          items.push({
            id: vv.id,
            code: vv.code,
            title: vv.title,
            description: vv.description,
            voucherType: 'VENDOR',
            vendorName: row.vendorName,
            vendorSlug: row.vendorSlug,
            discountType: vv.discountType,
            discountValue: vv.discountValue,
            minOrderValueMinor: Number(vv.minOrderValueMinor),
            maxDiscountMinor: vv.maxDiscountMinor ? Number(vv.maxDiscountMinor) : null,
            expiresAt: vv.expiresAt.toISOString(),
            isExpiringSoon,
            badgeLabel: isExpiringSoon ? `Còn ${String(daysLeft)} ngày` : null,
          });
        }
      }

      if (query?.trim()) {
        const q = query.trim().toLowerCase();
        return items.filter(
          (item) =>
            item.code.toLowerCase().includes(q) ||
            item.title.toLowerCase().includes(q) ||
            Boolean(item.vendorName?.toLowerCase().includes(q)),
        );
      }

      return items;
    });
  }

  /** Lấy danh sách đơn mua của người dùng */
  async getOrders(_userId: string, status?: string, query?: string): Promise<UserOrderItemDto[]> {
    return this.txManager.run({ accessMode: 'admin', reason: 'get-user-orders' }, async (tx) => {
      // 1. Kiểm tra đơn hàng thực tế từ database của người dùng
      const conditions = [eq(schema.orders.buyerId, _userId)];
      if (status && status !== 'ALL') {
        const normalized = status.toUpperCase();
        if (normalized === 'PENDING_PAYMENT') {
          conditions.push(eq(schema.orders.status, 'PENDING_PAYMENT'));
        } else if (normalized === 'SHIPPING' || normalized === 'PROCESSING') {
          conditions.push(
            inArray(schema.orders.status, ['PAID', 'PROCESSING', 'PARTIALLY_COMPLETED']),
          );
        } else if (normalized === 'DELIVERING' || normalized === 'DELIVERED') {
          conditions.push(
            inArray(schema.orders.status, [
              'PAID',
              'PROCESSING',
              'PARTIALLY_COMPLETED',
              'COMPLETED',
            ]),
          );
        } else if (normalized === 'COMPLETED') {
          conditions.push(inArray(schema.orders.status, ['COMPLETED', 'PARTIALLY_COMPLETED']));
        } else if (normalized === 'CANCELLED') {
          conditions.push(inArray(schema.orders.status, ['CANCELLED', 'REFUNDED']));
        }
      }

      const dbOrders = await tx
        .select()
        .from(schema.orders)
        .where(and(...conditions))
        .orderBy(desc(schema.orders.createdAt))
        .limit(50);

      if (dbOrders.length > 0) {
        const orderIds = dbOrders.map((o) => o.id);
        const subOrdersList = await tx
          .select({
            id: schema.subOrders.id,
            orderId: schema.subOrders.orderId,
            vendorId: schema.subOrders.vendorId,
            vendorName: schema.vendors.name,
            vendorSlug: schema.vendors.slug,
            status: schema.subOrders.status,
          })
          .from(schema.subOrders)
          .innerJoin(schema.vendors, eq(schema.subOrders.vendorId, schema.vendors.id))
          .where(inArray(schema.subOrders.orderId, orderIds));

        const shipmentsList = await tx
          .select({
            id: schema.shipments.id,
            orderId: schema.shipments.orderId,
            subOrderId: schema.shipments.subOrderId,
            carrierCode: schema.shipments.carrierCode,
            shippingStatus: schema.shipments.shippingStatus,
          })
          .from(schema.shipments)
          .where(inArray(schema.shipments.orderId, orderIds));

        const itemsList = await tx
          .select()
          .from(schema.orderItems)
          .where(inArray(schema.orderItems.orderId, orderIds))
          .orderBy(asc(schema.orderItems.createdAt));

        const productIds = Array.from(new Set(itemsList.map((i) => i.productId)));
        const userReviews =
          productIds.length > 0
            ? await tx
                .select({
                  productId: schema.productReviews.productId,
                  rating: schema.productReviews.rating,
                  content: schema.productReviews.content,
                  media: schema.productReviews.media,
                })
                .from(schema.productReviews)
                .where(
                  and(
                    eq(schema.productReviews.userId, _userId),
                    inArray(schema.productReviews.productId, productIds),
                    isNull(schema.productReviews.deletedAt),
                  ),
                )
            : [];

        const reviewedProductMap = new Map(userReviews.map((r) => [r.productId, r]));

        const mappedOrders: UserOrderItemDto[] = dbOrders.map((o) => {
          const matchedSubs = subOrdersList.filter((s) => s.orderId === o.id);
          const matchedShipments = shipmentsList.filter((sh) => sh.orderId === o.id);
          const primarySub = matchedSubs[0];
          const primaryShipment = matchedShipments[0];
          const oItems = itemsList.filter((i) => i.orderId === o.id);

          let mappedStatus:
            | 'PENDING_PAYMENT'
            | 'PROCESSING'
            | 'SHIPPING'
            | 'DELIVERING'
            | 'DELIVERED'
            | 'COMPLETED'
            | 'CANCELLED';
          let statusLabel: string;

          if (o.status === 'PENDING_PAYMENT') {
            mappedStatus = 'PENDING_PAYMENT';
            statusLabel = 'CHỜ THANH TOÁN';
          } else if (o.status === 'CANCELLED' || o.status === 'REFUNDED') {
            mappedStatus = 'CANCELLED';
            statusLabel = 'ĐÃ HỦY';
          } else {
            const activeSubs = matchedSubs.filter((s) => s.status !== 'CANCELLED');
            const activeShipments = matchedShipments.filter(
              (sh) => sh.shippingStatus !== 'CANCELLED',
            );

            const allCompleted =
              activeSubs.length > 0 && activeSubs.every((s) => s.status === 'COMPLETED');

            const allDelivered =
              (activeShipments.length > 0 &&
                activeShipments.every((sh) => sh.shippingStatus === 'DELIVERED')) ||
              (activeShipments.length === 0 &&
                activeSubs.length > 0 &&
                activeSubs.every((s) => s.status === 'DELIVERED' || s.status === 'COMPLETED')) ||
              activeSubs.some((s) => s.status === 'DELIVERED');

            const anyOutForDelivery = activeShipments.some(
              (sh) => sh.shippingStatus === 'OUT_FOR_DELIVERY',
            );

            const anyInTransit =
              activeShipments.some(
                (sh) => sh.shippingStatus === 'IN_TRANSIT' || sh.shippingStatus === 'PICKED',
              ) || activeSubs.some((s) => s.status === 'SHIPPING');

            const anyAwaitingConfirmation = activeSubs.some(
              (s) => s.status === 'AWAITING_CONFIRMATION',
            );

            if (allCompleted) {
              mappedStatus = 'COMPLETED';
              statusLabel = 'HOÀN THÀNH';
            } else if (allDelivered) {
              mappedStatus = 'DELIVERED';
              statusLabel = 'ĐÃ GIAO HÀNG';
            } else if (anyOutForDelivery) {
              mappedStatus = 'DELIVERING';
              statusLabel = 'ĐANG GIAO HÀNG';
            } else if (anyInTransit) {
              mappedStatus = 'SHIPPING';
              statusLabel = 'ĐANG VẬN CHUYỂN';
            } else if (anyAwaitingConfirmation) {
              mappedStatus = 'PROCESSING';
              statusLabel = 'CHỜ CỬA HÀNG XÁC NHẬN';
            } else if (o.status === 'COMPLETED') {
              mappedStatus = 'COMPLETED';
              statusLabel = 'HOÀN THÀNH';
            } else {
              mappedStatus = 'PROCESSING';
              statusLabel = 'ĐANG CHUẨN BỊ HÀNG';
            }
          }

          let carrierName = 'OCOPIFY BƯU CHÍNH';
          if (primaryShipment?.carrierCode) {
            const code = primaryShipment.carrierCode.toUpperCase();
            if (code === 'GHTK') carrierName = 'GIAO HÀNG TIẾT KIỆM';
            else if (code === 'GHN') carrierName = 'GIAO HÀNG NHANH';
            else if (code === 'VNPOST') carrierName = 'VNPOST';
            else carrierName = code;
          }

          return {
            id: o.id,
            orderCode: o.orderCode,
            subOrderId: primarySub?.id,
            vendorId: primarySub?.vendorId ?? randomUUID(),
            vendorName: primarySub?.vendorName ?? 'Cửa hàng OCOP',
            vendorSlug: primarySub?.vendorSlug ?? 'cua-hang-ocop',
            shippingCarrier: carrierName,
            status: mappedStatus,
            statusLabel,
            items: oItems.map((item) => {
              const review = reviewedProductMap.get(item.productId);
              return {
                id: item.productId,
                name: item.productNameSnapshot,
                variantName: item.variantNameSnapshot,
                thumbnailUrl: item.thumbnailUrlSnapshot,
                quantity: item.quantity,
                priceMinor: item.unitPriceMinor,
                hasReviewed: Boolean(review),
                ...(review
                  ? {
                      userRating: review.rating,
                      userReviewContent: review.content,
                      userReviewMedia: review.media,
                    }
                  : {}),
              };
            }),
            totalPayableMinor: o.grandTotalMinor,
            createdAt: o.createdAt.toISOString(),
          };
        });

        let filtered = mappedOrders;
        if (status && status !== 'ALL') {
          const normalized = status.toUpperCase();
          if (normalized === 'SHIPPING') {
            filtered = filtered.filter((o) => o.status === 'PROCESSING' || o.status === 'SHIPPING');
          } else if (normalized === 'DELIVERING' || normalized === 'DELIVERED') {
            filtered = filtered.filter(
              (o) =>
                o.status === 'SHIPPING' || o.status === 'DELIVERING' || o.status === 'DELIVERED',
            );
          } else {
            filtered = filtered.filter((o) => o.status === normalized);
          }
        }
        if (query?.trim()) {
          const q = query.trim().toLowerCase();
          filtered = filtered.filter(
            (o) =>
              o.orderCode.toLowerCase().includes(q) ||
              o.vendorName.toLowerCase().includes(q) ||
              o.items.some((item) => item.name.toLowerCase().includes(q)),
          );
        }
        return filtered;
      }

      // 2. Fallback nếu người dùng chưa có đơn nào trong DB: Trả mock orders chuẩn Figma [480:32784]
      const sampleProducts = await tx
        .select({
          pId: schema.products.id,
          pName: schema.products.name,
          pSlug: schema.products.slug,
          vId: schema.vendors.id,
          vName: schema.vendors.name,
          vSlug: schema.vendors.slug,
          varId: schema.productVariants.id,
          varName: schema.productVariants.name,
          priceMinor: schema.productVariants.priceMinor,
        })
        .from(schema.products)
        .innerJoin(schema.vendors, eq(schema.products.vendorId, schema.vendors.id))
        .innerJoin(schema.productVariants, eq(schema.products.id, schema.productVariants.productId))
        .where(and(eq(schema.products.status, 'PUBLISHED'), isNull(schema.products.deletedAt)))
        .limit(4);

      const p1 = sampleProducts[0] ?? {
        pId: 'p1',
        pName: 'Trà Shan Tuyết Cổ Thụ Suối Giàng Thượng Hạng',
        pSlug: 'tra-shan-tuyet-suoi-giang',
        vId: 'v1',
        vName: 'HTX Nông Nghiệp Suối Giàng',
        vSlug: 'htx-suoi-giang',
        varId: 'var1',
        varName: 'Hộp thiết 200g',
        priceMinor: 289000n,
      };

      const p2 = sampleProducts[1] ?? {
        pId: 'p2',
        pName: 'Mật Ong Rừng U Minh Nguyên Chất',
        pSlug: 'mat-ong-u-minh',
        vId: 'v2',
        vName: 'HTX Ong Rừng Cà Mau',
        vSlug: 'htx-ong-rung-ca-mau',
        varId: 'var2',
        varName: 'Chai thủy tinh 500ml',
        priceMinor: 350000n,
      };

      const mockOrders: UserOrderItemDto[] = [
        {
          id: 'ord-101',
          orderCode: 'ORD-998822',
          vendorId: p1.vId,
          vendorName: p1.vName,
          vendorSlug: p1.vSlug,
          shippingCarrier: 'OCOPIFY BƯU CHÍNH',
          status: 'DELIVERING',
          statusLabel: 'ĐANG GIAO HÀNG',
          items: [
            {
              id: p1.pId,
              name: p1.pName,
              variantName: p1.varName,
              thumbnailUrl: '/media/public/suoigiang_tea.webp',
              quantity: 1,
              priceMinor: Number(p1.priceMinor),
            },
          ],
          totalPayableMinor: Number(p1.priceMinor),
          createdAt: new Date(Date.now() - 2 * 86400000).toISOString(),
        },
        {
          id: 'ord-102',
          orderCode: 'ORD-887711',
          vendorId: p2.vId,
          vendorName: p2.vName,
          vendorSlug: p2.vSlug,
          shippingCarrier: 'GIAO HÀNG NHANH',
          status: 'COMPLETED',
          statusLabel: 'HOÀN THÀNH',
          items: [
            {
              id: p2.pId,
              name: p2.pName,
              variantName: p2.varName,
              thumbnailUrl: '/media/public/matong.webp',
              quantity: 2,
              priceMinor: Number(p2.priceMinor),
            },
          ],
          totalPayableMinor: Number(p2.priceMinor) * 2,
          createdAt: new Date(Date.now() - 10 * 86400000).toISOString(),
        },
      ];

      let filtered = mockOrders;
      if (status && status !== 'ALL') {
        const normalized = status.toUpperCase();
        if (normalized === 'SHIPPING') {
          filtered = filtered.filter((o) => o.status === 'PROCESSING' || o.status === 'SHIPPING');
        } else if (normalized === 'DELIVERING' || normalized === 'DELIVERED') {
          filtered = filtered.filter(
            (o) => o.status === 'SHIPPING' || o.status === 'DELIVERING' || o.status === 'DELIVERED',
          );
        } else {
          filtered = filtered.filter((o) => o.status === normalized);
        }
      }

      if (query?.trim()) {
        const q = query.trim().toLowerCase();
        filtered = filtered.filter(
          (o) =>
            o.orderCode.toLowerCase().includes(q) ||
            o.vendorName.toLowerCase().includes(q) ||
            o.items.some((item) => item.name.toLowerCase().includes(q)),
        );
      }

      return filtered;
    });
  }

  /** Lấy danh sách thông báo của người dùng */
  async getNotifications(
    _userId: string,
    category?: 'ALL' | 'ORDER' | 'PROMOTION' | 'SYSTEM',
  ): Promise<UserNotificationItemDto[]> {
    const list: UserNotificationItemDto[] = [
      {
        id: 'notif-1',
        category: 'ORDER',
        title: 'Giao hàng thành công',
        content:
          'Đơn hàng #ORD-998822 (Trà Shan Tuyết Cổ Thụ) đã được giao thành công. Vui lòng đánh giá để nhận xu.',
        createdAt: '10:25 24/10/2023',
        isRead: false,
        actionType: 'VIEW_ORDER',
        actionLink: '/profile/orders',
      },
      {
        id: 'notif-2',
        category: 'PROMOTION',
        title: 'Voucher mới dành cho bạn',
        content: 'OCOPify tặng bạn mã giảm giá 20K cho đơn hàng từ 150K. Hạn sử dụng đến 31/10.',
        createdAt: '08:00 22/10/2023',
        isRead: false,
        actionType: 'USE_VOUCHER',
        actionLink: '/profile/vouchers',
      },
      {
        id: 'notif-3',
        category: 'SYSTEM',
        title: 'Gian hàng mới: Đặc sản Tây Bắc',
        content: 'Khám phá các sản phẩm đạt chuẩn OCOP 4 sao mới lên kệ từ Hợp Tác Xã Tây Bắc.',
        createdAt: '14:15 20/10/2023',
        isRead: true,
        actionType: 'EXPLORE_VENDOR',
        actionLink: '/catalog',
      },
    ];

    if (category && category !== 'ALL') {
      return Promise.resolve(list.filter((n) => n.category === category));
    }
    return Promise.resolve(list);
  }
}
