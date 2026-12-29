import { randomInt } from 'node:crypto';

import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { and, asc, desc, eq, inArray, isNull, sql } from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';

import type { ClientInfo } from '@/common/types/index.js';
import { AppConfig } from '@/config/index.js';
import * as schema from '@/core/database/schema/index.js';
import { TransactionManager } from '@/core/database/transaction.manager.js';
import {
  CartFinancialCalculator,
  CartRepository,
  codBlockReason,
  codRefusalWindowStart,
} from '@/modules/cart/index.js';
import {
  BUYER_CANCEL_REQUEST_PREFIX,
  enqueueOrderCancelledEmail,
} from '@/modules/logistics/index.js';
import {
  checkRefundRequestable,
  FinancialLedgerService,
  PaymentGatewayRegistry,
  type PaymentNextAction,
  refundRequestDeadline,
  settleCancelRefund,
} from '@/modules/payments/index.js';
import { insertVendorNotification } from '@/modules/user-profile/index.js';

import { commissionBpsFor, DEFAULT_COMMISSION_BPS, packageCommission } from './commission.js';
import type {
  CancelOrderDto,
  OrderDetailResponseDto,
  OrderListItemResponseDto,
  OrderStatementDisputeResponseDto,
  PlaceOrderDto,
  SwitchPaymentMethodDto,
} from './dto/index.js';
import { OutboxWorkerService } from './outbox-worker.service.js';
import { PaymentWebhookService } from './payment-webhook.service.js';

const STOCK_RESERVATION_TTL_MS = 15 * 60 * 1000; // 15 phút

function generateOrderCode(): string {
  const datePart = new Date().toISOString().slice(0, 10).replace(/-/g, '');
  const randomSuffix = randomInt(100000, 999999);
  return `OCOP-${datePart}-${String(randomSuffix)}`;
}

/**
 * Sinh mã số nguyên 9 chữ số duy nhất (nằm trong giới hạn an toàn của PayOS orderCode <= 9007199254740991)
 */
function generateNumericCode(): number {
  const timeSuffix = Date.now() % 1_000_000;
  const randPrefix = randomInt(100, 999);
  return Number(`${String(randPrefix)}${String(timeSuffix).padStart(6, '0')}`);
}

@Injectable()
export class CheckoutService {
  private readonly logger = new Logger(CheckoutService.name);

  constructor(
    @Inject(TransactionManager) private readonly txManager: TransactionManager,
    @Inject(CartRepository) private readonly cartRepo: CartRepository,
    @Inject(PaymentGatewayRegistry)
    private readonly gatewayRegistry: PaymentGatewayRegistry,
    @Inject(FinancialLedgerService)
    private readonly ledgerService: FinancialLedgerService,
    @Inject(PaymentWebhookService)
    private readonly webhookService: PaymentWebhookService,
    @Inject(OutboxWorkerService)
    private readonly outboxWorker: OutboxWorkerService,
    @Inject(AppConfig) private readonly config: AppConfig,
  ) {}

