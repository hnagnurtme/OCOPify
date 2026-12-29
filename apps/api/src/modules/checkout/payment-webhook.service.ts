import { createHash } from 'node:crypto';

import { BadRequestException, Inject, Injectable, Logger } from '@nestjs/common';
import { and, asc, eq, inArray, sql } from 'drizzle-orm';

import * as schema from '@/core/database/schema/index.js';
import { TransactionManager } from '@/core/database/transaction.manager.js';
import {
  FinancialLedgerService,
  PaymentGatewayRegistry,
  type VerifiedWebhookEvent,
  type VerifyWebhookInput,
} from '@/modules/payments/index.js';
import { insertVendorNotification } from '@/modules/user-profile/index.js';

import { OutboxWorkerService } from './outbox-worker.service.js';

export interface WebhookProcessResult {
  acknowledged: boolean;
  status: 'PROCESSED' | 'ALREADY_PROCESSED' | 'IGNORED_PING' | 'REFUND_QUEUED';
  orderCode: string | null;
  message: string;
}

@Injectable()
export class PaymentWebhookService {
  private readonly logger = new Logger(PaymentWebhookService.name);

  constructor(
    @Inject(TransactionManager) private readonly txManager: TransactionManager,
    @Inject(PaymentGatewayRegistry)
    private readonly gatewayRegistry: PaymentGatewayRegistry,
    @Inject(FinancialLedgerService)
    private readonly ledgerService: FinancialLedgerService,
    @Inject(OutboxWorkerService)
    private readonly outboxWorker: OutboxWorkerService,
  ) {}

  /**
   * Điểm vào cho Webhook HTTP từ PayOS / VNPay / MoMo / ZaloPay.
   */
  async handleIncomingWebhook(
    providerParam: string,
    input: VerifyWebhookInput,
    ipAddress?: string,
    userAgent?: string,
  ): Promise<WebhookProcessResult> {
    const normalizedProvider = providerParam.trim().toUpperCase();
    if (
      normalizedProvider !== 'PAYOS' &&
      normalizedProvider !== 'VNPAY' &&
      normalizedProvider !== 'MOMO' &&
      normalizedProvider !== 'ZALOPAY'
    ) {
      throw new BadRequestException(`Cổng thanh toán không được hỗ trợ: ${providerParam}`);
    }

    const adapter = this.gatewayRegistry.getAdapterByProvider(normalizedProvider);
    const verifiedEvent = await adapter.verifyAndParseWebhook(input);

    return this.processVerifiedPaymentEvent(verifiedEvent, ipAddress, userAgent);
  }

