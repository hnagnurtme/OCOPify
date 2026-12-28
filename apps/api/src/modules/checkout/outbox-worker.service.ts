import {
  Inject,
  Injectable,
  Logger,
  type OnModuleDestroy,
  type OnModuleInit,
} from '@nestjs/common';
import { and, asc, eq, lte, or, sql } from 'drizzle-orm';

import * as schema from '@/core/database/schema/index.js';
import { TransactionManager } from '@/core/database/transaction.manager.js';
import { MailService } from '@/core/mail/index.js';
import { RedisService } from '@/core/redis/index.js';
import { PaymentGatewayRegistry } from '@/modules/payments/index.js';

const OUTBOX_POLL_INTERVAL_MS = 5000;
const OUTBOX_BATCH_SIZE = 20;
/**
 * An event still `PROCESSING` after this long lost its worker (crash, deploy,
 * database error), so the next sweep takes it back. Far above the time one
 * batch needs, because taking a live event back sends its email twice.
 */
const OUTBOX_STALE_CLAIM_MS = 10 * 60 * 1000;
const OUTBOX_WAKEUP_REDIS_KEY = 'ocopify:outbox:wakeup';

function formatVndCurrency(amountMinor: number): string {
  return `${new Intl.NumberFormat('vi-VN').format(amountMinor)}₫`;
}

function readStringField(record: Record<string, unknown>, key: string, fallback = ''): string {
  const val = record[key];
  if (typeof val === 'string') return val;
  if (typeof val === 'number' || typeof val === 'boolean') return String(val);
  return fallback;
}

function readNumberField(record: Record<string, unknown>, key: string, fallback = 0): number {
  const val = record[key];
  const parsed = Number(val);
  return Number.isFinite(parsed) ? parsed : fallback;
}

