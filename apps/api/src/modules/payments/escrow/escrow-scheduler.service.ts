import { Inject, Injectable, Logger } from '@nestjs/common';
import { and, eq } from 'drizzle-orm';

import * as schema from '@/core/database/schema/index.js';
import { TransactionManager } from '@/core/database/transaction.manager.js';
import { FinancialLedgerService } from '@/modules/payments/ledger/financial-ledger.service.js';

export interface ProcessPayoutsOptions {
  bypassTimeLock?: boolean;
}

export interface ProcessPayoutsResult {
  processedCount: number;
  settledSubOrderCodes: string[];
  skippedCount: number;
}

const ESCROW_HOLD_DURATION_MS = 72 * 60 * 60 * 1000; // 72 giờ

@Injectable()
export class EscrowSchedulerService {
  private readonly logger = new Logger(EscrowSchedulerService.name);

  constructor(
    @Inject(TransactionManager) private readonly txManager: TransactionManager,
    @Inject(FinancialLedgerService) private readonly ledgerService: FinancialLedgerService,
  ) {}

  /**
   * Động cơ quét & Quyết toán Payout theo 4 Cổng kiểm soát (4-Gate Verification Engine)
   */
  async processEligiblePayouts(options: ProcessPayoutsOptions = {}): Promise<ProcessPayoutsResult> {
    return this.txManager.runAsAdmin('escrow-process-eligible-payouts', async (tx) => {
      const rows = await tx
        .select({
          subOrder: schema.subOrders,
          order: schema.orders,
          shipment: schema.shipments,
          reconciliation: schema.carrierReconciliations,
        })
        .from(schema.subOrders)
        .innerJoin(schema.orders, eq(schema.subOrders.orderId, schema.orders.id))
        .leftJoin(schema.shipments, eq(schema.subOrders.id, schema.shipments.subOrderId))
        .leftJoin(
          schema.carrierReconciliations,
          eq(schema.shipments.reconciliationId, schema.carrierReconciliations.id),
        )
        .where(
          and(
            eq(schema.subOrders.payoutStatus, 'HOLDING'),
            eq(schema.subOrders.status, 'DELIVERED'),
          ),
        );

      const now = new Date();
      const settledSubOrderCodes: string[] = [];
      let skippedCount = 0;

      for (const row of rows) {
        const { subOrder, order, shipment, reconciliation } = row;

        // Gate 1: Đơn hàng con phải ở trạng thái DELIVERED
        if (subOrder.status !== 'DELIVERED') {
          skippedCount++;
          continue;
        }

        // Gate 2: Xác thực dòng tiền
        const isCod = order.selectedPaymentMethod === 'COD';
        if (isCod) {
          if (shipment?.codStatus !== 'COLLECTED') {
            skippedCount++;
            continue;
          }
          if (reconciliation?.status !== 'SETTLED') {
            skippedCount++;
            continue;
          }
        }

        // Gate 3: Thời gian tạm giữ 72h (Escrow Time-lock)
        if (!options.bypassTimeLock) {
          if (!subOrder.deliveredAt) {
            skippedCount++;
            continue;
          }
          const elapsedMs = now.getTime() - new Date(subOrder.deliveredAt).getTime();
          if (elapsedMs < ESCROW_HOLD_DURATION_MS) {
            skippedCount++;
            continue;
          }
        }

        // Gate 4: Tranh chấp & Khiếu nại (Dispute check)
        if (subOrder.escrowStatus === 'FROZEN') {
          skippedCount++;
          continue;
        }

        // CẢ 4 GATE ĐẠT -> Thực hiện giải ngân
        await tx
          .update(schema.subOrders)
          .set({
            payoutStatus: 'PAID',
            escrowStatus: 'RELEASED',
            updatedAt: now,
          })
          .where(eq(schema.subOrders.id, subOrder.id));

        // Bút toán giải phóng quỹ bảo chứng Escrow
        await this.ledgerService.recordSubOrderEscrowRelease(tx, {
          order,
          subOrder,
        });

        // Bút toán chi trả doanh thu cho HTX
        await this.ledgerService.recordVendorPayout(tx, {
          subOrder,
          bankTransferRef: `AUTO-ESCROW-PAYOUT-${subOrder.subOrderCode}`,
        });

        settledSubOrderCodes.push(subOrder.subOrderCode);
      }

      return {
        processedCount: settledSubOrderCodes.length,
        settledSubOrderCodes,
        skippedCount,
      };
    });
  }
}
