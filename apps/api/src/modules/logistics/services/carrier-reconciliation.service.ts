import { randomInt } from 'node:crypto';

import { BadRequestException, Inject, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { and, desc, eq, isNull } from 'drizzle-orm';

import * as schema from '@/core/database/schema/index.js';
import { TransactionManager } from '@/core/database/transaction.manager.js';
import { SettleReconciliationDto } from '@/modules/logistics/dto/logistics.dto.js';
import { FinancialLedgerService } from '@/modules/payments/index.js';

export type ReconciliationDetail = schema.CarrierReconciliation & {
  shipments: (schema.Shipment & {
    orderCode: string;
    subOrderCode: string;
  })[];
};

function generateReconciliationCode(carrierCode: string): string {
  const datePart = new Date().toISOString().slice(0, 10).replace(/-/g, '');
  const rand = randomInt(1000, 9999);
  return `REC-${carrierCode.toUpperCase()}-${datePart}-${String(rand)}`;
}

@Injectable()
export class CarrierReconciliationService {
  private readonly logger = new Logger(CarrierReconciliationService.name);

  constructor(
    @Inject(TransactionManager) private readonly txManager: TransactionManager,
    @Inject(FinancialLedgerService) private readonly ledgerService: FinancialLedgerService,
  ) {}

  /**
   * Tạo bảng kê đối soát COD tự động cho đơn vị vận chuyển
   * Gom tất cả kiện hàng đã Giao thành công (DELIVERED) & Thu tiền COD (COLLECTED) mà chưa vào đợt đối soát
   */
  async generateCarrierReconciliationBatch(
    carrierCode = 'GHTK',
  ): Promise<schema.CarrierReconciliation> {
    return this.txManager.runAsAdmin('logistics-generate-reconciliation', async (tx) => {
      const eligibleShipments = await tx
        .select()
        .from(schema.shipments)
        .where(
          and(
            eq(schema.shipments.carrierCode, carrierCode),
            eq(schema.shipments.shippingStatus, 'DELIVERED'),
            eq(schema.shipments.codStatus, 'COLLECTED'),
            isNull(schema.shipments.reconciliationId),
          ),
        );

      if (eligibleShipments.length === 0) {
        throw new BadRequestException(
          `Hiện tại không có kiện hàng COD nào của ${carrierCode} đủ điều kiện lập bảng đối soát.`,
        );
      }

      const totalShipmentsCount = eligibleShipments.length;
      const totalCodCollectedMinor = eligibleShipments.reduce(
        (sum, s) => sum + s.codAmountMinor,
        0,
      );
      const totalShippingFeeDeductedMinor = eligibleShipments.reduce(
        (sum, s) => sum + s.shippingFeeMinor,
        0,
      );
      const netExpectedPayoutMinor = Math.max(
        0,
        totalCodCollectedMinor - totalShippingFeeDeductedMinor,
      );

      const reconciliationCode = generateReconciliationCode(carrierCode);

      const [reconciliation] = await tx
        .insert(schema.carrierReconciliations)
        .values({
          reconciliationCode,
          carrierCode,
          totalShipmentsCount,
          totalCodCollectedMinor,
          totalShippingFeeDeductedMinor,
          netExpectedPayoutMinor,
          actualReceivedAmountMinor: 0,
          discrepancyAmountMinor: 0,
          status: 'MATCHED',
        })
        .returning();

      if (!reconciliation) {
        throw new Error('Không thể khởi tạo bản ghi đối soát vận chuyển.');
      }

      // Cập nhật reconciliationId vào các shipment
      const shipmentIds = eligibleShipments.map((s) => s.id);
      for (const id of shipmentIds) {
        await tx
          .update(schema.shipments)
          .set({
            reconciliationId: reconciliation.id,
            updatedAt: new Date(),
          })
          .where(eq(schema.shipments.id, id));
      }

      return reconciliation;
    });
  }

  /**
   * Xác nhận tất toán bảng đối soát (Carrier Remittance Settlement)
   * Khi nhà xe chuyển khoản tiền COD thực tế về tài khoản ngân hàng của Sàn
   */
  async settleCarrierReconciliation(
    reconciliationId: string,
    dto: SettleReconciliationDto,
  ): Promise<schema.CarrierReconciliation> {
    return this.txManager.runAsAdmin('logistics-settle-reconciliation', async (tx) => {
      const [recon] = await tx
        .select()
        .from(schema.carrierReconciliations)
        .where(eq(schema.carrierReconciliations.id, reconciliationId))
        .limit(1);

      if (!recon) {
        throw new NotFoundException(`Không tìm thấy bảng đối soát ${reconciliationId}`);
      }

      if (recon.status === 'SETTLED') {
        throw new BadRequestException('Bảng đối soát này đã được tất toán trước đó.');
      }

      const actualReceived = dto.actualReceivedAmountMinor;
      const discrepancy = actualReceived - recon.netExpectedPayoutMinor;
      const now = new Date();

      const [updatedRecon] = await tx
        .update(schema.carrierReconciliations)
        .set({
          status: 'SETTLED',
          actualReceivedAmountMinor: actualReceived,
          discrepancyAmountMinor: discrepancy,
          bankTransferReference: dto.bankTransferReference,
          settledAt: now,
          notes: dto.notes ?? recon.notes,
          updatedAt: now,
        })
        .where(eq(schema.carrierReconciliations.id, reconciliationId))
        .returning();

      if (!updatedRecon) {
        throw new Error('Không thể cập nhật trạng thái đối soát.');
      }

      // Lấy danh sách shipments cùng subOrder và order để ghi bút toán sổ cái Escrow
      const relatedRows = await tx
        .select({
          shipment: schema.shipments,
          subOrder: schema.subOrders,
          order: schema.orders,
        })
        .from(schema.shipments)
        .innerJoin(schema.subOrders, eq(schema.shipments.subOrderId, schema.subOrders.id))
        .innerJoin(schema.orders, eq(schema.shipments.orderId, schema.orders.id))
        .where(eq(schema.shipments.reconciliationId, reconciliationId));

      await this.ledgerService.recordCarrierReconciliationSettlement(tx, {
        reconciliation: updatedRecon,
        shipments: relatedRows,
      });

      return updatedRecon;
    });
  }

  /**
   * Danh sách các bảng kê đối soát
   */
  async listReconciliations(): Promise<schema.CarrierReconciliation[]> {
    return this.txManager.runAsAdmin('logistics-list-reconciliations', async (tx) => {
      return tx
        .select()
        .from(schema.carrierReconciliations)
        .orderBy(desc(schema.carrierReconciliations.createdAt))
        .limit(50);
    });
  }

  /**
   * Chi tiết một bảng đối soát kèm danh sách vận đơn
   */
  async getReconciliationDetail(reconciliationId: string): Promise<ReconciliationDetail> {
    return this.txManager.runAsAdmin('logistics-get-reconciliation-detail', async (tx) => {
      const [recon] = await tx
        .select()
        .from(schema.carrierReconciliations)
        .where(eq(schema.carrierReconciliations.id, reconciliationId))
        .limit(1);

      if (!recon) {
        throw new NotFoundException(`Không tìm thấy bảng đối soát ${reconciliationId}`);
      }

      const shipments = await tx
        .select({
          shipment: schema.shipments,
          orderCode: schema.orders.orderCode,
          subOrderCode: schema.subOrders.subOrderCode,
        })
        .from(schema.shipments)
        .innerJoin(schema.orders, eq(schema.shipments.orderId, schema.orders.id))
        .innerJoin(schema.subOrders, eq(schema.shipments.subOrderId, schema.subOrders.id))
        .where(eq(schema.shipments.reconciliationId, reconciliationId));

      return {
        ...recon,
        shipments: shipments.map((s) => ({
          ...s.shipment,
          orderCode: s.orderCode,
          subOrderCode: s.subOrderCode,
        })),
      };
    });
  }
}
