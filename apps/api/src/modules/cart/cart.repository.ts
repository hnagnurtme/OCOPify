import { Inject, Injectable } from '@nestjs/common';
import { and, asc, count, desc, eq, gte, isNull, ne, notExists, or, sql } from 'drizzle-orm';

import { type Tx } from '@/core/database/drizzle.module.js';
import * as schema from '@/core/database/schema/index.js';
import { STORAGE_PROVIDER, type StorageProvider } from '@/integrations/storage/index.js';

import type {
  AppliedPlatformVoucherRecord,
  AppliedVendorVoucherRecord,
  CartItemQueryResult,
  SelectedDeliveryAddressRecord,
} from './cart.types.js';

@Injectable()
export class CartRepository {
  constructor(@Inject(STORAGE_PROVIDER) private readonly storage: StorageProvider) {}
  /** Tìm giỏ hàng theo User ID */
  async findCartByUserId(tx: Tx, userId: string): Promise<schema.Cart | null> {
    const [cart] = await tx
      .select()
      .from(schema.carts)
      .where(eq(schema.carts.userId, userId))
      .limit(1);
    return cart ?? null;
  }

  /** Tìm giỏ hàng theo Browsing Session ID (Khách vãng lai) */
  async findCartBySessionId(tx: Tx, sessionId: string): Promise<schema.Cart | null> {
    const [cart] = await tx
      .select()
      .from(schema.carts)
      .where(and(eq(schema.carts.browsingSessionId, sessionId), isNull(schema.carts.userId)))
      .limit(1);
    return cart ?? null;
  }

  /** Tạo giỏ hàng mới cho User hoặc Session */
  async createCart(
    tx: Tx,
    params: { userId?: string; browsingSessionId?: string },
  ): Promise<schema.Cart> {
    const [cart] = await tx
      .insert(schema.carts)
      .values({
        userId: params.userId,
        browsingSessionId: params.browsingSessionId,
      })
      .returning();
    if (!cart) throw new Error('Không thể khởi tạo giỏ hàng');
    return cart;
  }

  /** Lấy toàn bộ items trong giỏ kèm ảnh, biến thể, giá Flash Sale và thông tin HTX */
  async findCartItemsWithDetails(tx: Tx, cartId: string): Promise<CartItemQueryResult[]> {
    const now = new Date();

    const rows = await tx
      .select({
        itemId: schema.cartItems.id,
        cartId: schema.cartItems.cartId,
        quantity: schema.cartItems.quantity,
        isSelected: schema.cartItems.isSelected,
        unitPriceSnapshotMinor: schema.cartItems.unitPriceSnapshotMinor,
        productId: schema.products.id,
        productName: schema.products.name,
        productSlug: schema.products.slug,
        productSummary: schema.products.summary,
        productStatus: schema.products.status,
        productDeletedAt: schema.products.deletedAt,
        variantId: schema.productVariants.id,
        variantName: schema.productVariants.name,
        variantSku: schema.productVariants.sku,
        variantPriceMinor: schema.productVariants.priceMinor,
        variantStockQuantity: schema.productVariants.stockQuantity,
        variantIsActive: schema.productVariants.isActive,
        variantDeletedAt: schema.productVariants.deletedAt,
        variantAttributes: schema.productVariants.attributes,
        shelfLifeDays: schema.productVariants.shelfLifeDays,
        vendorId: schema.vendors.id,
        vendorName: schema.vendors.name,
        vendorSlug: schema.vendors.slug,
        vendorIsActive: schema.vendors.isActive,
        vendorOperationalStatus: schema.vendors.operationalStatus,
        vendorProvinceId: schema.vendors.provinceId,
        vendorProvinceName: schema.provinces.name,
        vendorRegionId: schema.provinces.regionId,
        thumbnailAssetKey: schema.mediaAssets.storageKey,
        flashSalePriceMinor: schema.flashSaleProducts.priceMinor,
      })
      .from(schema.cartItems)
      .innerJoin(schema.products, eq(schema.cartItems.productId, schema.products.id))
      .innerJoin(schema.productVariants, eq(schema.cartItems.variantId, schema.productVariants.id))
      .innerJoin(schema.vendors, eq(schema.cartItems.vendorId, schema.vendors.id))
      .leftJoin(schema.provinces, eq(schema.vendors.provinceId, schema.provinces.id))
      .leftJoin(
        schema.productImages,
        and(
          eq(schema.productImages.productId, schema.products.id),
          eq(schema.productImages.sortOrder, 0),
          isNull(schema.productImages.deletedAt),
        ),
      )
      .leftJoin(schema.mediaAssets, eq(schema.productImages.assetId, schema.mediaAssets.id))
      .leftJoin(
        schema.flashSaleProducts,
        and(
          eq(schema.flashSaleProducts.variantId, schema.productVariants.id),
          isNull(schema.flashSaleProducts.deletedAt),
        ),
      )
      .leftJoin(
        schema.flashSales,
        and(
          eq(schema.flashSaleProducts.flashSaleId, schema.flashSales.id),
          eq(schema.flashSales.status, 'PUBLISHED'),
          isNull(schema.flashSales.deletedAt),
          sql`${schema.flashSales.startsAt} <= ${now}`,
          sql`${schema.flashSales.endsAt} > ${now}`,
        ),
      )
      .where(eq(schema.cartItems.cartId, cartId))
      .orderBy(desc(schema.cartItems.createdAt));

    return rows.map((r) => ({
      ...r,
      thumbnailUrl: r.thumbnailAssetKey ? this.storage.getPublicUrl(r.thumbnailAssetKey) : null,
      flashSalePriceMinor: r.flashSalePriceMinor ?? null,
    }));
  }