  /**
   * Đặt hàng nguyên tử (Atomic Transaction):
   * 1. Kiểm tra Idempotency theo (buyerId, idempotencyKey).
   * 2. Đọc giỏ hàng, kiểm tra địa chỉ nhận hàng & tính toán lại toàn bộ báo giá.
   * 3. Khóa bi quan FOR UPDATE trên product_variants theo thứ tự variantId ASC.
   * 4. Trừ tồn kho vật lý + tạo bản ghi giữ kho stock_reservations (15 phút).
   * 5. Khóa & cộng usedCount cho Voucher HTX và Voucher Sàn.
   * 6. Chụp snapshot Chứng nhận OCOP (sao OCOP + số quyết định) vào order_items.
   * 7. Tạo orders, sub_orders (tách theo từng HTX), order_items, payments, order_state_history, outbox_events.
   * 8. Khởi tạo mã VietQR / Link thanh toán qua cổng tương ứng (PayOS...).
   */
  async placeOrder(
    userId: string,
    dto: PlaceOrderDto,
    clientInfo?: ClientInfo,
  ): Promise<OrderDetailResponseDto> {
    // 1. Kiểm tra nhanh Idempotency nếu đơn đã được tạo trước đó
    const existingOrderCode = await this.txManager.runAsAdmin(
      'checkout-idempotency-check',
      async (tx) => {
        const [existing] = await tx
          .select({ orderCode: schema.orders.orderCode })
          .from(schema.orders)
          .where(
            and(
              eq(schema.orders.buyerId, userId),
              eq(schema.orders.idempotencyKey, dto.idempotencyKey),
            ),
          )
          .limit(1);

        return existing?.orderCode ?? null;
      },
    );

    if (existingOrderCode) {
      return this.getOrderDetail(userId, existingOrderCode);
    }

    // 2. Thực thi Transaction đặt hàng nguyên tử
    const createdMeta = await this.txManager.runAsAdmin(
      'checkout-atomic-place-order',
      async (tx) => {
        // Kiểm tra lại Idempotency bên trong Transaction
        const [doubleCheck] = await tx
          .select({ orderCode: schema.orders.orderCode })
          .from(schema.orders)
          .where(
            and(
              eq(schema.orders.buyerId, userId),
              eq(schema.orders.idempotencyKey, dto.idempotencyKey),
            ),
          )
          .limit(1);

        if (doubleCheck) {
          return { alreadyExisted: true as const, orderCode: doubleCheck.orderCode };
        }

        const [buyer] = await tx
          .select({
            id: schema.users.id,
            email: schema.users.email,
            fullName: schema.users.fullName,
            phoneNumber: schema.users.phoneNumber,
          })
          .from(schema.users)
          .where(eq(schema.users.id, userId))
          .limit(1);

        if (!buyer) {
          throw new NotFoundException('Không tìm thấy tài khoản người mua.');
        }

        const cart = await this.cartRepo.findCartByUserId(tx, userId);
        if (!cart) {
          throw new BadRequestException('Giỏ hàng của bạn đang trống.');
        }

        const targetAddressId = dto.addressId ?? cart.selectedAddressId;
        if (!targetAddressId) {
          throw new BadRequestException('Vui lòng chọn địa chỉ giao hàng trước khi đặt hàng.');
        }

        // Xác thực địa chỉ nhận hàng thuộc về chính userId
        const [addressRow] = await tx
          .select({
            id: schema.userAddresses.id,
            userId: schema.userAddresses.userId,
            recipientName: schema.userAddresses.recipientName,
            recipientPhone: schema.userAddresses.recipientPhone,
            provinceId: schema.userAddresses.provinceId,
            provinceCode: schema.provinces.code,
            provinceName: schema.userAddresses.provinceName,
            districtName: schema.userAddresses.districtName,
            wardName: schema.userAddresses.wardName,
            streetAddress: schema.userAddresses.streetAddress,
            regionId: schema.provinces.regionId,
          })
          .from(schema.userAddresses)
          .innerJoin(schema.provinces, eq(schema.userAddresses.provinceId, schema.provinces.id))
          .where(
            and(
              eq(schema.userAddresses.id, targetAddressId),
              eq(schema.userAddresses.userId, userId),
              isNull(schema.userAddresses.deletedAt),
            ),
          )
          .limit(1);

        if (!addressRow) {
          throw new NotFoundException('Địa chỉ giao hàng không tồn tại hoặc không hợp lệ.');
        }

        const cartItemsRaw = await this.cartRepo.findCartItemsWithDetails(tx, cart.id);
        const selectedRawItems = cartItemsRaw.filter((i) => i.isSelected);
        if (selectedRawItems.length === 0) {
          throw new BadRequestException(
            'Vui lòng chọn ít nhất một sản phẩm trong giỏ hàng để thanh toán.',
          );
        }

        // 3. Khóa bi quan FOR UPDATE các biến thể sản phẩm theo thứ tự variantId ASC (Tránh Deadlock)
        const sortedVariantIds = [...new Set(selectedRawItems.map((i) => i.variantId))].sort(
          (a, b) => a.localeCompare(b),
        );

        const lockedVariants = await tx
          .select({
            id: schema.productVariants.id,
            name: schema.productVariants.name,
            stockQuantity: schema.productVariants.stockQuantity,
            isActive: schema.productVariants.isActive,
            deletedAt: schema.productVariants.deletedAt,
          })
          .from(schema.productVariants)
          .where(inArray(schema.productVariants.id, sortedVariantIds))
          .orderBy(asc(schema.productVariants.id))
          .for('update');

        const lockedVariantMap = new Map(lockedVariants.map((v) => [v.id, v]));

        for (const item of selectedRawItems) {
          const lockedVar = lockedVariantMap.get(item.variantId);
          if (!lockedVar || !lockedVar.isActive || lockedVar.deletedAt !== null) {
            throw new ConflictException(
              `Sản phẩm "${item.productName} (${item.variantName})" hiện đã ngừng kinh doanh.`,
            );
          }
          if (lockedVar.stockQuantity < item.quantity) {
            throw new ConflictException(
              `Sản phẩm "${item.productName} (${item.variantName})" chỉ còn ${String(lockedVar.stockQuantity)} sản phẩm trong kho (bạn đang chọn ${String(item.quantity)}).`,
            );
          }
        }

        // 4. Tính toán báo giá chính xác từ CartFinancialCalculator
        const vendorVouchersMap = await this.cartRepo.findAppliedVendorVouchers(tx, cart.id);
        const platformVoucher = await this.cartRepo.findAppliedPlatformVoucher(
          tx,
          cart.appliedPlatformVoucherId,
        );

        const buyerCodBlockReason =
          dto.paymentMethod === 'COD'
            ? codBlockReason(
                await this.cartRepo.countCustomerFaultRtos(
                  tx,
                  userId,
                  codRefusalWindowStart(new Date()),
                ),
              )
            : null;

        const calculated = CartFinancialCalculator.calculate({
          items: selectedRawItems,
          buyerCodBlockReason,
          vendorVouchersMap,
          platformVoucher,
          deliveryAddress: {
            id: addressRow.id,
            recipientName: addressRow.recipientName,
            recipientPhone: addressRow.recipientPhone,
            provinceId: addressRow.provinceId,
            provinceName: addressRow.provinceName,
            districtName: addressRow.districtName,
            wardName: addressRow.wardName,
            streetAddress: addressRow.streetAddress,
            regionId: addressRow.regionId,
          },
        });

        if (!calculated.summary.canCheckout || calculated.vendorGroups.length === 0) {
          throw new ConflictException(
            'Một số sản phẩm trong giỏ hàng không đủ điều kiện thanh toán. Vui lòng kiểm tra lại giỏ hàng.',
          );
        }

        const isCod = dto.paymentMethod === 'COD';
        if (isCod && !calculated.summary.isCodEligible) {
          throw new BadRequestException(
            calculated.summary.codIneligibilityReason ??
              'Đơn hàng không đủ điều kiện thanh toán khi nhận hàng (COD). Vui lòng chọn thanh toán trực tuyến.',
          );
        }

        // 5. Khóa & kiểm tra lượt dùng Voucher HTX và Voucher Sàn
        for (const group of calculated.vendorGroups) {
          const appliedVendorVoucher = group.subOrderQuote.appliedVendorVoucher;
          if (appliedVendorVoucher) {
            const [lockedVv] = await tx
              .select()
              .from(schema.vendorVouchers)
              .where(eq(schema.vendorVouchers.id, appliedVendorVoucher.id))
              .limit(1)
              .for('update');

            if (
              !lockedVv ||
              !lockedVv.isActive ||
              (lockedVv.usageLimit !== null && lockedVv.usedCount >= lockedVv.usageLimit)
            ) {
              throw new ConflictException(
                `Mã giảm giá "${appliedVendorVoucher.code}" của HTX ${group.vendor.name} đã hết lượt sử dụng.`,
              );
            }

            await tx
              .update(schema.vendorVouchers)
              .set({
                usedCount: sql`${schema.vendorVouchers.usedCount} + 1`,
                updatedAt: new Date(),
              })
              .where(eq(schema.vendorVouchers.id, lockedVv.id));
          }
        }

        const appliedPlatformVoucher = calculated.summary.appliedPlatformVoucher;
        if (appliedPlatformVoucher) {
          const [lockedPv] = await tx
            .select()
            .from(schema.platformVouchers)
            .where(eq(schema.platformVouchers.id, appliedPlatformVoucher.id))
            .limit(1)
            .for('update');

          if (
            !lockedPv ||
            !lockedPv.isActive ||
            (lockedPv.usageLimit !== null && lockedPv.usedCount >= lockedPv.usageLimit)
          ) {
            throw new ConflictException(
              `Mã ưu đãi toàn sàn "${appliedPlatformVoucher.code}" đã hết lượt sử dụng.`,
            );
          }

          const [refundOwner] = await tx
            .select({ buyerId: schema.refunds.buyerId })
            .from(schema.refunds)
            .where(eq(schema.refunds.voucherId, lockedPv.id))
            .limit(1);

          if (refundOwner && refundOwner.buyerId !== userId) {
            throw new BadRequestException(
              `Mã voucher hoàn tiền "${appliedPlatformVoucher.code}" chỉ áp dụng cho tài khoản chủ đơn hàng.`,
            );
          }

          await tx
            .update(schema.platformVouchers)
            .set({
              usedCount: sql`${schema.platformVouchers.usedCount} + 1`,
              updatedAt: new Date(),
            })
            .where(eq(schema.platformVouchers.id, lockedPv.id));
        }

        // 6. Trừ tồn kho vật lý trên product_variants ngay trong Transaction
        const now = new Date();
        for (const item of selectedRawItems) {
          await tx
            .update(schema.productVariants)
            .set({
              stockQuantity: sql`${schema.productVariants.stockQuantity} - ${item.quantity}`,
              updatedAt: now,
            })
            .where(eq(schema.productVariants.id, item.variantId));
        }

        // 7. Lấy thông tin Chứng nhận OCOP hiện hành của các sản phẩm để đóng băng vào order_items
        const productIds = [...new Set(selectedRawItems.map((i) => i.productId))];
        const certifications =
          productIds.length > 0
            ? await tx
                .select({
                  productId: schema.productCertifications.productId,
                  starRating: schema.productCertifications.starRating,
                  certificateNumber: schema.productCertifications.certificateNumber,
                })
                .from(schema.productCertifications)
                .where(
                  and(
                    inArray(schema.productCertifications.productId, productIds),
                    eq(schema.productCertifications.isCurrent, true),
                    eq(schema.productCertifications.status, 'VERIFIED'),
                    isNull(schema.productCertifications.deletedAt),
                  ),
                )
            : [];

        const certByProductId = new Map(certifications.map((c) => [c.productId, c]));

        // Tỷ lệ hoa hồng theo ngành hàng (DR-0066), chốt vào đơn con lúc đặt
        const parentCategories = alias(schema.categories, 'parent_categories');
        const productCategories =
          productIds.length > 0
            ? await tx
                .select({
                  productId: schema.products.id,
                  slug: schema.categories.slug,
                  parentSlug: parentCategories.slug,
                })
                .from(schema.products)
                .leftJoin(schema.categories, eq(schema.categories.id, schema.products.categoryId))
                .leftJoin(parentCategories, eq(parentCategories.id, schema.categories.parentId))
                .where(inArray(schema.products.id, productIds))
            : [];
        const commissionBpsByProductId = new Map(
          productCategories.map((c) => [c.productId, commissionBpsFor(c.slug, c.parentSlug)]),
        );

        // 8. Tạo bản ghi Đơn hàng tổng (orders)
        const orderCode = generateOrderCode();
        const numericOrderCode = generateNumericCode();
        const numericPaymentCode = generateNumericCode();
        const expiresAt = new Date(now.getTime() + STOCK_RESERVATION_TTL_MS);

        const fullAddressText = addressRow.districtName
          ? `${addressRow.streetAddress}, ${addressRow.wardName}, ${addressRow.districtName}, ${addressRow.provinceName}`
          : `${addressRow.streetAddress}, ${addressRow.wardName}, ${addressRow.provinceName}`;

        const deliveryAddressSnapshot: schema.OrderDeliveryAddressSnapshot = {
          addressId: addressRow.id,
          recipientName: addressRow.recipientName,
          recipientPhone: addressRow.recipientPhone,
          addressLine: addressRow.streetAddress,
          wardCode: 'VN-WARD',
          wardName: addressRow.wardName,
          districtName: addressRow.districtName,
          provinceCode: addressRow.provinceCode,
          provinceName: addressRow.provinceName,
          fullAddressText,
        };

        const [insertedOrder] = await tx
          .insert(schema.orders)
          .values({
            orderCode,
            numericOrderCode,
            buyerId: userId,
            cartId: cart.id,
            idempotencyKey: dto.idempotencyKey,
            status: isCod ? 'PROCESSING' : 'PENDING_PAYMENT',
            selectedPaymentMethod: dto.paymentMethod,
            merchandiseSubtotalMinor: calculated.summary.rawMerchandiseSubtotalMinor,
            shippingTotalMinor: calculated.summary.totalShippingFeeMinor,
            vendorDiscountTotalMinor: calculated.summary.totalVendorDiscountMinor,
            platformDiscountTotalMinor: calculated.summary.totalPlatformDiscountMinor,
            shippingDiscountTotalMinor: calculated.summary.totalShippingDiscountMinor,
            totalDiscountMinor: calculated.summary.totalDiscountMinor,
            grandTotalMinor: calculated.summary.totalPayableMinor,
            currency: 'VND',
            appliedPlatformVoucherId: appliedPlatformVoucher?.id ?? null,
            appliedPlatformVoucherCodeSnapshot: appliedPlatformVoucher?.code ?? null,
            deliveryAddressSnapshot,
            buyerNote: dto.buyerNote ?? null,
            expiresAt,
          })
          .returning();

        if (!insertedOrder) {
          throw new Error('Không thể khởi tạo đơn hàng tổng.');
        }

        // 9. Tách Đơn hàng con (sub_orders) theo từng Hợp tác xã, lưu order_items & stock_reservations
        const gatewayItems: { name: string; quantity: number; priceMinor: number }[] = [];

        for (let idx = 0; idx < calculated.vendorGroups.length; idx++) {
          const group = calculated.vendorGroups[idx];
          if (!group) continue;

          const packageIndex = idx + 1;
          const subOrderCode = `${orderCode}-P${String(packageIndex)}`;
          const q = group.subOrderQuote;

          const { rateBps: commissionRateBps, amountMinor: commissionAmountMinor } =
            packageCommission(
              group.items
                .filter((item) => item.isSelected)
                .map((item) => ({
                  lineTotalMinor: item.lineTotalMinor,
                  rateBps: commissionBpsByProductId.get(item.productId) ?? DEFAULT_COMMISSION_BPS,
                })),
              q.subOrderValueAfterVendorVoucherMinor,
            );
          const vendorNetEarningMinor = Math.max(
            0,
            q.subOrderValueAfterVendorVoucherMinor - commissionAmountMinor,
          );

          const [insertedSubOrder] = await tx
            .insert(schema.subOrders)
            .values({
              subOrderCode,
              orderId: insertedOrder.id,
              vendorId: group.vendor.id,
              buyerId: userId,
              packageIndex,
              status: isCod ? 'AWAITING_CONFIRMATION' : 'PENDING_PAYMENT',
              escrowStatus: 'HOLDING',
              payoutStatus: 'HOLDING',
              rawSubtotalMinor: q.rawSubtotalMinor,
              vendorVoucherId: q.appliedVendorVoucher?.id ?? null,
              vendorVoucherCodeSnapshot: q.appliedVendorVoucher?.code ?? null,
              vendorDiscountMinor: q.appliedVendorVoucher?.discountAmountMinor ?? 0,
              subOrderValueMinor: q.subOrderValueAfterVendorVoucherMinor,
              platformDiscountAllocatedMinor: q.allocatedPlatformDiscountMinor,
              shippingFeeMinor: q.estimatedShippingFeeMinor,
              shippingDiscountAllocatedMinor: q.allocatedShippingDiscountMinor,
              payableMinor: q.subOrderPayableMinor,
              commissionRateBps,
              commissionAmountMinor,
              vendorNetEarningMinor,
              totalWeightGrams: q.totalWeightGrams,
            })
            .returning();

          if (!insertedSubOrder) {
            throw new Error(`Không thể khởi tạo đơn hàng con ${subOrderCode}.`);
          }

          // A prepaid order reaches the shop when its payment arrives (webhook).
          if (isCod) {
            await insertVendorNotification(tx, group.vendor.id, {
              event: 'NEW_ORDER',
              subOrderCode,
              isCod: true,
            });
          }

          const trackingCode = `GHTK-OCOP-${orderCode.replace(/^OCOP-/, '')}-${String(packageIndex).padStart(2, '0')}`;
          await tx.insert(schema.shipments).values({
            subOrderId: insertedSubOrder.id,
            orderId: insertedOrder.id,
            vendorId: group.vendor.id,
            carrierCode: 'GHTK',
            trackingCode,
            shippingStatus: 'READY_TO_PICK',
            codStatus: 'UNCOLLECTED',
            codAmountMinor: isCod ? q.subOrderPayableMinor : 0,
            shippingFeeMinor: q.estimatedShippingFeeMinor,
            weightGrams: q.totalWeightGrams,
            senderAddressSnapshot: {
              name: group.vendor.name,
              phone: '19001000',
              addressLine: group.vendor.provinceName ?? 'Việt Nam',
              wardName: 'Trung tâm',
              provinceName: group.vendor.provinceName ?? 'Việt Nam',
              fullAddressText: `Kho HTX ${group.vendor.name}, ${group.vendor.provinceName ?? 'Việt Nam'}`,
            },
            recipientAddressSnapshot: {
              name: deliveryAddressSnapshot.recipientName,
              phone: deliveryAddressSnapshot.recipientPhone,
              addressLine: deliveryAddressSnapshot.addressLine,
              wardName: deliveryAddressSnapshot.wardName,
              districtName: deliveryAddressSnapshot.districtName ?? null,
              provinceName: deliveryAddressSnapshot.provinceName,
              fullAddressText: deliveryAddressSnapshot.fullAddressText,
            },
          });

          for (const item of group.items) {
            if (!item.isSelected) continue;
            const cert = certByProductId.get(item.productId);

            await tx.insert(schema.orderItems).values({
              orderId: insertedOrder.id,
              subOrderId: insertedSubOrder.id,
              vendorId: group.vendor.id,
              buyerId: userId,
              productId: item.productId,
              variantId: item.variantId,
              productNameSnapshot: item.productName,
              productSlugSnapshot: item.productSlug,
              variantNameSnapshot: item.variantName,
              skuSnapshot: item.sku,
              unitLabelSnapshot: item.unitLabel,
              thumbnailUrlSnapshot: item.thumbnailUrl,
              ocopStarRatingSnapshot: cert?.starRating ?? null,
              ocopCertificateNoSnapshot: cert?.certificateNumber ?? null,
              weightGramsSnapshot: item.weightGrams,
              unitPriceMinor: item.unitPriceMinor,
              originalUnitPriceMinor: item.originalUnitPriceMinor,
              isFlashSaleApplied: item.isFlashSaleApplied,
              quantity: item.quantity,
              lineTotalMinor: item.lineTotalMinor,
            });

            await tx.insert(schema.stockReservations).values({
              orderId: insertedOrder.id,
              subOrderId: insertedSubOrder.id,
              vendorId: group.vendor.id,
              buyerId: userId,
              variantId: item.variantId,
              quantity: item.quantity,
              status: 'ACTIVE',
              expiresAt,
            });

            gatewayItems.push({
              name: `${item.productName} (${item.variantName})`,
              quantity: item.quantity,
              priceMinor: item.unitPriceMinor,
            });
          }
        }

        // 10. Tạo bản ghi Giao dịch thanh toán (payments) nếu thanh toán online
        let insertedPaymentId: string | null = null;
        let finalNumericPaymentCode = 0;

        if (!isCod) {
          const adapter = this.gatewayRegistry.getAdapterByMethod(dto.paymentMethod);
          const [insertedPayment] = await tx
            .insert(schema.payments)
            .values({
              orderId: insertedOrder.id,
              buyerId: userId,
              numericPaymentCode,
              method: dto.paymentMethod,
              provider: adapter.providerCode,
              amountMinor: insertedOrder.grandTotalMinor,
              currency: 'VND',
              status: 'PENDING',
              expiresAt,
            })
            .returning();

          if (!insertedPayment) {
            throw new Error('Không thể khởi tạo giao dịch thanh toán.');
          }

          insertedPaymentId = insertedPayment.id;
          finalNumericPaymentCode = insertedPayment.numericPaymentCode;
        }

        // 11. Ghi lịch sử trạng thái & Outbox Email xác nhận đặt hàng
        await tx.insert(schema.orderStateHistory).values({
          orderId: insertedOrder.id,
          buyerId: userId,
          entityType: 'MASTER_ORDER',
          fromStatus: null,
          toStatus: isCod ? 'PROCESSING' : 'PENDING_PAYMENT',
          actorType: 'BUYER',
          actorId: userId,
          ipAddress: clientInfo?.ipAddress ?? null,
          userAgent: clientInfo?.userAgent ?? null,
          reason: isCod
            ? `Khách hàng đặt đơn hàng COD (${String(calculated.vendorGroups.length)} kiện hàng HTX), chuyển trạng thái xử lý đơn`
            : `Khách hàng đặt đơn hàng mới (${String(calculated.vendorGroups.length)} kiện hàng HTX), giữ kho 15 phút`,
        });

        await tx.insert(schema.outboxEvents).values({
          eventType: 'ORDER_PLACED_BUYER_EMAIL',
          aggregateType: 'ORDER',
          aggregateId: insertedOrder.id,
          dedupeKey: `OUTBOX:ORDER_PLACED_EMAIL:${insertedOrder.id}`,
          payload: {
            buyerEmail: buyer.email,
            buyerName: buyer.fullName,
            orderCode: insertedOrder.orderCode,
            grandTotalMinor: insertedOrder.grandTotalMinor,
            paymentMethod: dto.paymentMethod,
            subOrderCount: calculated.vendorGroups.length,
          },
        });

        // 12. Xóa các sản phẩm đã đặt khỏi giỏ hàng & gỡ các voucher đã dùng
        const checkedOutCartItemIds = selectedRawItems.map((i) => i.itemId);
        if (checkedOutCartItemIds.length > 0) {
          await tx
            .delete(schema.cartItems)
            .where(inArray(schema.cartItems.id, checkedOutCartItemIds));
        }

        const checkedOutVendorIds = calculated.vendorGroups.map((g) => g.vendor.id);
        if (checkedOutVendorIds.length > 0) {
          await tx
            .delete(schema.cartVendorVouchers)
            .where(
              and(
                eq(schema.cartVendorVouchers.cartId, cart.id),
                inArray(schema.cartVendorVouchers.vendorId, checkedOutVendorIds),
              ),
            );
        }

        if (appliedPlatformVoucher) {
          await tx
            .update(schema.carts)
            .set({ appliedPlatformVoucherId: null, updatedAt: now })
            .where(eq(schema.carts.id, cart.id));
        }

        return {
          alreadyExisted: false as const,
          orderId: insertedOrder.id,
          orderCode: insertedOrder.orderCode,
          isCod,
          paymentId: insertedPaymentId,
          numericPaymentCode: finalNumericPaymentCode,
          amountMinor: insertedOrder.grandTotalMinor,
          paymentMethod: dto.paymentMethod,
          expiresAt,
          buyer: {
            id: buyer.id,
            fullName: addressRow.recipientName,
            phone: addressRow.recipientPhone,
            email: buyer.email,
          },
          gatewayItems,
        };
      },
    );

    if (createdMeta.alreadyExisted || createdMeta.isCod || !createdMeta.paymentId) {
      return this.getOrderDetail(userId, createdMeta.orderCode);
    }

    const paymentId = createdMeta.paymentId;

    // 3. Gọi Cổng thanh toán (PayOS / VNPay / MoMo API) tạo mã QR EMVCo động / Link thanh toán
    const adapter = this.gatewayRegistry.getAdapterByMethod(createdMeta.paymentMethod);
    const returnUrl = `${this.config.webOrigin}/orders/${createdMeta.orderCode}`;
    const cancelUrl = `${this.config.webOrigin}/orders/${createdMeta.orderCode}`;
    const webhookUrl = this.config.paymentWebhookUrl(adapter.providerCode);

    try {
      const gatewayResult = await adapter.createPaymentIntent({
        orderId: createdMeta.orderId,
        orderCode: createdMeta.orderCode,
        paymentId,
        numericPaymentCode: createdMeta.numericPaymentCode,
        amountMinor: createdMeta.amountMinor,
        currency: 'VND',
        method: createdMeta.paymentMethod,
        buyer: createdMeta.buyer,
        items: createdMeta.gatewayItems,
        returnUrl,
        cancelUrl,
        webhookUrl,
        ipAddress: clientInfo?.ipAddress ?? '127.0.0.1',
        expiresAt: createdMeta.expiresAt,
      });

      await this.txManager.runAsAdmin('checkout-save-payment-intent', async (tx) => {
        await tx
          .update(schema.payments)
          .set({
            providerTxnId: gatewayResult.providerTxnId,
            qrPayload: gatewayResult.qrPayload,
            qrImageUrl: gatewayResult.qrImageUrl,
            redirectUrl: gatewayResult.redirectUrl,
            bankTransferSnapshot: gatewayResult.bankTransferSnapshot,
            rawInitResponse: gatewayResult.rawInitResponse,
            updatedAt: new Date(),
          })
          .where(eq(schema.payments.id, paymentId));
      });
    } catch (gatewayErr) {
      const errMsg = gatewayErr instanceof Error ? gatewayErr.message : String(gatewayErr);
      this.logger.error(
        `Failed to create payment intent with gateway ${adapter.providerCode} for order ${createdMeta.orderCode}: ${errMsg}`,
      );

      await this.txManager.runAsAdmin('checkout-save-payment-intent-error', async (tx) => {
        await tx
          .update(schema.payments)
          .set({
            rawInitResponse: {
              error: errMsg,
            },
            updatedAt: new Date(),
          })
          .where(eq(schema.payments.id, paymentId));
      });
    }

    await this.outboxWorker.notifyImmediateWakeup();

    return this.getOrderDetail(userId, createdMeta.orderCode);
  }