  /**
   * Dùng chung cho cả Webhook IPN bị động và Đối soát chủ động (Active Inquiry).
   */
  async processVerifiedPaymentEvent(
    verifiedEvent: VerifiedWebhookEvent,
    ipAddress?: string,
    userAgent?: string,
  ): Promise<WebhookProcessResult> {
    const payloadSha256 = createHash('sha256')
      .update(JSON.stringify(verifiedEvent.rawPayload), 'utf8')
      .digest('hex');

    const result = await this.txManager.runAsAdmin(
      'payment-webhook-reconcile',
      async (tx): Promise<WebhookProcessResult> => {
        // 1. Kiểm tra Idempotency trên bảng webhook_events
        const [existingWebhook] = await tx
          .select()
          .from(schema.webhookEvents)
          .where(
            and(
              eq(schema.webhookEvents.source, verifiedEvent.provider),
              eq(schema.webhookEvents.externalEventId, verifiedEvent.externalEventId),
            ),
          )
          .limit(1);

        if (existingWebhook?.status === 'PROCESSED') {
          return {
            acknowledged: true,
            status: 'ALREADY_PROCESSED',
            orderCode: null,
            message: 'Sự kiện Webhook này đã được xử lý trước đó.',
          };
        }

        // 2. Tìm bản ghi Payment theo numericPaymentCode và khóa FOR UPDATE
        const [payment] = await tx
          .select()
          .from(schema.payments)
          .where(eq(schema.payments.numericPaymentCode, verifiedEvent.numericPaymentCode))
          .limit(1)
          .for('update');

        // Nếu không tìm thấy payment (VD: nạp gói AI vendor_ai_purchases hoặc PayOS Dashboard bắn gói ping test)
        if (!payment) {
          const [aiPurchase] = await tx
            .select()
            .from(schema.vendorAiPurchases)
            .where(
              eq(
                schema.vendorAiPurchases.transferReference,
                String(verifiedEvent.numericPaymentCode),
              ),
            )
            .limit(1)
            .for('update');

          if (aiPurchase) {
            if (aiPurchase.status === 'COMPLETED') {
              return {
                acknowledged: true,
                status: 'ALREADY_PROCESSED',
                orderCode: aiPurchase.transferReference,
                message: 'Gói AI đã được thanh toán và kích hoạt trước đó.',
              };
            }

            if (verifiedEvent.eventType === 'PAYMENT_SUCCEEDED') {
              await tx
                .update(schema.vendorAiPurchases)
                .set({ status: 'COMPLETED' })
                .where(eq(schema.vendorAiPurchases.id, aiPurchase.id));

              // Đảm bảo tồn tại bản ghi quota
              const [existingQuota] = await tx
                .select()
                .from(schema.vendorAiQuotas)
                .where(eq(schema.vendorAiQuotas.vendorId, aiPurchase.vendorId))
                .limit(1)
                .for('update');

              if (!existingQuota) {
                await tx
                  .insert(schema.vendorAiQuotas)
                  .values({
                    vendorId: aiPurchase.vendorId,
                    currentPlanCode: 'FREE_STARTER',
                    totalGrantedCredits: 10,
                    usedCredits: 0,
                    remainingCredits: 10,
                  })
                  .onConflictDoNothing();
              }

              await tx
                .update(schema.vendorAiQuotas)
                .set({
                  currentPlanCode: aiPurchase.planCode,
                  totalGrantedCredits: sql`${schema.vendorAiQuotas.totalGrantedCredits} + ${aiPurchase.creditsAdded}`,
                  remainingCredits: sql`${schema.vendorAiQuotas.remainingCredits} + ${aiPurchase.creditsAdded}`,
                  updatedAt: new Date(),
                })
                .where(eq(schema.vendorAiQuotas.vendorId, aiPurchase.vendorId));

              this.logger.log(
                `Kích hoạt thành công gói AI ${aiPurchase.planCode} (+${String(aiPurchase.creditsAdded)} lượt) cho gian hàng ${aiPurchase.vendorId}`,
              );

              return {
                acknowledged: true,
                status: 'PROCESSED',
                orderCode: aiPurchase.transferReference,
                message: `Kích hoạt thành công gói AI +${String(aiPurchase.creditsAdded)} lượt.`,
              };
            }

            return {
              acknowledged: true,
              status: 'IGNORED_PING',
              orderCode: aiPurchase.transferReference,
              message: `Trạng thái Webhook ${verifiedEvent.eventType} chưa hoàn tất thanh toán.`,
            };
          }

          this.logger.log(
            `Nhận Webhook ping kiểm tra kết nối từ ${verifiedEvent.provider} (numericPaymentCode=${String(verifiedEvent.numericPaymentCode)})`,
          );
          return {
            acknowledged: true,
            status: 'IGNORED_PING',
            orderCode: null,
            message: 'Xác thực chữ ký Webhook thành công (gói tin kiểm tra kết nối).',
          };
        }

        // 3. Tìm và khóa đơn hàng tổng (orders) FOR UPDATE
        const [order] = await tx
          .select()
          .from(schema.orders)
          .where(eq(schema.orders.id, payment.orderId))
          .limit(1)
          .for('update');

        if (!order) {
          throw new BadRequestException(
            'Không tìm thấy đơn hàng tương ứng với giao dịch thanh toán.',
          );
        }

        // 4. Lưu hoặc cập nhật bản ghi webhook_events
        let webhookRecordId = existingWebhook?.id;
        if (!webhookRecordId) {
          const [insertedWebhook] = await tx
            .insert(schema.webhookEvents)
            .values({
              source: verifiedEvent.provider,
              externalEventId: verifiedEvent.externalEventId,
              eventType: verifiedEvent.eventType,
              signatureValid: true,
              signatureRaw: verifiedEvent.signatureRaw,
              payloadSha256,
              payload: verifiedEvent.rawPayload,
              status: 'RECEIVED',
              orderId: order.id,
              paymentId: payment.id,
            })
            .returning({ id: schema.webhookEvents.id });

          if (!insertedWebhook) {
            throw new Error('Không thể ghi nhận sự kiện webhook.');
          }
          webhookRecordId = insertedWebhook.id;
        }

        // Nếu đơn hàng đã PAID/PROCESSING/COMPLETED từ trước (do Active Inquiry chạy trước Webhook)
        if (
          payment.status === 'SUCCEEDED' ||
          order.status === 'PAID' ||
          order.status === 'PROCESSING' ||
          order.status === 'COMPLETED'
        ) {
          await tx
            .update(schema.webhookEvents)
            .set({
              status: 'PROCESSED',
              processedAt: new Date(),
            })
            .where(eq(schema.webhookEvents.id, webhookRecordId));

          return {
            acknowledged: true,
            status: 'ALREADY_PROCESSED',
            orderCode: order.orderCode,
            message: `Đơn hàng ${order.orderCode} đã được ghi nhận thanh toán trước đó.`,
          };
        }

        // 5. Nếu sự kiện là PAYMENT_FAILED
        if (verifiedEvent.eventType === 'PAYMENT_FAILED') {
          await tx
            .update(schema.payments)
            .set({
              status: 'FAILED',
              providerTxnId: verifiedEvent.providerTxnId,
              failureReason: 'Giao dịch bị từ chối hoặc thất bại từ cổng thanh toán',
              updatedAt: new Date(),
            })
            .where(eq(schema.payments.id, payment.id));

          await tx.insert(schema.orderStateHistory).values({
            orderId: order.id,
            buyerId: order.buyerId,
            entityType: 'PAYMENT',
            fromStatus: payment.status,
            toStatus: 'FAILED',
            actorType: 'SYSTEM_WEBHOOK',
            ipAddress: ipAddress ?? null,
            userAgent: userAgent ?? null,
            reason: `Cổng ${verifiedEvent.provider} báo giao dịch thất bại`,
          });

          await tx
            .update(schema.webhookEvents)
            .set({
              status: 'PROCESSED',
              processedAt: new Date(),
            })
            .where(eq(schema.webhookEvents.id, webhookRecordId));

          return {
            acknowledged: true,
            status: 'PROCESSED',
            orderCode: order.orderCode,
            message: 'Đã cập nhật trạng thái thanh toán thất bại.',
          };
        }

        // 6. Kiểm tra khớp số tiền tuyệt đối (Chống giả mạo số tiền thanh toán)
        if (verifiedEvent.amountMinor < payment.amountMinor) {
          const mismatchMsg = `Số tiền thanh toán (${String(verifiedEvent.amountMinor)}₫) nhỏ hơn số tiền yêu cầu của đơn hàng (${String(payment.amountMinor)}₫)`;
          await tx
            .update(schema.webhookEvents)
            .set({
              status: 'FAILED',
              errorMessage: mismatchMsg,
              processedAt: new Date(),
            })
            .where(eq(schema.webhookEvents.id, webhookRecordId));

          throw new BadRequestException(mismatchMsg);
        }

        const now = new Date();

        // 7. Cập nhật bản ghi Payment -> SUCCEEDED kèm thông tin đối ứng sao kê
        const [updatedPayment] = await tx
          .update(schema.payments)
          .set({
            status: 'SUCCEEDED',
            providerTxnId: verifiedEvent.providerTxnId,
            statementCounterparty: verifiedEvent.bankStatementDetails,
            paidAt: verifiedEvent.paidAt,
            updatedAt: now,
          })
          .where(eq(schema.payments.id, payment.id))
          .returning();

        if (!updatedPayment) {
          throw new Error('Không thể cập nhật trạng thái thanh toán.');
        }

        // 8. Luồng đặc biệt: Đơn hàng đã bị hủy do quá hạn 15 phút (CANCELLED) nhưng tiền vừa về (Late IPN)
        if (order.status === 'CANCELLED') {
          return this.handleLatePaymentOnCancelledOrder(tx, {
            order,
            payment: updatedPayment,
            previousPaymentStatus: payment.status,
            webhookEventId: webhookRecordId,
            verifiedEvent,
            ipAddress,
            userAgent,
          });
        }

        // 9. Luồng chuẩn: Đơn hàng đang ở trạng thái PENDING_PAYMENT -> Chuyển sang PAID
        const confirmByAt = new Date(now.getTime() + 24 * 60 * 60 * 1000);

        await tx
          .update(schema.orders)
          .set({
            status: 'PAID',
            paidAt: verifiedEvent.paidAt,
            updatedAt: now,
          })
          .where(eq(schema.orders.id, order.id));

        const updatedSubOrders = await tx
          .update(schema.subOrders)
          .set({
            status: 'AWAITING_CONFIRMATION',
            escrowStatus: 'HOLDING',
            confirmByAt,
            updatedAt: now,
          })
          .where(eq(schema.subOrders.orderId, order.id))
          .returning();

        await tx
          .update(schema.stockReservations)
          .set({
            status: 'CONSUMED',
            consumedAt: now,
            updatedAt: now,
          })
          .where(
            and(
              eq(schema.stockReservations.orderId, order.id),
              eq(schema.stockReservations.status, 'ACTIVE'),
            ),
          );

        // 10. Ghi bút toán Sổ cái bất biến (CREDIT vào PLATFORM_ESCROW)
        const ledgerEntry = await this.ledgerService.recordOrderPaymentInEscrow(tx, {
          order,
          payment: updatedPayment,
          webhookEventId: webhookRecordId,
          bankStatementDetails: verifiedEvent.bankStatementDetails,
        });

        // 11. Ghi nhật ký chuyển trạng thái (Audit Trail)
        await tx.insert(schema.orderStateHistory).values([
          {
            orderId: order.id,
            buyerId: order.buyerId,
            entityType: 'PAYMENT',
            fromStatus: payment.status,
            toStatus: 'SUCCEEDED',
            actorType: 'SYSTEM_WEBHOOK',
            ipAddress: ipAddress ?? null,
            userAgent: userAgent ?? null,
            reason: `Xác nhận thanh toán qua ${verifiedEvent.provider} (Mã GD: ${verifiedEvent.providerTxnId})`,
            metadata: {
              ledgerTransactionRef: ledgerEntry.transactionRef,
              entryHash: ledgerEntry.entryHash,
            },
          },
          {
            orderId: order.id,
            buyerId: order.buyerId,
            entityType: 'MASTER_ORDER',
            fromStatus: order.status,
            toStatus: 'PAID',
            actorType: 'SYSTEM_WEBHOOK',
            ipAddress: ipAddress ?? null,
            userAgent: userAgent ?? null,
            reason: 'Đã thu tiền tạm giữ an toàn, chuyển đơn con cho Hợp tác xã xác nhận',
          },
        ]);

        // 12. Email biên nhận cho khách và email đơn mới cho từng HTX (Outbox)
        await this.enqueuePaidEmails(tx, {
          order,
          payment: updatedPayment,
          subOrders: updatedSubOrders,
          providerTxnId: verifiedEvent.providerTxnId,
          ledgerTransactionRef: ledgerEntry.transactionRef,
        });

        await tx
          .update(schema.webhookEvents)
          .set({
            status: 'PROCESSED',
            processedAt: now,
          })
          .where(eq(schema.webhookEvents.id, webhookRecordId));

        return {
          acknowledged: true,
          status: 'PROCESSED',
          orderCode: order.orderCode,
          message: `Thanh toán đơn hàng ${order.orderCode} đã được bảo đảm thành công.`,
        };
      },
    );

    if (result.status === 'PROCESSED' || result.status === 'REFUND_QUEUED') {
      await this.outboxWorker.notifyImmediateWakeup();
    }

    return result;
  }