  /** Đếm số lượng item hiển thị badge header */
  async countCartItems(
    tx: Tx,
    cartId: string,
  ): Promise<{ totalDistinctItems: number; totalQuantity: number }> {
    const [result] = await tx
      .select({
        distinctCount: sql<number>`count(${schema.cartItems.id})::int`,
        sumQuantity: sql<number>`coalesce(sum(${schema.cartItems.quantity}), 0)::int`,
      })
      .from(schema.cartItems)
      .where(eq(schema.cartItems.cartId, cartId));

    return {
      totalDistinctItems: result?.distinctCount ?? 0,
      totalQuantity: result?.sumQuantity ?? 0,
    };
  }

  /** Lấy các voucher HTX đang gắn trong giỏ hàng */
  /**
   * Parcels this buyer did not take, ruled their fault by the dispute desk
   * (or by the system after the deadline), since `since` (DR-0057 A7).
   */
  async countCustomerFaultRtos(tx: Tx, buyerId: string, since: Date): Promise<number> {
    const rows = await tx
      .select({ total: count() })
      .from(schema.rtoAssessments)
      .innerJoin(schema.subOrders, eq(schema.subOrders.id, schema.rtoAssessments.subOrderId))
      .where(
        and(
          eq(schema.subOrders.buyerId, buyerId),
          eq(schema.rtoAssessments.status, 'CUSTOMER_FAULT'),
          gte(schema.rtoAssessments.assessedAt, since),
        ),
      );
    return rows[0]?.total ?? 0;
  }

  async findAppliedVendorVouchers(
    tx: Tx,
    cartId: string,
  ): Promise<Map<string, AppliedVendorVoucherRecord>> {
    const rows = await tx
      .select({
        vendorId: schema.cartVendorVouchers.vendorId,
        voucherId: schema.vendorVouchers.id,
        code: schema.vendorVouchers.code,
        title: schema.vendorVouchers.title,
        discountType: schema.vendorVouchers.discountType,
        discountValue: schema.vendorVouchers.discountValue,
        minOrderValueMinor: schema.vendorVouchers.minOrderValueMinor,
        maxDiscountMinor: schema.vendorVouchers.maxDiscountMinor,
        usageLimit: schema.vendorVouchers.usageLimit,
        usedCount: schema.vendorVouchers.usedCount,
        startsAt: schema.vendorVouchers.startsAt,
        expiresAt: schema.vendorVouchers.expiresAt,
        isActive: schema.vendorVouchers.isActive,
      })
      .from(schema.cartVendorVouchers)
      .innerJoin(
        schema.vendorVouchers,
        eq(schema.cartVendorVouchers.vendorVoucherId, schema.vendorVouchers.id),
      )
      .where(
        and(eq(schema.cartVendorVouchers.cartId, cartId), isNull(schema.vendorVouchers.deletedAt)),
      );

    const map = new Map<string, AppliedVendorVoucherRecord>();
    for (const r of rows) {
      map.set(r.vendorId, r);
    }
    return map;
  }