  /**
   * Lấy chi tiết đơn hàng đầy đủ kèm danh sách kiện hàng HTX, mã QR đang hoạt động và lịch sử trạng thái.
   */
  async getOrderDetail(userId: string, orderCode: string): Promise<OrderDetailResponseDto> {
    return this.txManager.runAsAdmin('checkout-get-order-detail', async (tx) => {
      const [order] = await tx
        .select()
        .from(schema.orders)
        .where(eq(schema.orders.orderCode, orderCode))
        .limit(1);

      if (!order) {
        throw new NotFoundException(`Không tìm thấy đơn hàng #${orderCode}.`);
      }

      if (order.buyerId !== userId) {
        throw new ForbiddenException('Bạn không có quyền truy cập đơn hàng này.');
      }

      const subOrdersRows = await tx
        .select({
          subOrder: schema.subOrders,
          vendorName: schema.vendors.name,
          vendorSlug: schema.vendors.slug,
        })
        .from(schema.subOrders)
        .innerJoin(schema.vendors, eq(schema.subOrders.vendorId, schema.vendors.id))
        .where(eq(schema.subOrders.orderId, order.id))
        .orderBy(asc(schema.subOrders.packageIndex));

      const itemsRows = await tx
        .select()
        .from(schema.orderItems)
        .where(eq(schema.orderItems.orderId, order.id))
        .orderBy(asc(schema.orderItems.createdAt));

      const productIds = Array.from(new Set(itemsRows.map((i) => i.productId)));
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
                  eq(schema.productReviews.userId, userId),
                  inArray(schema.productReviews.productId, productIds),
                  isNull(schema.productReviews.deletedAt),
                ),
              )
          : [];
      const reviewedProductMap = new Map(userReviews.map((r) => [r.productId, r]));

      const itemsBySubOrderId = new Map<string, schema.OrderItem[]>();
      for (const item of itemsRows) {
        const list = itemsBySubOrderId.get(item.subOrderId) ?? [];
        list.push(item);
        itemsBySubOrderId.set(item.subOrderId, list);
      }

      const [latestPayment] = await tx
        .select()
        .from(schema.payments)
        .where(eq(schema.payments.orderId, order.id))
        .orderBy(desc(schema.payments.createdAt))
        .limit(1);

      const shipmentRows = await tx
        .select()
        .from(schema.shipments)
        .where(
          and(eq(schema.shipments.orderId, order.id), eq(schema.shipments.direction, 'FORWARD')),
        );
      const shipmentBySubOrderId = new Map(shipmentRows.map((s) => [s.subOrderId, s]));

      const historyRows = await tx
        .select()
        .from(schema.orderStateHistory)
        .where(eq(schema.orderStateHistory.orderId, order.id))
        .orderBy(asc(schema.orderStateHistory.createdAt));

      let nextAction: PaymentNextAction | null = null;
      if (latestPayment?.status === 'PENDING') {
        if (
          latestPayment.qrPayload &&
          latestPayment.qrImageUrl &&
          latestPayment.bankTransferSnapshot
        ) {
          nextAction = {
            type: 'QR_CODE',
            qrPayload: latestPayment.qrPayload,
            qrImageUrl: latestPayment.qrImageUrl,
            bankName: latestPayment.bankTransferSnapshot.bankName,
            accountNumber: latestPayment.bankTransferSnapshot.accountNumber,
            accountHolderName: latestPayment.bankTransferSnapshot.accountHolderName,
            transferContent: latestPayment.bankTransferSnapshot.transferContent,
            amountMinor: latestPayment.amountMinor,
            expiresAt: latestPayment.expiresAt.toISOString(),
            checkoutUrl: latestPayment.redirectUrl,
          };
        } else if (latestPayment.redirectUrl) {
          nextAction = {
            type: 'REDIRECT',
            redirectUrl: latestPayment.redirectUrl,
            expiresAt: latestPayment.expiresAt.toISOString(),
          };
        }
      }

      return {
        id: order.id,
        orderCode: order.orderCode,
        numericOrderCode: order.numericOrderCode,
        status: order.status,
        selectedPaymentMethod: order.selectedPaymentMethod,
        merchandiseSubtotalMinor: order.merchandiseSubtotalMinor,
        shippingTotalMinor: order.shippingTotalMinor,
        vendorDiscountTotalMinor: order.vendorDiscountTotalMinor,
        platformDiscountTotalMinor: order.platformDiscountTotalMinor,
        shippingDiscountTotalMinor: order.shippingDiscountTotalMinor,
        totalDiscountMinor: order.totalDiscountMinor,
        grandTotalMinor: order.grandTotalMinor,
        currency: order.currency,
        appliedPlatformVoucherCodeSnapshot: order.appliedPlatformVoucherCodeSnapshot,
        deliveryAddressSnapshot: order.deliveryAddressSnapshot,
        buyerNote: order.buyerNote,
        expiresAt: order.expiresAt.toISOString(),
        paidAt: order.paidAt ? order.paidAt.toISOString() : null,
        cancelledAt: order.cancelledAt ? order.cancelledAt.toISOString() : null,
        cancelReason: order.cancelReason,
        completedAt: order.completedAt ? order.completedAt.toISOString() : null,
        createdAt: order.createdAt.toISOString(),
        activePayment: latestPayment
          ? {
              id: latestPayment.id,
              numericPaymentCode: latestPayment.numericPaymentCode,
              method: latestPayment.method,
              provider: latestPayment.provider,
              amountMinor: latestPayment.amountMinor,
              currency: latestPayment.currency,
              status: latestPayment.status,
              providerTxnId: latestPayment.providerTxnId,
              expiresAt: latestPayment.expiresAt.toISOString(),
              paidAt: latestPayment.paidAt ? latestPayment.paidAt.toISOString() : null,
              nextAction,
              statementCounterparty: latestPayment.statementCounterparty ?? null,
            }
          : null,
        subOrders: subOrdersRows.map(({ subOrder, vendorName, vendorSlug }) => {
          const shipmentRow = shipmentBySubOrderId.get(subOrder.id);
          return {
            id: subOrder.id,
            subOrderCode: subOrder.subOrderCode,
            vendorId: subOrder.vendorId,
            vendorName,
            vendorSlug,
            packageIndex: subOrder.packageIndex,
            status: subOrder.status,
            escrowStatus: subOrder.escrowStatus,
            payoutStatus: subOrder.payoutStatus,
            refundRequestDeadlineAt:
              checkRefundRequestable(subOrder, new Date()) === null
                ? (refundRequestDeadline(subOrder)?.toISOString() ?? null)
                : null,
            shipment: shipmentRow
              ? {
                  id: shipmentRow.id,
                  carrierCode: shipmentRow.carrierCode,
                  trackingCode: shipmentRow.trackingCode,
                  shippingStatus: shipmentRow.shippingStatus,
                  codStatus: shipmentRow.codStatus,
                  codAmountMinor: shipmentRow.codAmountMinor,
                  deliveredAt: shipmentRow.deliveredAt
                    ? shipmentRow.deliveredAt.toISOString()
                    : null,
                  codCollectedAt: shipmentRow.codCollectedAt
                    ? shipmentRow.codCollectedAt.toISOString()
                    : null,
                }
              : null,
            rawSubtotalMinor: subOrder.rawSubtotalMinor,
            vendorVoucherCodeSnapshot: subOrder.vendorVoucherCodeSnapshot,
            vendorDiscountMinor: subOrder.vendorDiscountMinor,
            subOrderValueMinor: subOrder.subOrderValueMinor,
            platformDiscountAllocatedMinor: subOrder.platformDiscountAllocatedMinor,
            shippingFeeMinor: subOrder.shippingFeeMinor,
            shippingDiscountAllocatedMinor: subOrder.shippingDiscountAllocatedMinor,
            payableMinor: subOrder.payableMinor,
            commissionRateBps: subOrder.commissionRateBps,
            commissionAmountMinor: subOrder.commissionAmountMinor,
            vendorNetEarningMinor: subOrder.vendorNetEarningMinor,
            totalWeightGrams: subOrder.totalWeightGrams,
            confirmByAt: subOrder.confirmByAt ? subOrder.confirmByAt.toISOString() : null,
            deliveredAt: subOrder.deliveredAt ? subOrder.deliveredAt.toISOString() : null,
            completedAt: subOrder.completedAt ? subOrder.completedAt.toISOString() : null,
            items: (itemsBySubOrderId.get(subOrder.id) ?? []).map((i) => {
              const review = reviewedProductMap.get(i.productId);
              return {
                id: i.id,
                productId: i.productId,
                variantId: i.variantId,
                productNameSnapshot: i.productNameSnapshot,
                productSlugSnapshot: i.productSlugSnapshot,
                variantNameSnapshot: i.variantNameSnapshot,
                skuSnapshot: i.skuSnapshot,
                unitLabelSnapshot: i.unitLabelSnapshot,
                thumbnailUrlSnapshot: i.thumbnailUrlSnapshot,
                ocopStarRatingSnapshot: i.ocopStarRatingSnapshot,
                ocopCertificateNoSnapshot: i.ocopCertificateNoSnapshot,
                weightGramsSnapshot: i.weightGramsSnapshot,
                unitPriceMinor: i.unitPriceMinor,
                originalUnitPriceMinor: i.originalUnitPriceMinor,
                isFlashSaleApplied: i.isFlashSaleApplied,
                quantity: i.quantity,
                lineTotalMinor: i.lineTotalMinor,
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
          };
        }),
        stateHistory: historyRows.map((h) => ({
          id: h.id,
          entityType: h.entityType,
          subOrderId: h.subOrderId,
          fromStatus: h.fromStatus,
          toStatus: h.toStatus,
          actorType: h.actorType,
          reason: h.reason,
          createdAt: h.createdAt.toISOString(),
        })),
      };
    });
  }

  /**
   * Lấy danh sách đơn hàng của người mua.
   */
  async listMyOrders(userId: string, status?: string): Promise<OrderListItemResponseDto[]> {
    return this.txManager.runAsAdmin('checkout-list-my-orders', async (tx) => {
      const conditions = [eq(schema.orders.buyerId, userId)];

      if (status && status !== 'ALL') {
        const normalized = status.toUpperCase();
        if (normalized === 'PAID' || normalized === 'TO_SHIP') {
          conditions.push(eq(schema.orders.status, 'PAID'));
        } else if (
          normalized === 'PROCESSING' ||
          normalized === 'SHIPPING' ||
          normalized === 'DELIVERING'
        ) {
          conditions.push(eq(schema.orders.status, 'PROCESSING'));
        } else if (normalized === 'CANCELLED') {
          conditions.push(inArray(schema.orders.status, ['CANCELLED', 'REFUNDED']));
        } else if (
          normalized === 'PENDING_PAYMENT' ||
          normalized === 'COMPLETED' ||
          normalized === 'REFUNDED'
        ) {
          conditions.push(eq(schema.orders.status, normalized as schema.OrderStatus));
        }
      }

      const ordersList = await tx
        .select()
        .from(schema.orders)
        .where(and(...conditions))
        .orderBy(desc(schema.orders.createdAt))
        .limit(50);

      if (ordersList.length === 0) {
        return [];
      }

      const orderIds = ordersList.map((o) => o.id);
      const subOrderCounts = await tx
        .select({
          orderId: schema.subOrders.orderId,
          count: sql<number>`count(${schema.subOrders.id})::int`,
        })
        .from(schema.subOrders)
        .where(inArray(schema.subOrders.orderId, orderIds))
        .groupBy(schema.subOrders.orderId);

      const itemsList = await tx
        .select()
        .from(schema.orderItems)
        .where(inArray(schema.orderItems.orderId, orderIds))
        .orderBy(asc(schema.orderItems.createdAt));

      const subCountMap = new Map(subOrderCounts.map((s) => [s.orderId, s.count]));
      const itemsByOrderMap = new Map<string, schema.OrderItem[]>();
      for (const item of itemsList) {
        const arr = itemsByOrderMap.get(item.orderId) ?? [];
        arr.push(item);
        itemsByOrderMap.set(item.orderId, arr);
      }

      return ordersList.map((o) => {
        const oItems = itemsByOrderMap.get(o.id) ?? [];
        const firstItem = oItems[0];
        const totalQty = oItems.reduce((sum, i) => sum + i.quantity, 0);

        return {
          id: o.id,
          orderCode: o.orderCode,
          status: o.status,
          selectedPaymentMethod: o.selectedPaymentMethod,
          grandTotalMinor: o.grandTotalMinor,
          subOrderCount: subCountMap.get(o.id) ?? 1,
          totalItemQuantity: totalQty,
          firstItemThumbnailUrl: firstItem?.thumbnailUrlSnapshot ?? null,
          firstItemProductName: firstItem?.productNameSnapshot ?? null,
          expiresAt: o.expiresAt.toISOString(),
          paidAt: o.paidAt ? o.paidAt.toISOString() : null,
          createdAt: o.createdAt.toISOString(),
        };
      });
    });
  }

  /**
   * Đối soát chủ động (Active Payment Inquiry):
   * Gọi trực tiếp sang PayOS `GET /v2/payment-requests/{numericPaymentCode}`.
   * Giúp hệ thống chạy trên `localhost` (không cần mở Ngrok) vẫn nhận biết ngay khi khách quét mã QR thật!
   */
  async verifyPaymentActively(
    userId: string,
    orderCode: string,
    clientInfo?: ClientInfo,
  ): Promise<OrderDetailResponseDto> {
    const orderDetail = await this.getOrderDetail(userId, orderCode);
    if (orderDetail.status !== 'PENDING_PAYMENT' || !orderDetail.activePayment) {
      return orderDetail;
    }

    const activePayment = orderDetail.activePayment;
    const adapter = this.gatewayRegistry.getAdapterByProvider(activePayment.provider);

    const verifiedEvent = await adapter.queryTransaction({
      providerTxnId: activePayment.providerTxnId ?? String(activePayment.numericPaymentCode),
      numericPaymentCode: activePayment.numericPaymentCode,
      amountMinor: activePayment.amountMinor,
    });

    if (verifiedEvent) {
      await this.webhookService.processVerifiedPaymentEvent(
        verifiedEvent,
        clientInfo?.ipAddress,
        clientInfo?.userAgent,
      );
    }

    return this.getOrderDetail(userId, orderCode);
  }

  /**
   * Xác nhận thanh toán nhanh phục vụ kiểm thử luồng End-to-End trên môi trường Development:
   * Tạo gói tin Webhook đã ký HMAC-SHA256 hợp lệ từ chính Adapter và đẩy qua đúng pipeline `PaymentWebhookService`.
   */
  async confirmTransferInDev(
    userId: string,
    orderCode: string,
    clientInfo?: ClientInfo,
  ): Promise<OrderDetailResponseDto> {
    if (this.config.isProduction) {
      throw new ForbiddenException(
        'Tính năng xác nhận thanh toán nhanh chỉ khả dụng trên môi trường phát triển.',
      );
    }

    const orderDetail = await this.getOrderDetail(userId, orderCode);
    if (orderDetail.status !== 'PENDING_PAYMENT' || !orderDetail.activePayment) {
      return orderDetail;
    }

    const activePayment = orderDetail.activePayment;
    const adapter = this.gatewayRegistry.getAdapterByProvider(activePayment.provider);

    const signedPayload = adapter.buildSignedWebhookPayload({
      numericPaymentCode: activePayment.numericPaymentCode,
      providerTxnId: activePayment.providerTxnId ?? `FT${String(activePayment.numericPaymentCode)}`,
      amountMinor: activePayment.amountMinor,
      orderCode: orderDetail.orderCode,
    });

    await this.webhookService.handleIncomingWebhook(
      activePayment.provider,
      {
        headers: signedPayload.headers,
        query: signedPayload.query,
        body: signedPayload.body,
      },
      clientInfo?.ipAddress,
      clientInfo?.userAgent,
    );

    return this.getOrderDetail(userId, orderCode);
  }

  /**
   * Đổi phương thức thanh toán khi đơn hàng vẫn đang trong thời hạn giữ kho 15 phút:
   * - Hủy giao dịch PENDING cũ
   * - Tạo giao dịch mới với cùng thời hạn expiresAt ban đầu của đơn hàng
   */
  async switchPaymentMethod(
    userId: string,
    orderCode: string,
    dto: SwitchPaymentMethodDto,
    clientInfo?: ClientInfo,
  ): Promise<OrderDetailResponseDto> {
    const switchContext = await this.txManager.runAsAdmin(
      'checkout-switch-payment-method',
      async (tx) => {
        const [order] = await tx
          .select()
          .from(schema.orders)
          .where(eq(schema.orders.orderCode, orderCode))
          .limit(1)
          .for('update');

        if (!order) {
          throw new NotFoundException(`Không tìm thấy đơn hàng #${orderCode}.`);
        }
        if (order.buyerId !== userId) {
          throw new ForbiddenException('Bạn không có quyền thao tác trên đơn hàng này.');
        }
        if (order.status !== 'PENDING_PAYMENT') {
          throw new BadRequestException(
            'Chỉ có thể đổi phương thức thanh toán khi đơn hàng đang ở trạng thái chờ thanh toán.',
          );
        }
        if (order.expiresAt.getTime() <= Date.now()) {
          throw new BadRequestException('Đơn hàng đã hết thời hạn giữ kho 15 phút.');
        }

        const now = new Date();
        const oldPendingPayments = await tx
          .update(schema.payments)
          .set({
            status: 'CANCELLED',
            cancelledAt: now,
            failureReason: `Khách hàng chuyển sang phương thức ${dto.paymentMethod}`,
            updatedAt: now,
          })
          .where(and(eq(schema.payments.orderId, order.id), eq(schema.payments.status, 'PENDING')))
          .returning();

        for (const oldPayment of oldPendingPayments) {
          await tx
            .insert(schema.outboxEvents)
            .values({
              eventType: 'CANCEL_GATEWAY_PAYMENT_INTENT',
              aggregateType: 'PAYMENT',
              aggregateId: oldPayment.id,
              dedupeKey: `OUTBOX:CANCEL_INTENT:${oldPayment.id}`,
              payload: {
                provider: oldPayment.provider,
                providerTxnId: oldPayment.providerTxnId ?? String(oldPayment.numericPaymentCode),
                numericPaymentCode: oldPayment.numericPaymentCode,
                reason: 'Khach hang doi phuong thuc thanh toan',
              },
            })
            .onConflictDoNothing();
        }

        const adapter = this.gatewayRegistry.getAdapterByMethod(dto.paymentMethod);
        const numericPaymentCode = generateNumericCode();

        const [newPayment] = await tx
          .insert(schema.payments)
          .values({
            orderId: order.id,
            buyerId: userId,
            numericPaymentCode,
            method: dto.paymentMethod,
            provider: adapter.providerCode,
            amountMinor: order.grandTotalMinor,
            currency: 'VND',
            status: 'PENDING',
            expiresAt: order.expiresAt,
          })
          .returning();

        if (!newPayment) {
          throw new Error('Không thể khởi tạo lượt thanh toán mới.');
        }

        await tx
          .update(schema.orders)
          .set({
            selectedPaymentMethod: dto.paymentMethod,
            updatedAt: now,
          })
          .where(eq(schema.orders.id, order.id));

        const items = await tx
          .select()
          .from(schema.orderItems)
          .where(eq(schema.orderItems.orderId, order.id));

        const [buyer] = await tx
          .select({
            id: schema.users.id,
            email: schema.users.email,
          })
          .from(schema.users)
          .where(eq(schema.users.id, userId))
          .limit(1);

        return {
          order,
          newPayment,
          buyerEmail: buyer?.email ?? null,
          gatewayItems: items.map((i) => ({
            name: `${i.productNameSnapshot} (${i.variantNameSnapshot})`,
            quantity: i.quantity,
            priceMinor: i.unitPriceMinor,
          })),
        };
      },
    );

    const adapter = this.gatewayRegistry.getAdapterByMethod(dto.paymentMethod);
    const returnUrl = `${this.config.webOrigin}/orders/${orderCode}`;
    const cancelUrl = `${this.config.webOrigin}/orders/${orderCode}`;
    const webhookUrl = this.config.paymentWebhookUrl(adapter.providerCode);

    try {
      const gatewayResult = await adapter.createPaymentIntent({
        orderId: switchContext.order.id,
        orderCode: switchContext.order.orderCode,
        paymentId: switchContext.newPayment.id,
        numericPaymentCode: switchContext.newPayment.numericPaymentCode,
        amountMinor: switchContext.order.grandTotalMinor,
        currency: 'VND',
        method: dto.paymentMethod,
        buyer: {
          id: userId,
          fullName: switchContext.order.deliveryAddressSnapshot.recipientName,
          phone: switchContext.order.deliveryAddressSnapshot.recipientPhone,
          email: switchContext.buyerEmail,
        },
        items: switchContext.gatewayItems,
        returnUrl,
        cancelUrl,
        webhookUrl,
        ipAddress: clientInfo?.ipAddress ?? '127.0.0.1',
        expiresAt: switchContext.order.expiresAt,
      });

      await this.txManager.runAsAdmin('checkout-update-switched-payment', async (tx) => {
        await tx
          .update(schema.payments)
          .set({
            providerTxnId: gatewayResult.providerTxnId,
            qrPayload: gatewayResult.qrPayload,
            qrImageUrl: gatewayResult.qrImageUrl,
            redirectUrl: gatewayResult.redirectUrl,
            bankTransferSnapshot: gatewayResult.bankTransferSnapshot,
            rawInitResponse: gatewayResult.rawInitResponse,
            updatedAt: new Date(),
          })
          .where(eq(schema.payments.id, switchContext.newPayment.id));
      });
    } catch (gatewayErr) {
      const errMsg = gatewayErr instanceof Error ? gatewayErr.message : String(gatewayErr);
      this.logger.error(
        `Failed to switch payment intent with gateway ${adapter.providerCode} for order ${orderCode}: ${errMsg}`,
      );

      await this.txManager.runAsAdmin('checkout-update-switched-payment-error', async (tx) => {
        await tx
          .update(schema.payments)
          .set({
            rawInitResponse: {
              error: errMsg,
            },
            updatedAt: new Date(),
          })
          .where(eq(schema.payments.id, switchContext.newPayment.id));
      });
    }

    await this.outboxWorker.notifyImmediateWakeup();
    return this.getOrderDetail(userId, orderCode);
  }

  /**
   * Khách hàng chủ động hủy đơn hàng khi đang ở trạng thái PENDING_PAYMENT:
   * - Hoàn trả tồn kho product_variants
   * - Giải phóng stock_reservations -> RELEASED
   * - Hoàn trả lượt dùng Voucher
   * - Đưa lệnh hủy link PayOS vào Outbox
   */
  async cancelOrder(
    userId: string,
    orderCode: string,
    dto: CancelOrderDto,
    clientInfo?: ClientInfo,
  ): Promise<OrderDetailResponseDto> {
    await this.txManager.runAsAdmin('checkout-buyer-cancel-order', async (tx) => {
      const [order] = await tx
        .select()
        .from(schema.orders)
        .where(eq(schema.orders.orderCode, orderCode))
        .limit(1)
        .for('update');

      if (!order) {
        throw new NotFoundException(`Không tìm thấy đơn hàng #${orderCode}.`);
      }
      if (order.buyerId !== userId) {
        throw new ForbiddenException('Bạn không có quyền hủy đơn hàng này.');
      }
      if (order.status === 'CANCELLED') {
        throw new BadRequestException('Đơn hàng này đã được hủy trước đó.');
      }
      if (order.status === 'COMPLETED') {
        throw new BadRequestException('Đơn hàng đã hoàn tất, không thể hủy.');
      }

      const subOrdersList = await tx
        .select()
        .from(schema.subOrders)
        .where(eq(schema.subOrders.orderId, order.id))
        .for('update');

      const shipmentsList = await tx
        .select()
        .from(schema.shipments)
        .where(eq(schema.shipments.orderId, order.id));

      const hasShippedOrDelivered =
        shipmentsList.some((s) =>
          ['PICKED', 'IN_TRANSIT', 'OUT_FOR_DELIVERY', 'DELIVERED'].includes(s.shippingStatus),
        ) || subOrdersList.some((s) => ['SHIPPING', 'DELIVERED', 'COMPLETED'].includes(s.status));

      if (hasShippedOrDelivered) {
        throw new BadRequestException(
          'Đơn hàng đã được bàn giao cho đơn vị vận chuyển hoặc đã hoàn tất, không thể hủy.',
        );
      }

      const now = new Date();
      const cancelReason = dto.reason ?? 'Khách hàng chủ động hủy đơn hàng';

      const canInstantCancel =
        order.status === 'PENDING_PAYMENT' ||
        subOrdersList.every((s) => s.status === 'AWAITING_CONFIRMATION');

      if (!canInstantCancel) {
        const cancelRequestReason = `${BUYER_CANCEL_REQUEST_PREFIX} ${cancelReason}`;
        for (const sub of subOrdersList) {
          if (sub.status === 'CONFIRMED' || sub.status === 'PACKING') {
            await tx
              .update(schema.subOrders)
              .set({
                cancelReason: cancelRequestReason,
                updatedAt: now,
              })
              .where(eq(schema.subOrders.id, sub.id));
          }
        }

        await tx
          .update(schema.orders)
          .set({
            cancelReason: cancelRequestReason,
            updatedAt: now,
          })
          .where(eq(schema.orders.id, order.id));

        await tx.insert(schema.orderStateHistory).values({
          orderId: order.id,
          buyerId: userId,
          entityType: 'MASTER_ORDER',
          fromStatus: order.status,
          toStatus: order.status,
          actorType: 'BUYER',
          actorId: userId,
          ipAddress: clientInfo?.ipAddress ?? null,
          userAgent: clientInfo?.userAgent ?? null,
          reason: cancelRequestReason,
        });

        return;
      }

      const reservations = await tx
        .select()
        .from(schema.stockReservations)
        .where(
          and(
            eq(schema.stockReservations.orderId, order.id),
            inArray(schema.stockReservations.status, ['ACTIVE', 'CONSUMED']),
          ),
        )
        .for('update');

      const sortedVariantIds = [...new Set(reservations.map((r) => r.variantId))].sort((a, b) =>
        a.localeCompare(b),
      );

      if (sortedVariantIds.length > 0) {
        await tx
          .select({ id: schema.productVariants.id })
          .from(schema.productVariants)
          .where(inArray(schema.productVariants.id, sortedVariantIds))
          .orderBy(asc(schema.productVariants.id))
          .for('update');

        for (const res of reservations) {
          await tx
            .update(schema.productVariants)
            .set({
              stockQuantity: sql`${schema.productVariants.stockQuantity} + ${res.quantity}`,
              updatedAt: now,
            })
            .where(eq(schema.productVariants.id, res.variantId));
        }
      }

      await tx
        .update(schema.stockReservations)
        .set({
          status: 'RELEASED',
          releasedAt: now,
          releaseReason: 'BUYER_CANCELLED',
          updatedAt: now,
        })
        .where(
          and(
            eq(schema.stockReservations.orderId, order.id),
            inArray(schema.stockReservations.status, ['ACTIVE', 'CONSUMED']),
          ),
        );

      if (order.appliedPlatformVoucherId) {
        await tx
          .update(schema.platformVouchers)
          .set({
            usedCount: sql`GREATEST(0, ${schema.platformVouchers.usedCount} - 1)`,
            updatedAt: now,
          })
          .where(eq(schema.platformVouchers.id, order.appliedPlatformVoucherId));
      }

      for (const sub of subOrdersList) {
        if (sub.vendorVoucherId) {
          await tx
            .update(schema.vendorVouchers)
            .set({
              usedCount: sql`GREATEST(0, ${schema.vendorVouchers.usedCount} - 1)`,
              updatedAt: now,
            })
            .where(eq(schema.vendorVouchers.id, sub.vendorVoucherId));
        }
      }

      const pendingPayments = await tx
        .update(schema.payments)
        .set({
          status: 'CANCELLED',
          cancelledAt: now,
          failureReason: cancelReason,
          updatedAt: now,
        })
        .where(and(eq(schema.payments.orderId, order.id), eq(schema.payments.status, 'PENDING')))
        .returning();

      const isPaidOnline =
        order.selectedPaymentMethod !== 'COD' &&
        (order.paidAt !== null || order.status === 'PAID' || order.status === 'PROCESSING');

      if (isPaidOnline) {
        const randSuffix = Math.floor(1000 + Math.random() * 9000);
        const refundCode = `RFD-${order.orderCode}-${String(randSuffix)}`;
        await settleCancelRefund(tx, this.ledgerService, {
          order,
          refundCode,
          amountMinor: order.grandTotalMinor,
          reason: 'USER_CANCEL',
          notes: `Hủy trực tiếp đơn hàng đã thanh toán online: ${cancelReason}`,
          now,
        });
      }

      await tx
        .update(schema.subOrders)
        .set({
          status: 'CANCELLED',
          cancelledAt: now,
          cancelReason,
          cancelInitiator: 'BUYER',
          updatedAt: now,
        })
        .where(eq(schema.subOrders.orderId, order.id));

      await tx
        .update(schema.shipments)
        .set({
          shippingStatus: 'CANCELLED',
          updatedAt: now,
        })
        .where(eq(schema.shipments.orderId, order.id));

      await tx
        .update(schema.orders)
        .set({
          status: 'CANCELLED',
          cancelledAt: now,
          cancelReason,
          updatedAt: now,
        })
        .where(eq(schema.orders.id, order.id));

      await tx.insert(schema.orderStateHistory).values({
        orderId: order.id,
        buyerId: userId,
        entityType: 'MASTER_ORDER',
        fromStatus: order.status,
        toStatus: 'CANCELLED',
        actorType: 'BUYER',
        actorId: userId,
        ipAddress: clientInfo?.ipAddress ?? null,
        userAgent: clientInfo?.userAgent ?? null,
        reason: cancelReason,
      });

      await enqueueOrderCancelledEmail(tx, {
        buyerId: order.buyerId,
        aggregateType: 'ORDER',
        aggregateId: order.id,
        code: order.orderCode,
        cancelReason,
        refundAmountMinor: isPaidOnline ? order.grandTotalMinor : 0,
        now,
      });

      for (const p of pendingPayments) {
        await tx
          .insert(schema.outboxEvents)
          .values({
            eventType: 'CANCEL_GATEWAY_PAYMENT_INTENT',
            aggregateType: 'PAYMENT',
            aggregateId: p.id,
            dedupeKey: `OUTBOX:CANCEL_INTENT:${p.id}`,
            payload: {
              provider: p.provider,
              providerTxnId: p.providerTxnId ?? String(p.numericPaymentCode),
              numericPaymentCode: p.numericPaymentCode,
              reason: 'Khach hang huy don hang',
            },
          })
          .onConflictDoNothing();
      }
    });

    await this.outboxWorker.notifyImmediateWakeup();
    return this.getOrderDetail(userId, orderCode);
  }

  /**
   * Khách hàng xác nhận đã nhận hàng cho một kiện hàng HTX (`subOrderId`):
   * - Chỉ nhận kiện `DELIVERED` và không bị đóng băng tranh chấp (`escrowStatus ≠ FROZEN`).
   * - Đặt sub_orders.status = 'COMPLETED'. Escrow và payoutStatus giữ nguyên (`HOLDING`).
   * - Không giải ngân tại đây: bộ quét 4 cổng nhận kiện `COMPLETED`, bỏ qua cổng 72 giờ,
   *   vẫn kiểm cổng COD và tranh chấp rồi mới đặt `ELIGIBLE`. Tiền chỉ chi qua kỳ chi trả.
   * - Nếu toàn bộ sub_orders trong đơn tổng đã COMPLETED, chuyển orders.status = 'COMPLETED'
   */
  async confirmDeliveryAndReleaseEscrow(
    userId: string,
    subOrderId: string,
    clientInfo?: ClientInfo,
  ): Promise<OrderDetailResponseDto> {
    const orderCode = await this.txManager.runAsAdmin(
      'checkout-confirm-delivery-release-escrow',
      async (tx) => {
        const [subOrder] = await tx
          .select()
          .from(schema.subOrders)
          .where(eq(schema.subOrders.id, subOrderId))
          .limit(1)
          .for('update');

        if (!subOrder) {
          throw new NotFoundException('Không tìm thấy kiện hàng Hợp tác xã.');
        }
        if (subOrder.buyerId !== userId) {
          throw new ForbiddenException('Bạn không có quyền xác nhận kiện hàng này.');
        }

        const [order] = await tx
          .select()
          .from(schema.orders)
          .where(eq(schema.orders.id, subOrder.orderId))
          .limit(1)
          .for('update');

        if (!order) {
          throw new NotFoundException('Không tìm thấy đơn hàng tổng.');
        }

        if (subOrder.status === 'COMPLETED') {
          return order.orderCode;
        }

        if (subOrder.status !== 'DELIVERED') {
          throw new BadRequestException(
            `Chỉ xác nhận được kiện hàng đã giao thành công, kiện này đang ở trạng thái ${subOrder.status}.`,
          );
        }
        if (subOrder.escrowStatus === 'FROZEN') {
          throw new BadRequestException(
            'Kiện hàng đang có khiếu nại nên chưa thể xác nhận nhận hàng.',
          );
        }

        const now = new Date();
        await tx
          .update(schema.subOrders)
          .set({
            status: 'COMPLETED',
            completedAt: now,
            updatedAt: now,
          })
          .where(eq(schema.subOrders.id, subOrder.id));

        await tx.insert(schema.orderStateHistory).values({
          orderId: order.id,
          subOrderId: subOrder.id,
          vendorId: subOrder.vendorId,
          buyerId: userId,
          entityType: 'SUB_ORDER',
          fromStatus: subOrder.status,
          toStatus: 'COMPLETED',
          actorType: 'BUYER',
          actorId: userId,
          ipAddress: clientInfo?.ipAddress ?? null,
          userAgent: clientInfo?.userAgent ?? null,
          reason: 'Khách hàng xác nhận đã nhận hàng đạt chuẩn OCOP, chờ chi trả cho HTX',
        });

        const allSubOrders = await tx
          .select({ status: schema.subOrders.status })
          .from(schema.subOrders)
          .where(eq(schema.subOrders.orderId, order.id));

        const allCompleted = allSubOrders.every((s) => s.status === 'COMPLETED');
        if (allCompleted) {
          await tx
            .update(schema.orders)
            .set({
              status: 'COMPLETED',
              completedAt: now,
              updatedAt: now,
            })
            .where(eq(schema.orders.id, order.id));
        }

        return order.orderCode;
      },
    );

    return this.getOrderDetail(userId, orderCode);
  }

  /**
   * Trích xuất Sao kê Sổ cái bất biến (Append-Only Financial Ledger) & Bằng chứng kiểm toán chống chối bỏ.
   * Tự động tính toán lại toàn bộ chuỗi băm SHA-256 (`ledgerIntegrityVerified: true/false`).
   */
  async getStatementAndDisputeEvidence(
    userId: string,
    orderCode: string,
  ): Promise<OrderStatementDisputeResponseDto> {
    return this.txManager.runAsAdmin('checkout-get-statement-evidence', async (tx) => {
      const [order] = await tx
        .select()
        .from(schema.orders)
        .where(eq(schema.orders.orderCode, orderCode))
        .limit(1);

      if (!order) {
        throw new NotFoundException(`Không tìm thấy đơn hàng #${orderCode}.`);
      }

      if (order.buyerId !== userId) {
        throw new ForbiddenException('Bạn không có quyền truy cập sao kê của đơn hàng này.');
      }

      const { entries, allHashesValid } =
        await this.ledgerService.getOrderLedgerEntriesWithIntegrityCheck(tx, order.id);

      const historyRows = await tx
        .select()
        .from(schema.orderStateHistory)
        .where(eq(schema.orderStateHistory.orderId, order.id))
        .orderBy(asc(schema.orderStateHistory.createdAt));

      return {
        orderCode: order.orderCode,
        orderStatus: order.status,
        grandTotalMinor: order.grandTotalMinor,
        ledgerIntegrityVerified: allHashesValid,
        totalLedgerEntries: entries.length,
        ledgerEntries: entries.map((e) => ({
          id: e.id,
          sequenceNo: e.sequenceNo,
          transactionRef: e.transactionRef,
          entryType: e.entryType,
          direction: e.direction,
          accountBucket: e.accountBucket,
          amountMinor: e.amountMinor,
          balanceBeforeMinor: e.balanceBeforeMinor,
          balanceAfterMinor: e.balanceAfterMinor,
          provider: e.provider,
          providerTxnId: e.providerTxnId,
          bankReferenceCode: e.bankReferenceCode,
          counterpartySnapshot: e.counterpartySnapshot ? { ...e.counterpartySnapshot } : null,
          description: e.description,
          prevEntryHash: e.prevEntryHash,
          entryHash: e.entryHash,
          createdAt: e.createdAt.toISOString(),
        })),
        stateTimeline: historyRows.map((h) => ({
          id: h.id,
          entityType: h.entityType,
          subOrderId: h.subOrderId,
          fromStatus: h.fromStatus,
          toStatus: h.toStatus,
          actorType: h.actorType,
          reason: h.reason,
          createdAt: h.createdAt.toISOString(),
        })),
      };
    });
  }
}