  /**
   * Xử lý trường hợp khách hàng chuyển khoản muộn sau khi đơn vừa hết hạn 15 phút (Late IPN):
   * - Bước 1: Luôn ghi nhận tiền vào Sổ cái Escrow trước (vì tiền thực tế đã vào tài khoản).
   * - Bước 2: Kiểm tra xem các biến thể trong đơn còn đủ tồn kho hay không:
   *   + Nếu CÒN ĐỦ KHO: Trừ lại kho, khôi phục đơn hàng từ CANCELLED -> PAID.
   *   + Nếu HẾT KHO: Tạo bản ghi hoàn tiền tự động (LATE_IPN_NO_STOCK) và ghi bút toán hoàn tiền trên Sổ cái.
   */
  private async handleLatePaymentOnCancelledOrder(
    tx: Parameters<Parameters<TransactionManager['runAsAdmin']>[1]>[0],
    params: {
      order: schema.Order;
      payment: schema.Payment;
      previousPaymentStatus: schema.Payment['status'];
      webhookEventId: string;
      verifiedEvent: VerifiedWebhookEvent;
      ipAddress: string | undefined;
      userAgent: string | undefined;
    },
  ): Promise<WebhookProcessResult> {
    const { order, payment, webhookEventId, verifiedEvent, ipAddress, userAgent } = params;
    const now = new Date();

    // 1. Luôn ghi nhận bút toán tiền thực tế đã vào quỹ Escrow
    const ledgerEntry = await this.ledgerService.recordOrderPaymentInEscrow(tx, {
      order,
      payment,
      webhookEventId,
      bankStatementDetails: verifiedEvent.bankStatementDetails,
    });

    // 2. Lấy danh sách order_items và khóa product_variants theo thứ tự ID tăng dần
    const items = await tx
      .select()
      .from(schema.orderItems)
      .where(eq(schema.orderItems.orderId, order.id));

    const sortedVariantIds = [...new Set(items.map((i) => i.variantId))].sort((a, b) =>
      a.localeCompare(b),
    );

    const lockedVariants =
      sortedVariantIds.length > 0
        ? await tx
            .select()
            .from(schema.productVariants)
            .where(inArray(schema.productVariants.id, sortedVariantIds))
            .orderBy(asc(schema.productVariants.id))
            .for('update')
        : [];

    const variantMap = new Map(lockedVariants.map((v) => [v.id, v]));
    const canRestoreStock = items.every((item) => {
      const v = variantMap.get(item.variantId);
      return v !== undefined && v.isActive && v.stockQuantity >= item.quantity;
    });

    const cancelledSubOrders = await tx
      .select()
      .from(schema.subOrders)
      .where(eq(schema.subOrders.orderId, order.id))
      .for('update');

    // A buyer who cancelled changed their mind; reviving the order would ship
    // goods they declined. Only an order the payment timer cancelled comes back.
    const cancelledByBuyer = cancelledSubOrders.some((s) => s.cancelInitiator === 'BUYER');
    const refundCause: LateRefundCause | null = cancelledByBuyer
      ? 'BUYER_CANCELLED'
      : !canRestoreStock
        ? 'OUT_OF_STOCK'
        : (await this.reclaimVouchers(tx, order, cancelledSubOrders, now))
          ? null
          : 'VOUCHER_EXHAUSTED';

    if (refundCause === null) {
      // Khôi phục đơn hàng: trừ lại kho và chuyển sang PAID
      for (const item of items) {
        await tx
          .update(schema.productVariants)
          .set({
            stockQuantity: sql`${schema.productVariants.stockQuantity} - ${item.quantity}`,
            updatedAt: now,
          })
          .where(eq(schema.productVariants.id, item.variantId));
      }

      await tx
        .update(schema.stockReservations)
        .set({
          status: 'CONSUMED',
          consumedAt: now,
          releaseReason: null,
          updatedAt: now,
        })
        .where(eq(schema.stockReservations.orderId, order.id));

      const confirmByAt = new Date(now.getTime() + 24 * 60 * 60 * 1000);
      await tx
        .update(schema.orders)
        .set({
          status: 'PAID',
          paidAt: verifiedEvent.paidAt,
          cancelledAt: null,
          cancelReason: null,
          updatedAt: now,
        })
        .where(eq(schema.orders.id, order.id));

      const revivedSubOrders = await tx
        .update(schema.subOrders)
        .set({
          status: 'AWAITING_CONFIRMATION',
          escrowStatus: 'HOLDING',
          confirmByAt,
          cancelledAt: null,
          cancelReason: null,
          cancelInitiator: null,
          updatedAt: now,
        })
        .where(eq(schema.subOrders.orderId, order.id))
        .returning();

      // The vendor hands over against a READY_TO_PICK waybill; a cancelled one
      // would leave the revived order stuck before shipping.
      await tx
        .update(schema.shipments)
        .set({ shippingStatus: 'READY_TO_PICK', updatedAt: now })
        .where(
          and(
            eq(schema.shipments.orderId, order.id),
            eq(schema.shipments.shippingStatus, 'CANCELLED'),
          ),
        );

      await tx.insert(schema.orderStateHistory).values([
        {
          orderId: order.id,
          buyerId: order.buyerId,
          entityType: 'PAYMENT',
          fromStatus: params.previousPaymentStatus,
          toStatus: 'SUCCEEDED',
          actorType: 'SYSTEM_WEBHOOK',
          ipAddress: ipAddress ?? null,
          userAgent: userAgent ?? null,
          reason: `Xác nhận thanh toán đến muộn qua ${verifiedEvent.provider} (Mã GD: ${verifiedEvent.providerTxnId})`,
          metadata: {
            ledgerTransactionRef: ledgerEntry.transactionRef,
            entryHash: ledgerEntry.entryHash,
          },
        },
        {
          orderId: order.id,
          buyerId: order.buyerId,
          entityType: 'MASTER_ORDER',
          fromStatus: 'CANCELLED',
          toStatus: 'PAID',
          actorType: 'SYSTEM_WEBHOOK',
          ipAddress: ipAddress ?? null,
          userAgent: userAgent ?? null,
          reason:
            'Khôi phục đơn hàng tự động do nhận được thanh toán hợp lệ (Late IPN) khi kho và mã giảm giá vẫn còn',
        },
      ]);

      await this.enqueuePaidEmails(tx, {
        order,
        payment,
        subOrders: revivedSubOrders,
        providerTxnId: verifiedEvent.providerTxnId,
        ledgerTransactionRef: ledgerEntry.transactionRef,
      });

      await tx
        .update(schema.webhookEvents)
        .set({ status: 'PROCESSED', processedAt: now })
        .where(eq(schema.webhookEvents.id, webhookEventId));

      return {
        acknowledged: true,
        status: 'PROCESSED',
        orderCode: order.orderCode,
        message: `Đã khôi phục và xác nhận thanh toán cho đơn hàng ${order.orderCode}.`,
      };
    }

    // Hết hàng khi tiền về muộn -> Tạo lệnh hoàn tiền tự động (LATE_IPN_NO_STOCK)
    const refundCode = `RFD-${order.orderCode}-${String(Date.now()).slice(-5)}`;
    const [refund] = await tx
      .insert(schema.refunds)
      .values({
        refundCode,
        orderId: order.id,
        paymentId: payment.id,
        buyerId: order.buyerId,
        amountMinor: payment.amountMinor,
        reason: 'LATE_IPN_NO_STOCK',
        status: 'SUCCEEDED',
        provider: payment.provider,
        providerRefundId: `AUTO-RFD-${verifiedEvent.providerTxnId}`,
        refundBankSnapshot: verifiedEvent.bankStatementDetails.counterAccountNumberMasked
          ? {
              bankCode: verifiedEvent.bankStatementDetails.counterAccountBankId ?? 'NAPAS',
              bankName:
                verifiedEvent.bankStatementDetails.counterAccountBankName ?? 'Ngân hàng khách hàng',
              accountNumberMasked: verifiedEvent.bankStatementDetails.counterAccountNumberMasked,
              accountHolderName:
                verifiedEvent.bankStatementDetails.counterAccountName ?? 'Khách hàng OCOPify',
            }
          : null,
        notes: LATE_REFUND_NOTES[refundCause],
        processedAt: now,
      })
      .returning();

    if (!refund) {
      throw new Error('Không thể khởi tạo bản ghi hoàn tiền Late IPN.');
    }

    await this.ledgerService.recordCustomerRefundOut(tx, {
      order,
      refund,
    });

    await tx
      .update(schema.orders)
      .set({
        status: 'REFUNDED',
        updatedAt: now,
      })
      .where(eq(schema.orders.id, order.id));

    await tx
      .update(schema.subOrders)
      .set({
        escrowStatus: 'REFUNDED',
        updatedAt: now,
      })
      .where(eq(schema.subOrders.orderId, order.id));

    await tx.insert(schema.orderStateHistory).values({
      orderId: order.id,
      buyerId: order.buyerId,
      entityType: 'MASTER_ORDER',
      fromStatus: 'CANCELLED',
      toStatus: 'REFUNDED',
      actorType: 'SYSTEM_WEBHOOK',
      ipAddress: ipAddress ?? null,
      userAgent: userAgent ?? null,
      reason: `${LATE_REFUND_NOTES[refundCause]} Mã hoàn tiền ${refundCode}`,
    });

    await tx
      .update(schema.webhookEvents)
      .set({ status: 'PROCESSED', processedAt: now })
      .where(eq(schema.webhookEvents.id, webhookEventId));

    return {
      acknowledged: true,
      status: 'REFUND_QUEUED',
      orderCode: order.orderCode,
      message: `${LATE_REFUND_NOTES[refundCause]} Mã hoàn tiền ${refundCode}.`,
    };
  }

