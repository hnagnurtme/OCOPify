import {
  Inject,
  Injectable,
  Logger,
  type OnModuleDestroy,
  type OnModuleInit,
} from '@nestjs/common';
import { and, asc, eq, inArray, lte, sql } from 'drizzle-orm';

import * as schema from '@/core/database/schema/index.js';
import { TransactionManager } from '@/core/database/transaction.manager.js';
import { enqueueOrderCancelledEmail } from '@/modules/logistics/index.js';

import { OutboxWorkerService } from './outbox-worker.service.js';

const EXPIRATION_SWEEP_INTERVAL_MS = 30_000;
const EXPIRATION_BATCH_SIZE = 20;

@Injectable()
export class OrderExpirationWorker implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(OrderExpirationWorker.name);
  private timer: ReturnType<typeof setInterval> | null = null;
  private isSweeping = false;

  constructor(
    @Inject(TransactionManager) private readonly txManager: TransactionManager,
    @Inject(OutboxWorkerService) private readonly outboxWorker: OutboxWorkerService,
  ) {}

  onModuleInit(): void {
    this.timer = setInterval(() => {
      void this.sweepExpiredPendingOrders();
    }, EXPIRATION_SWEEP_INTERVAL_MS);
  }

  onModuleDestroy(): void {
    if (this.timer !== null) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }

  /**
   * Quét và giải phóng các đơn hàng PENDING_PAYMENT đã quá hạn 15 phút:
   * - Hoàn trả tồn kho product_variants
   * - Chuyển stock_reservations -> RELEASED
   * - Hoàn trả lượt sử dụng usedCount của Voucher HTX & Voucher Sàn
   * - Hủy link thanh toán trên PayOS thông qua Outbox
   */
  async sweepExpiredPendingOrders(): Promise<number> {
    if (this.isSweeping) {
      return 0;
    }

    this.isSweeping = true;
    let expiredCount = 0;

    try {
      const now = new Date();
      const candidateIds = await this.txManager.runAsAdmin(
        'find-expired-pending-orders',
        async (tx) => {
          const rows = await tx
            .select({ id: schema.orders.id })
            .from(schema.orders)
            .where(
              and(eq(schema.orders.status, 'PENDING_PAYMENT'), lte(schema.orders.expiresAt, now)),
            )
            .orderBy(asc(schema.orders.expiresAt))
            .limit(EXPIRATION_BATCH_SIZE);

          return rows.map((r) => r.id);
        },
      );

      for (const orderId of candidateIds) {
        const wasExpired = await this.expireSingleOrder(orderId);
        if (wasExpired) {
          expiredCount++;
        }
      }

      if (expiredCount > 0) {
        this.logger.log(
          `Đã tự động thu hồi tồn kho cho ${String(expiredCount)} đơn hàng quá hạn 15 phút.`,
        );
        await this.outboxWorker.notifyImmediateWakeup();
      }
    } catch (error) {
      this.logger.error(`Lỗi khi quét đơn hàng quá hạn: ${String(error)}`);
    } finally {
      this.isSweeping = false;
    }

    return expiredCount;
  }

  private async expireSingleOrder(orderId: string): Promise<boolean> {
    return this.txManager.runAsAdmin('expire-single-pending-order', async (tx) => {
      const [order] = await tx
        .select()
        .from(schema.orders)
        .where(eq(schema.orders.id, orderId))
        .limit(1)
        .for('update', { skipLocked: true });

      if (order?.status !== 'PENDING_PAYMENT') {
        return false;
      }

      const now = new Date();
      const cancelReason = 'Hệ thống tự động hủy đơn do quá hạn thanh toán 15 phút';

      // 1. Lấy các bản ghi giữ kho đang ACTIVE và hoàn lại stockQuantity
      const activeReservations = await tx
        .select()
        .from(schema.stockReservations)
        .where(
          and(
            eq(schema.stockReservations.orderId, order.id),
            eq(schema.stockReservations.status, 'ACTIVE'),
          ),
        )
        .for('update');

      const sortedVariantIds = [...new Set(activeReservations.map((r) => r.variantId))].sort(
        (a, b) => a.localeCompare(b),
      );

      if (sortedVariantIds.length > 0) {
        await tx
          .select({ id: schema.productVariants.id })
          .from(schema.productVariants)
          .where(inArray(schema.productVariants.id, sortedVariantIds))
          .orderBy(asc(schema.productVariants.id))
          .for('update');

        for (const res of activeReservations) {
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
          releaseReason: 'EXPIRED_15M_TIMEOUT',
          updatedAt: now,
        })
        .where(
          and(
            eq(schema.stockReservations.orderId, order.id),
            eq(schema.stockReservations.status, 'ACTIVE'),
          ),
        );

      // 2. Hoàn lại lượt dùng Voucher Sàn và Voucher HTX (nếu có)
      if (order.appliedPlatformVoucherId) {
        await tx
          .update(schema.platformVouchers)
          .set({
            usedCount: sql`GREATEST(0, ${schema.platformVouchers.usedCount} - 1)`,
            updatedAt: now,
          })
          .where(eq(schema.platformVouchers.id, order.appliedPlatformVoucherId));
      }

      const subOrdersList = await tx
        .select()
        .from(schema.subOrders)
        .where(eq(schema.subOrders.orderId, order.id));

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

      // 3. Cập nhật trạng thái payments, sub_orders và orders
      const pendingPayments = await tx
        .update(schema.payments)
        .set({
          status: 'EXPIRED',
          cancelledAt: now,
          failureReason: cancelReason,
          updatedAt: now,
        })
        .where(and(eq(schema.payments.orderId, order.id), eq(schema.payments.status, 'PENDING')))
        .returning();

      await tx
        .update(schema.subOrders)
        .set({
          status: 'CANCELLED',
          cancelledAt: now,
          cancelReason,
          cancelInitiator: 'SYSTEM_PAYMENT',
          updatedAt: now,
        })
        .where(eq(schema.subOrders.orderId, order.id));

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
        buyerId: order.buyerId,
        entityType: 'MASTER_ORDER',
        fromStatus: 'PENDING_PAYMENT',
        toStatus: 'CANCELLED',
        actorType: 'SYSTEM_CRON',
        reason: cancelReason,
      });

      await enqueueOrderCancelledEmail(tx, {
        buyerId: order.buyerId,
        aggregateType: 'ORDER',
        aggregateId: order.id,
        code: order.orderCode,
        cancelReason,
        refundAmountMinor: 0,
        now,
      });

      // 4. Đưa yêu cầu hủy link thanh toán trên cổng PayOS vào Outbox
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
              reason: 'Het han thanh toan 15 phut',
            },
          })
          .onConflictDoNothing();
      }

      return true;
    });
  }
}