@Injectable()
export class OutboxWorkerService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(OutboxWorkerService.name);
  private timer: ReturnType<typeof setInterval> | null = null;
  private isProcessing = false;

  constructor(
    @Inject(TransactionManager) private readonly txManager: TransactionManager,
    @Inject(MailService) private readonly mailService: MailService,
    @Inject(RedisService) private readonly redisService: RedisService,
    @Inject(PaymentGatewayRegistry)
    private readonly gatewayRegistry: PaymentGatewayRegistry,
  ) {}

  onModuleInit(): void {
    this.timer = setInterval(() => {
      void this.processPendingOutboxBatch();
    }, OUTBOX_POLL_INTERVAL_MS);
  }

  onModuleDestroy(): void {
    if (this.timer !== null) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }

  /**
   * Đánh thức Worker xử lý ngay sau khi Transaction chính vừa commit.
   */
  async notifyImmediateWakeup(): Promise<void> {
    try {
      await this.redisService.setWithTtl(OUTBOX_WAKEUP_REDIS_KEY, '1', 30);
    } catch (error) {
      this.logger.debug(`Không thể ghi cờ wakeup Redis: ${String(error)}`);
    }

    setImmediate(() => {
      void this.processPendingOutboxBatch();
    });
  }

  async processPendingOutboxBatch(): Promise<number> {
    if (this.isProcessing) {
      return 0;
    }

    this.isProcessing = true;
    let processedCount = 0;

    try {
      const pendingEvents = await this.txManager.runAsAdmin(
        'outbox-claim-pending-events',
        async (tx) => {
          const now = new Date();
          const claimed = await tx
            .select()
            .from(schema.outboxEvents)
            .where(
              or(
                and(
                  eq(schema.outboxEvents.status, 'PENDING'),
                  lte(schema.outboxEvents.nextRetryAt, now),
                ),
                and(
                  eq(schema.outboxEvents.status, 'PROCESSING'),
                  lte(
                    schema.outboxEvents.updatedAt,
                    new Date(now.getTime() - OUTBOX_STALE_CLAIM_MS),
                  ),
                ),
              ),
            )
            .orderBy(asc(schema.outboxEvents.createdAt))
            .limit(OUTBOX_BATCH_SIZE)
            .for('update', { skipLocked: true });

          if (claimed.length === 0) {
            return [];
          }

          const live: schema.OutboxEvent[] = [];
          for (const evt of claimed) {
            // Every attempt was used up by workers that never reported back.
            if (evt.attempts >= evt.maxAttempts) {
              await tx
                .update(schema.outboxEvents)
                .set({
                  status: 'FAILED',
                  lastError: 'Worker dừng giữa chừng ở lần thử cuối cùng',
                  updatedAt: now,
                })
                .where(eq(schema.outboxEvents.id, evt.id));
              continue;
            }

            live.push(evt);
            await tx
              .update(schema.outboxEvents)
              .set({
                status: 'PROCESSING',
                attempts: evt.attempts + 1,
                updatedAt: now,
              })
              .where(eq(schema.outboxEvents.id, evt.id));
          }

          return live;
        },
      );

      for (const event of pendingEvents) {
        try {
          await this.dispatchOutboxEvent(event);

          await this.txManager.runAsAdmin('outbox-mark-processed', async (tx) => {
            await tx
              .update(schema.outboxEvents)
              .set({
                status: 'PROCESSED',
                processedAt: new Date(),
                lastError: null,
                updatedAt: new Date(),
              })
              .where(eq(schema.outboxEvents.id, event.id));
          });

          processedCount++;
        } catch (error) {
          const nextAttempt = event.attempts + 1;
          const isExhausted = nextAttempt >= event.maxAttempts;
          const backoffSeconds = Math.min(300, Math.pow(2, nextAttempt) * 10);
          const nextRetryAt = new Date(Date.now() + backoffSeconds * 1000);
          const errorMessage = error instanceof Error ? error.message : String(error);

          this.logger.warn(
            `Lỗi xử lý outbox event [${event.id}] (${event.eventType}): ${errorMessage}`,
          );

          await this.txManager.runAsAdmin('outbox-mark-retry-or-failed', async (tx) => {
            await tx
              .update(schema.outboxEvents)
              .set({
                status: isExhausted ? 'FAILED' : 'PENDING',
                nextRetryAt,
                lastError: errorMessage,
                updatedAt: new Date(),
              })
              .where(eq(schema.outboxEvents.id, event.id));
          });
        }
      }
    } catch (error) {
      this.logger.error(`Lỗi vòng lặp OutboxWorker: ${String(error)}`);
    } finally {
      this.isProcessing = false;
    }

    return processedCount;
  }

  private async dispatchOutboxEvent(event: schema.OutboxEvent): Promise<void> {
    const payload = event.payload;

    switch (event.eventType) {
      case 'ORDER_PLACED_BUYER_EMAIL': {
        const toEmail = readStringField(payload, 'buyerEmail');
        if (!toEmail) return;

        const recipientName = readStringField(payload, 'buyerName', 'Quý khách');
        const orderCode = readStringField(payload, 'orderCode');
        const grandTotalMinor = readNumberField(payload, 'grandTotalMinor');
        const paymentMethod = readStringField(payload, 'paymentMethod', 'VIETQR');
        const subOrderCount = readNumberField(payload, 'subOrderCount', 1);
        const expiresAt = readStringField(
          payload,
          'expiresAt',
          new Date(Date.now() + 15 * 60 * 1000).toISOString(),
        );

        await this.mailService.sendOrderPlacedMail({
          toEmail,
          recipientName,
          orderCode,
          subOrderCount,
          paymentMethod,
          grandTotalMinor,
          expiresAt,
        });
        return;
      }

      case 'ORDER_PAID_BUYER_RECEIPT_EMAIL': {
        const toEmail = readStringField(payload, 'buyerEmail');
        if (!toEmail) return;

        const recipientName = readStringField(payload, 'buyerName', 'Quý khách');
        const orderCode = readStringField(payload, 'orderCode');
        const amountMinor = readNumberField(payload, 'amountMinor');
        const provider = readStringField(payload, 'provider', 'PAYOS');
        const providerTxnId = readStringField(payload, 'providerTxnId');
        const ledgerTransactionRef = readStringField(payload, 'ledgerTransactionRef');
        const paidAt = readStringField(payload, 'paidAt', new Date().toISOString());

        await this.mailService.sendOrderPaidReceiptMail({
          toEmail,
          recipientName,
          orderCode,
          amountMinor,
          provider,
          providerTxnId,
          ledgerTransactionRef,
          paidAt,
        });
        return;
      }

      case 'SUB_ORDER_NEW_VENDOR_EMAIL': {
        const vendorId = readStringField(payload, 'vendorId');
        const subOrderCode = readStringField(payload, 'subOrderCode');
        const orderCode = readStringField(payload, 'orderCode');
        const subOrderValueMinor = readNumberField(payload, 'subOrderValueMinor');
        const vendorNetEarningMinor = readNumberField(payload, 'vendorNetEarningMinor');

        const vendorContact = await this.txManager.runAsAdmin(
          'outbox-lookup-vendor-owner-email',
          async (tx) => {
            const [row] = await tx
              .select({
                vendorName: schema.vendors.name,
                ownerEmail: schema.users.email,
              })
              .from(schema.vendors)
              .leftJoin(
                schema.vendorMemberships,
                and(
                  eq(schema.vendorMemberships.vendorId, schema.vendors.id),
                  eq(schema.vendorMemberships.status, 'ACTIVE'),
                ),
              )
              .leftJoin(
                schema.users,
                and(
                  sql`${schema.users.id} = ${schema.vendorMemberships.userId} OR ${schema.users.vendorId} = ${schema.vendors.id}`,
                ),
              )
              .where(eq(schema.vendors.id, vendorId))
              .limit(1);

            return row ?? null;
          },
        );

        if (!vendorContact?.ownerEmail) {
          return;
        }

        await this.mailService.sendNotificationMail({
          toEmail: vendorContact.ownerEmail,
          recipientName: vendorContact.vendorName,
          subject: `[OCOPify HTX] Đơn hàng mới #${subOrderCode} đã thanh toán thành công`,
          preheader: `Khách hàng đã thanh toán cho đơn con #${subOrderCode}. Vui lòng xác nhận và đóng gói trong 24 giờ.`,
          headline: `Bạn có đơn hàng mới #${subOrderCode}`,
          body: 'Khách hàng đã hoàn tất thanh toán trực tuyến và tiền hàng đã được đảm bảo an toàn trên hệ thống. Vui lòng xác nhận đơn hàng và chuẩn bị đóng gói nông sản OCOP trong vòng 24 giờ.',
          facts: [
            { label: 'Mã kiện hàng HTX', value: `#${subOrderCode}` },
            { label: 'Thuộc đơn tổng', value: `#${orderCode}` },
            {
              label: 'Giá trị hàng hóa (sau KM HTX)',
              value: formatVndCurrency(subOrderValueMinor),
            },
            {
              label: 'Thực nhận dự kiến (sau phí sàn)',
              value: formatVndCurrency(vendorNetEarningMinor),
            },
          ],
          ctaLabel: 'Quản lý & Xác nhận đơn hàng',
          ctaPath: `/vendor/orders/${subOrderCode}`,
        });
        return;
      }

      case 'ORDER_CANCELLED_BUYER_EMAIL': {
        const toEmail = readStringField(payload, 'buyerEmail');
        if (!toEmail) return;

        const recipientName = readStringField(payload, 'buyerName', 'Quý khách');
        const orderCode = readStringField(payload, 'orderCode');
        const cancelReason = readStringField(
          payload,
          'cancelReason',
          'Đơn hàng đã được hủy theo yêu cầu hoặc hết thời gian chờ thanh toán',
        );

        const refundAmountMinor = readNumberField(payload, 'refundAmountMinor');

        await this.mailService.sendNotificationMail({
          toEmail,
          recipientName,
          subject: `[OCOPify] Thông báo hủy đơn hàng #${orderCode}`,
          preheader: `Đơn hàng #${orderCode} đã được hủy.`,
          headline: `Đơn hàng #${orderCode} đã được hủy`,
          body: 'Đơn hàng của bạn đã được chuyển sang trạng thái Đã hủy. Nếu bạn vẫn có nhu cầu mua đặc sản OCOP, bạn có thể đặt lại đơn hàng mới bất kỳ lúc nào.',
          facts: [
            { label: 'Mã đơn hàng', value: `#${orderCode}` },
            { label: 'Lý do hủy', value: cancelReason },
            ...(refundAmountMinor > 0
              ? [{ label: 'Số tiền hoàn', value: formatVndCurrency(refundAmountMinor) }]
              : []),
          ],
          ctaLabel: 'Khám phá sản phẩm OCOP',
          ctaPath: '/catalog',
        });
        return;
      }

      case 'CANCEL_GATEWAY_PAYMENT_INTENT': {
        const providerRaw = readStringField(payload, 'provider', 'PAYOS');
        const provider: schema.PaymentProviderCode =
          providerRaw === 'VNPAY' || providerRaw === 'MOMO' || providerRaw === 'ZALOPAY'
            ? providerRaw
            : 'PAYOS';
        const providerTxnId = readStringField(payload, 'providerTxnId');
        const numericPaymentCode = readNumberField(payload, 'numericPaymentCode');
        const reason = readStringField(payload, 'reason', 'Hủy giao dịch thanh toán');

        if (numericPaymentCode <= 0) return;

        const adapter = this.gatewayRegistry.getAdapterByProvider(provider);
        await adapter.cancelPaymentIntent({
          providerTxnId,
          numericPaymentCode,
          reason,
        });
        return;
      }
    }
  }
}