  /** Lấy thông tin Voucher Sàn đang áp dụng trong giỏ */
  async findAppliedPlatformVoucher(
    tx: Tx,
    platformVoucherId: string | null,
  ): Promise<AppliedPlatformVoucherRecord | null> {
    if (!platformVoucherId) return null;
    const [v] = await tx
      .select({
        id: schema.platformVouchers.id,
        code: schema.platformVouchers.code,
        title: schema.platformVouchers.title,
        voucherScope: schema.platformVouchers.voucherScope,
        discountType: schema.platformVouchers.discountType,
        discountValue: schema.platformVouchers.discountValue,
        minOrderValueMinor: schema.platformVouchers.minOrderValueMinor,
        maxDiscountMinor: schema.platformVouchers.maxDiscountMinor,
        usageLimit: schema.platformVouchers.usageLimit,
        usedCount: schema.platformVouchers.usedCount,
        startsAt: schema.platformVouchers.startsAt,
        expiresAt: schema.platformVouchers.expiresAt,
        isActive: schema.platformVouchers.isActive,
      })
      .from(schema.platformVouchers)
      .where(
        and(
          eq(schema.platformVouchers.id, platformVoucherId),
          isNull(schema.platformVouchers.deletedAt),
        ),
      )
      .limit(1);
    return v ?? null;
  }

  /** Lấy địa chỉ giao hàng đang gắn với giỏ hàng */
  async findSelectedAddress(
    tx: Tx,
    addressId: string | null,
  ): Promise<SelectedDeliveryAddressRecord | null> {
    if (!addressId) return null;
    const [addr] = await tx
      .select({
        id: schema.userAddresses.id,
        recipientName: schema.userAddresses.recipientName,
        recipientPhone: schema.userAddresses.recipientPhone,
        provinceId: schema.userAddresses.provinceId,
        provinceName: schema.userAddresses.provinceName,
        districtName: schema.userAddresses.districtName,
        wardName: schema.userAddresses.wardName,
        streetAddress: schema.userAddresses.streetAddress,
        regionId: schema.provinces.regionId,
      })
      .from(schema.userAddresses)
      .leftJoin(schema.provinces, eq(schema.userAddresses.provinceId, schema.provinces.id))
      .where(and(eq(schema.userAddresses.id, addressId), isNull(schema.userAddresses.deletedAt)))
      .limit(1);
    return addr ?? null;
  }

  /** Lấy danh sách mã ưu đãi toàn sàn khả dụng (ẩn voucher hoàn tiền RFD-... của người khác) */
  async findAvailablePlatformVouchers(tx: Tx, userId?: string): Promise<schema.PlatformVoucher[]> {
    const now = new Date();
    const refundOwnershipFilter =
      userId !== undefined
        ? notExists(
            tx
              .select({ one: sql`1` })
              .from(schema.refunds)
              .where(
                and(
                  eq(schema.refunds.voucherId, schema.platformVouchers.id),
                  ne(schema.refunds.buyerId, userId),
                ),
              ),
          )
        : notExists(
            tx
              .select({ one: sql`1` })
              .from(schema.refunds)
              .where(eq(schema.refunds.voucherId, schema.platformVouchers.id)),
          );

    return tx
      .select()
      .from(schema.platformVouchers)
      .where(
        and(
          eq(schema.platformVouchers.isActive, true),
          isNull(schema.platformVouchers.deletedAt),
          sql`${schema.platformVouchers.startsAt} <= ${now}`,
          sql`${schema.platformVouchers.expiresAt} > ${now}`,
          or(
            isNull(schema.platformVouchers.usageLimit),
            sql`${schema.platformVouchers.usedCount} < ${schema.platformVouchers.usageLimit}`,
          ),
          refundOwnershipFilter,
        ),
      )
      .orderBy(asc(schema.platformVouchers.minOrderValueMinor));
  }

  /** Lấy danh sách mã ưu đãi khả dụng của một Hợp tác xã/Shop */
  async findAvailableVendorVouchers(tx: Tx, vendorId: string): Promise<schema.VendorVoucher[]> {
    const now = new Date();
    return tx
      .select()
      .from(schema.vendorVouchers)
      .where(
        and(
          eq(schema.vendorVouchers.vendorId, vendorId),
          eq(schema.vendorVouchers.isActive, true),
          isNull(schema.vendorVouchers.deletedAt),
          sql`${schema.vendorVouchers.startsAt} <= ${now}`,
          sql`${schema.vendorVouchers.expiresAt} > ${now}`,
        ),
      )
      .orderBy(asc(schema.vendorVouchers.minOrderValueMinor));
  }
}