  /**
   * Takes back the voucher uses that the cancellation released. All-or-nothing:
   * if any voucher is inactive or spent, nothing is claimed and the caller
   * refunds instead of reviving the order at a price it can no longer honour.
   */
  private async reclaimVouchers(
    tx: Parameters<Parameters<TransactionManager['runAsAdmin']>[1]>[0],
    order: schema.Order,
    subOrders: schema.SubOrder[],
    now: Date,
  ): Promise<boolean> {
    const vendorVoucherIds = [
      ...new Set(subOrders.flatMap((s) => (s.vendorVoucherId ? [s.vendorVoucherId] : []))),
    ].sort((a, b) => a.localeCompare(b));

    const lockedVendorVouchers =
      vendorVoucherIds.length > 0
        ? await tx
            .select()
            .from(schema.vendorVouchers)
            .where(inArray(schema.vendorVouchers.id, vendorVoucherIds))
            .orderBy(asc(schema.vendorVouchers.id))
            .for('update')
        : [];

    const [lockedPlatformVoucher] = order.appliedPlatformVoucherId
      ? await tx
          .select()
          .from(schema.platformVouchers)
          .where(eq(schema.platformVouchers.id, order.appliedPlatformVoucherId))
          .limit(1)
          .for('update')
      : [];

    const hasRoom = (v: { isActive: boolean; usageLimit: number | null; usedCount: number }) =>
      v.isActive && (v.usageLimit === null || v.usedCount < v.usageLimit);

    if (lockedVendorVouchers.length !== vendorVoucherIds.length) return false;
    if (!lockedVendorVouchers.every(hasRoom)) return false;
    if (order.appliedPlatformVoucherId) {
      if (lockedPlatformVoucher === undefined || !hasRoom(lockedPlatformVoucher)) return false;
    }

    for (const voucher of lockedVendorVouchers) {
      await tx
        .update(schema.vendorVouchers)
        .set({ usedCount: sql`${schema.vendorVouchers.usedCount} + 1`, updatedAt: now })
        .where(eq(schema.vendorVouchers.id, voucher.id));
    }
    if (lockedPlatformVoucher !== undefined) {
      await tx
        .update(schema.platformVouchers)
        .set({ usedCount: sql`${schema.platformVouchers.usedCount} + 1`, updatedAt: now })
        .where(eq(schema.platformVouchers.id, lockedPlatformVoucher.id));
    }
    return true;
  }

