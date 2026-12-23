import { BadRequestException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { and, eq, isNull } from 'drizzle-orm';

import type { AuthContext } from '@/common/types/index.js';
import { type Tx } from '@/core/database/drizzle.module.js';
import * as schema from '@/core/database/schema/index.js';
import { TransactionManager } from '@/core/database/transaction.manager.js';
import { BrowsingSessionsService } from '@/modules/browsing-sessions/index.js';

import { CartFinancialCalculator } from './cart.calculator.js';
import { CartRepository } from './cart.repository.js';
import type {
  CartCountResponseDto,
  CartDetailResponseDto,
  PlatformVoucherItemResponseDto,
  VendorVoucherItemResponseDto,
} from './cart.response.js';
import { codBlockReason, codRefusalWindowStart } from './cod-restriction.js';
import type {
  AddToCartDto,
  ApplyVoucherDto,
  ToggleCartSelectionDto,
  UpdateCartItemDto,
} from './dto/index.js';

@Injectable()
export class CartService {
  constructor(
    @Inject(TransactionManager) private readonly txManager: TransactionManager,
    @Inject(CartRepository) private readonly cartRepo: CartRepository,
    @Inject(BrowsingSessionsService) private readonly sessionsService: BrowsingSessionsService,
  ) {}

  /**
   * Lấy hoặc tạo giỏ hàng theo User ID hoặc Guest Session
   */
  async getOrCreateCart(
    actor?: AuthContext,
    guestCookieToken?: string,
  ): Promise<{ cart: schema.Cart; newGuestToken?: string | undefined }> {
    return this.txManager.run({ accessMode: 'admin', reason: 'get-or-create-cart' }, async (tx) => {
      // 1. Nếu User đã đăng nhập
      if (actor?.id) {
        let cart = await this.cartRepo.findCartByUserId(tx, actor.id);
        if (!cart) {
          // Gán địa chỉ mặc định của user nếu có
          const [defaultAddr] = await tx
            .select({ id: schema.userAddresses.id })
            .from(schema.userAddresses)
            .where(
              and(
                eq(schema.userAddresses.userId, actor.id),
                eq(schema.userAddresses.isDefault, true),
                isNull(schema.userAddresses.deletedAt),
              ),
            )
            .limit(1);

          cart = await this.cartRepo.createCart(tx, {
            userId: actor.id,
          });

          if (defaultAddr) {
            await tx
              .update(schema.carts)
              .set({ selectedAddressId: defaultAddr.id })
              .where(eq(schema.carts.id, cart.id));
            cart.selectedAddressId = defaultAddr.id;
          }
        }

        // Tự động merge giỏ hàng khách vãng lai nếu có cookie visitor_session
        if (guestCookieToken) {
          const guestSession = await this.sessionsService.findActiveSession(guestCookieToken);
          if (guestSession) {
            await this.mergeGuestCart(tx, cart.id, guestSession.id);
          }
        }

        return { cart };
      }

      // 2. Khách vãng lai (Guest)
      const sessionResult = await this.sessionsService.resolveOrCreateSession(guestCookieToken);
      const sessionId = sessionResult.body.id;

      let guestCart = await this.cartRepo.findCartBySessionId(tx, sessionId);
      guestCart ??= await this.cartRepo.createCart(tx, {
        browsingSessionId: sessionId,
      });

      return {
        cart: guestCart,
        newGuestToken: sessionResult.cookieDirective?.value,
      };
    });
  }

  /**
   * Lấy chi tiết giỏ hàng đầy đủ (đã gom nhóm HTX, tính Flash Sale, phí ship, pro-rata voucher)
   */
  async getCartDetail(
    actor?: AuthContext,
    guestCookieToken?: string,
  ): Promise<CartDetailResponseDto> {
    const { cart } = await this.getOrCreateCart(actor, guestCookieToken);

    return this.txManager.run({ accessMode: 'admin', reason: 'get-cart-detail' }, async (tx) => {
      const items = await this.cartRepo.findCartItemsWithDetails(tx, cart.id);
      const vendorVouchersMap = await this.cartRepo.findAppliedVendorVouchers(tx, cart.id);
      const platformVoucher = await this.cartRepo.findAppliedPlatformVoucher(
        tx,
        cart.appliedPlatformVoucherId,
      );
      const deliveryAddress = await this.cartRepo.findSelectedAddress(tx, cart.selectedAddressId);
      const buyerCodBlockReason = actor?.id
        ? codBlockReason(
            await this.cartRepo.countCustomerFaultRtos(
              tx,
              actor.id,
              codRefusalWindowStart(new Date()),
            ),
          )
        : null;

      const calculated = CartFinancialCalculator.calculate({
        items,
        vendorVouchersMap,
        platformVoucher,
        deliveryAddress,
        buyerCodBlockReason,
      });

      return {
        id: cart.id,
        totalDistinctItems: calculated.totalDistinctItems,
        selectedItemCount: calculated.selectedItemCount,
        selectedTotalQuantity: calculated.selectedTotalQuantity,
        allSelected: calculated.allSelected,
        deliveryAddress: deliveryAddress
          ? {
              id: deliveryAddress.id,
              recipientName: deliveryAddress.recipientName,
              recipientPhone: deliveryAddress.recipientPhone,
              provinceId: deliveryAddress.provinceId,
              provinceName: deliveryAddress.provinceName,
              districtName: deliveryAddress.districtName,
              wardName: deliveryAddress.wardName,
              streetAddress: deliveryAddress.streetAddress,
              fullAddressText: deliveryAddress.districtName
                ? `${deliveryAddress.streetAddress}, ${deliveryAddress.wardName}, ${deliveryAddress.districtName}, ${deliveryAddress.provinceName}`
                : `${deliveryAddress.streetAddress}, ${deliveryAddress.wardName}, ${deliveryAddress.provinceName}`,
            }
          : null,
        vendorGroups: calculated.vendorGroups,
        summary: calculated.summary,
      };
    });
  }

  /** Lấy số lượng badge giỏ hàng */
  async getCartCount(
    actor?: AuthContext,
    guestCookieToken?: string,
  ): Promise<CartCountResponseDto> {
    const { cart } = await this.getOrCreateCart(actor, guestCookieToken);
    return this.txManager.run({ accessMode: 'admin', reason: 'get-cart-count' }, async (tx) => {
      return this.cartRepo.countCartItems(tx, cart.id);
    });
  }

  /** Thêm sản phẩm vào giỏ */
  async addItem(
    dto: AddToCartDto,
    actor?: AuthContext,
    guestCookieToken?: string,
  ): Promise<CartDetailResponseDto> {
    const { cart } = await this.getOrCreateCart(actor, guestCookieToken);

    await this.txManager.run({ accessMode: 'admin', reason: 'add-cart-item' }, async (tx) => {
      // 1. Kiểm tra tồn tại của variant và product
      const [variant] = await tx
        .select({
          id: schema.productVariants.id,
          productId: schema.productVariants.productId,
          vendorId: schema.productVariants.vendorId,
          priceMinor: schema.productVariants.priceMinor,
          stockQuantity: schema.productVariants.stockQuantity,
          isActive: schema.productVariants.isActive,
          deletedAt: schema.productVariants.deletedAt,
        })
        .from(schema.productVariants)
        .where(eq(schema.productVariants.id, dto.variantId))
        .limit(1);

      if (!variant || !variant.isActive || variant.deletedAt !== null) {
        throw new NotFoundException(
          'Sản phẩm hoặc biến thể không tồn tại hoặc đã ngừng kinh doanh',
        );
      }

      if (variant.stockQuantity <= 0) {
        throw new BadRequestException('Sản phẩm đã hết hàng');
      }

      // 2. Nếu là Mua ngay (buyNow = true): bỏ chọn tất cả các item khác trong giỏ
      if (dto.buyNow) {
        await tx
          .update(schema.cartItems)
          .set({ isSelected: false })
          .where(eq(schema.cartItems.cartId, cart.id));
      }

      // 3. Kiểm tra xem variantId đã có trong giỏ chưa
      const [existingItem] = await tx
        .select({ id: schema.cartItems.id, quantity: schema.cartItems.quantity })
        .from(schema.cartItems)
        .where(
          and(eq(schema.cartItems.cartId, cart.id), eq(schema.cartItems.variantId, dto.variantId)),
        )
        .limit(1);

      if (existingItem) {
        const nextQty = dto.buyNow ? dto.quantity : existingItem.quantity + dto.quantity;
        const clampedQty = Math.min(nextQty, variant.stockQuantity, 999);

        await tx
          .update(schema.cartItems)
          .set({
            quantity: clampedQty,
            isSelected: true,
            unitPriceSnapshotMinor: variant.priceMinor,
            createdAt: new Date(),
            updatedAt: new Date(),
          })
          .where(eq(schema.cartItems.id, existingItem.id));
      } else {
        const initialQty = Math.min(dto.quantity, variant.stockQuantity, 999);
        await tx.insert(schema.cartItems).values({
          cartId: cart.id,
          productId: variant.productId,
          variantId: variant.id,
          vendorId: variant.vendorId,
          quantity: initialQty,
          isSelected: true,
          unitPriceSnapshotMinor: variant.priceMinor,
        });
      }
    });

    return this.getCartDetail(actor, guestCookieToken);
  }

  /** Cập nhật số lượng hoặc tick chọn lẻ */
  async updateItem(
    itemId: string,
    dto: UpdateCartItemDto,
    actor?: AuthContext,
    guestCookieToken?: string,
  ): Promise<CartDetailResponseDto> {
    const { cart } = await this.getOrCreateCart(actor, guestCookieToken);

    await this.txManager.run({ accessMode: 'admin', reason: 'update-cart-item' }, async (tx) => {
      const [item] = await tx
        .select({
          id: schema.cartItems.id,
          variantId: schema.cartItems.variantId,
        })
        .from(schema.cartItems)
        .where(and(eq(schema.cartItems.id, itemId), eq(schema.cartItems.cartId, cart.id)))
        .limit(1);

      if (!item) throw new NotFoundException('Sản phẩm không có trong giỏ hàng');

      let nextQuantity: number | undefined;
      if (dto.quantity !== undefined) {
        const [variant] = await tx
          .select({ stockQuantity: schema.productVariants.stockQuantity })
          .from(schema.productVariants)
          .where(eq(schema.productVariants.id, item.variantId))
          .limit(1);

        const stock = variant?.stockQuantity ?? 0;
        nextQuantity = Math.min(dto.quantity, stock > 0 ? stock : 1, 999);
      }

      await tx
        .update(schema.cartItems)
        .set({
          ...(nextQuantity !== undefined && { quantity: nextQuantity }),
          ...(dto.isSelected !== undefined && { isSelected: dto.isSelected }),
          updatedAt: new Date(),
        })
        .where(eq(schema.cartItems.id, itemId));
    });

    return this.getCartDetail(actor, guestCookieToken);
  }

  /** Chọn / Bỏ chọn hàng loạt (toàn giỏ hoặc theo HTX) */
  async toggleSelection(
    dto: ToggleCartSelectionDto,
    actor?: AuthContext,
    guestCookieToken?: string,
  ): Promise<CartDetailResponseDto> {
    const { cart } = await this.getOrCreateCart(actor, guestCookieToken);

    await this.txManager.run(
      { accessMode: 'admin', reason: 'toggle-cart-selection' },
      async (tx) => {
        if (dto.scope === 'ALL') {
          await tx
            .update(schema.cartItems)
            .set({ isSelected: dto.isSelected, updatedAt: new Date() })
            .where(eq(schema.cartItems.cartId, cart.id));
        } else if (dto.vendorId) {
          await tx
            .update(schema.cartItems)
            .set({ isSelected: dto.isSelected, updatedAt: new Date() })
            .where(
              and(
                eq(schema.cartItems.cartId, cart.id),
                eq(schema.cartItems.vendorId, dto.vendorId),
              ),
            );
        }
      },
    );

    return this.getCartDetail(actor, guestCookieToken);
  }

  /** Xóa 1 dòng sản phẩm khỏi giỏ */
  async removeItem(
    itemId: string,
    actor?: AuthContext,
    guestCookieToken?: string,
  ): Promise<CartDetailResponseDto> {
    const { cart } = await this.getOrCreateCart(actor, guestCookieToken);

    await this.txManager.run({ accessMode: 'admin', reason: 'remove-cart-item' }, async (tx) => {
      await tx
        .delete(schema.cartItems)
        .where(and(eq(schema.cartItems.id, itemId), eq(schema.cartItems.cartId, cart.id)));
    });

    return this.getCartDetail(actor, guestCookieToken);
  }

  /** Xóa tất cả các sản phẩm đang được tick chọn */
  async clearSelectedItems(
    actor?: AuthContext,
    guestCookieToken?: string,
  ): Promise<CartDetailResponseDto> {
    const { cart } = await this.getOrCreateCart(actor, guestCookieToken);

    await this.txManager.run(
      { accessMode: 'admin', reason: 'clear-selected-cart-items' },
      async (tx) => {
        await tx
          .delete(schema.cartItems)
          .where(and(eq(schema.cartItems.cartId, cart.id), eq(schema.cartItems.isSelected, true)));
      },
    );

    return this.getCartDetail(actor, guestCookieToken);
  }

  /** Áp dụng hoặc gỡ bỏ Voucher HTX */
  async applyVendorVoucher(
    vendorId: string,
    dto: ApplyVoucherDto,
    actor?: AuthContext,
    guestCookieToken?: string,
  ): Promise<CartDetailResponseDto> {
    const { cart } = await this.getOrCreateCart(actor, guestCookieToken);

    await this.txManager.run(
      { accessMode: 'admin', reason: 'apply-vendor-voucher' },
      async (tx) => {
        // Nếu code là null -> gỡ voucher
        if (!dto.code) {
          await tx
            .delete(schema.cartVendorVouchers)
            .where(
              and(
                eq(schema.cartVendorVouchers.cartId, cart.id),
                eq(schema.cartVendorVouchers.vendorId, vendorId),
              ),
            );
          return;
        }

        const [voucher] = await tx
          .select()
          .from(schema.vendorVouchers)
          .where(
            and(
              eq(schema.vendorVouchers.vendorId, vendorId),
              eq(schema.vendorVouchers.code, dto.code),
              eq(schema.vendorVouchers.isActive, true),
              isNull(schema.vendorVouchers.deletedAt),
            ),
          )
          .limit(1);

        if (!voucher || new Date(voucher.expiresAt) <= new Date()) {
          throw new BadRequestException('Mã giảm giá của Hợp tác xã không hợp lệ hoặc đã hết hạn');
        }

        await tx
          .insert(schema.cartVendorVouchers)
          .values({
            cartId: cart.id,
            vendorId,
            vendorVoucherId: voucher.id,
          })
          .onConflictDoUpdate({
            target: [schema.cartVendorVouchers.cartId, schema.cartVendorVouchers.vendorId],
            set: {
              vendorVoucherId: voucher.id,
              createdAt: new Date(),
            },
          });
      },
    );

    return this.getCartDetail(actor, guestCookieToken);
  }

  /** Áp dụng hoặc gỡ bỏ Voucher Toàn sàn (FREESHIP_OCOP, OCOP50K...) */
  async applyPlatformVoucher(
    dto: ApplyVoucherDto,
    actor?: AuthContext,
    guestCookieToken?: string,
  ): Promise<CartDetailResponseDto> {
    const { cart } = await this.getOrCreateCart(actor, guestCookieToken);

    await this.txManager.run(
      { accessMode: 'admin', reason: 'apply-platform-voucher' },
      async (tx) => {
        if (!dto.code) {
          await tx
            .update(schema.carts)
            .set({ appliedPlatformVoucherId: null, updatedAt: new Date() })
            .where(eq(schema.carts.id, cart.id));
          return;
        }

        const [voucher] = await tx
          .select()
          .from(schema.platformVouchers)
          .where(
            and(
              eq(schema.platformVouchers.code, dto.code),
              eq(schema.platformVouchers.isActive, true),
              isNull(schema.platformVouchers.deletedAt),
            ),
          )
          .limit(1);

        if (!voucher || new Date(voucher.expiresAt) <= new Date()) {
          throw new BadRequestException('Mã giảm giá sàn không hợp lệ hoặc đã hết hạn');
        }

        if (voucher.usageLimit !== null && voucher.usedCount >= voucher.usageLimit) {
          throw new BadRequestException('Mã giảm giá sàn đã hết lượt sử dụng');
        }

        const [refundOwner] = await tx
          .select({ buyerId: schema.refunds.buyerId })
          .from(schema.refunds)
          .where(eq(schema.refunds.voucherId, voucher.id))
          .limit(1);

        if (refundOwner && refundOwner.buyerId !== actor?.id) {
          throw new BadRequestException(
            'Mã voucher hoàn tiền này chỉ áp dụng cho tài khoản chủ đơn hàng',
          );
        }

        await tx
          .update(schema.carts)
          .set({ appliedPlatformVoucherId: voucher.id, updatedAt: new Date() })
          .where(eq(schema.carts.id, cart.id));
      },
    );

    return this.getCartDetail(actor, guestCookieToken);
  }

  /** Chọn địa chỉ nhận hàng để cập nhật cước vận chuyển */
  async setDeliveryAddress(
    addressId: string,
    actor?: AuthContext,
    guestCookieToken?: string,
  ): Promise<CartDetailResponseDto> {
    const { cart } = await this.getOrCreateCart(actor, guestCookieToken);

    await this.txManager.run(
      { accessMode: 'admin', reason: 'set-cart-delivery-address' },
      async (tx) => {
        const [address] = await tx
          .select({ id: schema.userAddresses.id })
          .from(schema.userAddresses)
          .where(
            and(eq(schema.userAddresses.id, addressId), isNull(schema.userAddresses.deletedAt)),
          )
          .limit(1);

        if (!address) throw new NotFoundException('Địa chỉ nhận hàng không tồn tại');

        await tx
          .update(schema.carts)
          .set({ selectedAddressId: addressId, updatedAt: new Date() })
          .where(eq(schema.carts.id, cart.id));
      },
    );

    return this.getCartDetail(actor, guestCookieToken);
  }

  /** Lấy danh sách voucher toàn sàn đang khả dụng */
  async getAvailablePlatformVouchers(userId?: string): Promise<PlatformVoucherItemResponseDto[]> {
    return this.txManager.run(
      { accessMode: 'admin', reason: 'get-available-platform-vouchers' },
      async (tx) => {
        const vouchers = await this.cartRepo.findAvailablePlatformVouchers(tx, userId);
        return vouchers.map((v) => ({
          id: v.id,
          code: v.code,
          title: v.title,
          description: v.description,
          voucherScope: v.voucherScope,
          discountType: v.discountType,
          discountValue: v.discountValue,
          minOrderValueMinor: Number(v.minOrderValueMinor),
          maxDiscountMinor: v.maxDiscountMinor ? Number(v.maxDiscountMinor) : null,
          expiresAt: v.expiresAt.toISOString(),
          isActive: v.isActive,
        }));
      },
    );
  }

  /** Lấy danh sách voucher của một Hợp tác xã/Shop đang khả dụng */
  async getAvailableVendorVouchers(vendorId: string): Promise<VendorVoucherItemResponseDto[]> {
    return this.txManager.run(
      { accessMode: 'admin', reason: 'get-available-vendor-vouchers' },
      async (tx) => {
        const vouchers = await this.cartRepo.findAvailableVendorVouchers(tx, vendorId);
        return vouchers.map((v) => ({
          id: v.id,
          code: v.code,
          title: v.title,
          description: v.description,
          discountType: v.discountType,
          discountValue: v.discountValue,
          minOrderValueMinor: Number(v.minOrderValueMinor),
          maxDiscountMinor: v.maxDiscountMinor ? Number(v.maxDiscountMinor) : null,
          expiresAt: v.expiresAt.toISOString(),
          isActive: v.isActive,
        }));
      },
    );
  }

  /**
   * Hợp nhất giỏ hàng khách vãng lai vào giỏ hàng của User khi đăng nhập
   */
  private async mergeGuestCart(tx: Tx, userCartId: string, guestSessionId: string): Promise<void> {
    const guestCart = await this.cartRepo.findCartBySessionId(tx, guestSessionId);
    if (!guestCart || guestCart.id === userCartId) return;

    const guestItems = await tx
      .select()
      .from(schema.cartItems)
      .where(eq(schema.cartItems.cartId, guestCart.id));

    for (const gItem of guestItems) {
      const [existingUserItem] = await tx
        .select()
        .from(schema.cartItems)
        .where(
          and(
            eq(schema.cartItems.cartId, userCartId),
            eq(schema.cartItems.variantId, gItem.variantId),
          ),
        )
        .limit(1);

      if (existingUserItem) {
        await tx
          .update(schema.cartItems)
          .set({
            quantity: Math.min(existingUserItem.quantity + gItem.quantity, 999),
            updatedAt: new Date(),
          })
          .where(eq(schema.cartItems.id, existingUserItem.id));
      } else {
        await tx.insert(schema.cartItems).values({
          cartId: userCartId,
          productId: gItem.productId,
          variantId: gItem.variantId,
          vendorId: gItem.vendorId,
          quantity: gItem.quantity,
          isSelected: gItem.isSelected,
          unitPriceSnapshotMinor: gItem.unitPriceSnapshotMinor,
        });
      }
    }

    // Xóa giỏ hàng guest sau khi merge thành công
    await tx.delete(schema.carts).where(eq(schema.carts.id, guestCart.id));
  }
}