  /** Receipt e-mail to the buyer and a new-order e-mail to every vendor of the order. */
  private async enqueuePaidEmails(
    tx: Parameters<Parameters<TransactionManager['runAsAdmin']>[1]>[0],
    params: {
      order: schema.Order;
      payment: schema.Payment;
      subOrders: schema.SubOrder[];
      providerTxnId: string;
      ledgerTransactionRef: string;
    },
  ): Promise<void> {
    const { order, payment, subOrders } = params;
    const [buyer] = await tx
      .select({
        email: schema.users.email,
        fullName: schema.users.fullName,
      })
      .from(schema.users)
      .where(eq(schema.users.id, order.buyerId))
      .limit(1);

    if (buyer?.email) {
      await tx
        .insert(schema.outboxEvents)
        .values({
          eventType: 'ORDER_PAID_BUYER_RECEIPT_EMAIL',
          aggregateType: 'ORDER',
          aggregateId: order.id,
          dedupeKey: `OUTBOX:ORDER_PAID_RECEIPT:${order.id}`,
          payload: {
            buyerEmail: buyer.email,
            buyerName: buyer.fullName,
            orderCode: order.orderCode,
            amountMinor: payment.amountMinor,
            provider: payment.provider,
            providerTxnId: params.providerTxnId,
            ledgerTransactionRef: params.ledgerTransactionRef,
          },
        })
        .onConflictDoNothing();
    }

    for (const subOrder of subOrders) {
      await insertVendorNotification(tx, subOrder.vendorId, {
        event: 'NEW_ORDER',
        subOrderCode: subOrder.subOrderCode,
        isCod: false,
      });
      await tx
        .insert(schema.outboxEvents)
        .values({
          eventType: 'SUB_ORDER_NEW_VENDOR_EMAIL',
          aggregateType: 'SUB_ORDER',
          aggregateId: subOrder.id,
          dedupeKey: `OUTBOX:SUB_ORDER_VENDOR_NOTIFY:${subOrder.id}`,
          payload: {
            vendorId: subOrder.vendorId,
            subOrderId: subOrder.id,
            subOrderCode: subOrder.subOrderCode,
            orderCode: order.orderCode,
            subOrderValueMinor: subOrder.subOrderValueMinor,
            vendorNetEarningMinor: subOrder.vendorNetEarningMinor,
          },
        })
        .onConflictDoNothing();
    }
  }
}

/** Why a late payment is refunded instead of reviving the cancelled order. */
type LateRefundCause = 'BUYER_CANCELLED' | 'OUT_OF_STOCK' | 'VOUCHER_EXHAUSTED';

const LATE_REFUND_NOTES: Record<LateRefundCause, string> = {
  BUYER_CANCELLED: 'Hoàn tiền tự động do thanh toán đến sau khi khách đã chủ động huỷ đơn.',
  OUT_OF_STOCK:
    'Hoàn tiền tự động do thanh toán đến sau khi đơn hết hạn giữ kho 15 phút và sản phẩm đã hết tồn kho.',
  VOUCHER_EXHAUSTED:
    'Hoàn tiền tự động do thanh toán đến sau khi đơn hết hạn và mã giảm giá đã hết lượt hoặc ngừng áp dụng.',
};
