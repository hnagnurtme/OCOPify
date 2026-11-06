import { Inject, Injectable } from '@nestjs/common';

import type { PaginationMeta } from '@repo/shared-types';

import { type Tx } from '@/core/database/drizzle.module.js';
import { TransactionManager } from '@/core/database/transaction.manager.js';
import { FinancialLedgerService } from '@/modules/payments/index.js';

import { FINANCE_AUDIT_ACTIONS, type RefundScopeValue } from './admin-finance.constants.js';
import { AdminFinanceRepository } from './admin-finance.repository.js';
import type { EscrowRow, FinanceRefundRow } from './admin-finance.response.js';
import { toEscrowRow, toPageMeta, toRefundRow } from './admin-finance.service.js';
import type {
  CreateShippingAdjustmentDto,
  QueryRtoChargesDto,
  QueryShippingAdjustmentsDto,
} from './dto/index.js';
import {
  FinanceResourceNotFoundError,
  FinanceStateConflictError,
} from './errors/admin-finance.errors.js';
import { insertFinanceAudit } from './finance-audit.js';
import {
  FinanceOperationsRepository,
  rtoDebtKey,
  weightDebtKey,
  type RtoChargeDbRow,
  type ShippingAdjustmentDbRow,
} from './finance-operations.repository.js';
import type { RtoChargeRow, ShippingAdjustmentRow } from './finance-operations.response.js';

export interface RtoChargePage {
  items: RtoChargeRow[];
  meta: PaginationMeta;
}

export interface ShippingAdjustmentPage {
  items: ShippingAdjustmentRow[];
  meta: PaginationMeta;
}

/**
 * The finance desk's escrow freeze (Q50) and step 4d. Every write runs in
 * one `runAsAdmin` transaction with its audit row; money moves only through
 * `FinancialLedgerService` (plan/10 §4).
 */
@Injectable()
export class FinanceOperationsService {
  constructor(
    @Inject(FinanceOperationsRepository) private readonly repo: FinanceOperationsRepository,
    @Inject(AdminFinanceRepository) private readonly reads: AdminFinanceRepository,
    @Inject(FinancialLedgerService) private readonly ledger: FinancialLedgerService,
    @Inject(TransactionManager) private readonly txManager: TransactionManager,
  ) {}

  /* ------------------------------------------------------------ escrow Q50 */

  /** "Phong tỏa": `HOLDING → FROZEN`, with a reason in the audit row. */
  async freezeEscrow(subOrderId: string, reason: string, actorId: string): Promise<EscrowRow> {
    return this.txManager.runAsAdmin('finance:freeze-escrow', async (tx) => {
      const target = await this.repo.lockSubOrder(subOrderId, tx);
      if (target === undefined) throw new FinanceResourceNotFoundError('SubOrder', subOrderId);
      if (target.status === 'PENDING_PAYMENT' || target.status === 'CANCELLED') {
        throw new FinanceStateConflictError('Đơn con chưa có tiền ký quỹ để phong tỏa', {
          status: target.status,
        });
      }
      if (target.escrowStatus !== 'HOLDING' || target.payoutStatus === 'PAID') {
        throw new FinanceStateConflictError('Chỉ phong tỏa được ký quỹ đang tạm giữ', {
          escrowStatus: target.escrowStatus,
          payoutStatus: target.payoutStatus,
        });
      }

      await this.repo.setEscrowStatus(subOrderId, 'HOLDING', 'FROZEN', tx);
      await insertFinanceAudit(tx, {
        actorId,
        vendorId: target.vendorId,
        action: FINANCE_AUDIT_ACTIONS.ESCROW_FROZEN,
        resourceType: 'SubOrder',
        resourceId: subOrderId,
        beforeState: { escrowStatus: 'HOLDING' },
        afterState: { escrowStatus: 'FROZEN', reason },
      });

      return this.escrowRow(subOrderId, tx);
    });
  }

  /**
   * "Mở phong tỏa": only a freeze the desk placed, and only while no refund
   * or dispute on the sub-order is open — those freezes are the dispute desk's.
   */
  async unfreezeEscrow(subOrderId: string, reason: string, actorId: string): Promise<EscrowRow> {
    return this.txManager.runAsAdmin('finance:unfreeze-escrow', async (tx) => {
      const target = await this.repo.lockSubOrder(subOrderId, tx);
      if (target === undefined) throw new FinanceResourceNotFoundError('SubOrder', subOrderId);
      if (target.escrowStatus !== 'FROZEN') {
        throw new FinanceStateConflictError('Ký quỹ không bị phong tỏa', {
          escrowStatus: target.escrowStatus,
        });
      }
      const latest = await this.repo.findLatestHoldAction(subOrderId, tx);
      if (latest !== FINANCE_AUDIT_ACTIONS.ESCROW_FROZEN) {
        throw new FinanceStateConflictError(
          'Ký quỹ đang đóng băng do tranh chấp hoặc hoàn tiền, kế toán không mở được',
        );
      }
      if ((await this.repo.countOpenClaims(subOrderId, tx)) > 0) {
        throw new FinanceStateConflictError(
          'Đơn con đang có yêu cầu hoàn tiền hoặc tranh chấp mở, chưa mở phong tỏa được',
        );
      }

      await this.repo.setEscrowStatus(subOrderId, 'FROZEN', 'HOLDING', tx);
      await insertFinanceAudit(tx, {
        actorId,
        vendorId: target.vendorId,
        action: FINANCE_AUDIT_ACTIONS.ESCROW_UNFROZEN,
        resourceType: 'SubOrder',
        resourceId: subOrderId,
        beforeState: { escrowStatus: 'FROZEN' },
        afterState: { escrowStatus: 'HOLDING', reason },
      });

      return this.escrowRow(subOrderId, tx);
    });
  }

  private async escrowRow(subOrderId: string, tx: Tx): Promise<EscrowRow> {
    const row = await this.reads.findEscrowRowById(subOrderId, tx);
    if (row === undefined) throw new FinanceResourceNotFoundError('SubOrder', subOrderId);
    return toEscrowRow(row);
  }

  /* ---------------------------------------------------- refund allocation */

  /** "Phân loại" and "Chi tiết phân bổ (Pro-rata)" of a refund (4d). */
  async allocateRefund(
    refundId: string,
    refundScope: RefundScopeValue,
    actorId: string,
  ): Promise<FinanceRefundRow> {
    return this.txManager.runAsAdmin('finance:allocate-refund', async (tx) => {
      const refund = await this.repo.lockRefund(refundId, tx);
      if (refund === undefined) throw new FinanceResourceNotFoundError('Refund', refundId);
      if (
        refund.subOrderId === null ||
        refund.payableMinor === null ||
        refund.commissionRateBps === null
      ) {
        throw new FinanceStateConflictError('Hoàn tiền không gắn đơn con, không phân bổ được');
      }
      if (refund.status === 'FAILED') {
        throw new FinanceStateConflictError('Hoàn tiền đã thất bại, không phân bổ');
      }
      if (refund.status === 'SUCCEEDED' && refund.vendorBorneMinor !== null) {
        throw new FinanceStateConflictError('Hoàn tiền đã chi xong và đã phân bổ, không sửa được');
      }

      const split = splitRefund({
        refundScope,
        amountMinor: refund.amountMinor,
        basisMinor: refund.payableMinor,
        commissionRateBps: refund.commissionRateBps,
      });

      await this.repo.updateRefundAllocation(refundId, { refundScope, ...split }, tx);
      await insertFinanceAudit(tx, {
        actorId,
        vendorId: refund.vendorId,
        action: FINANCE_AUDIT_ACTIONS.REFUND_ALLOCATED,
        resourceType: 'Refund',
        resourceId: refundId,
        beforeState: {
          refundScope: refund.refundScope,
          vendorBorneMinor: refund.vendorBorneMinor,
          platformBorneMinor: refund.platformBorneMinor,
        },
        afterState: { refundScope, ...split },
      });

      const row = await this.reads.findRefundRowById(refundId, tx);
      if (row === undefined) throw new FinanceResourceNotFoundError('Refund', refundId);
      return toRefundRow(row);
    });
  }

  /* ---------------------------------------------------------- RTO charges */

  async listRtoCharges(dto: QueryRtoChargesDto): Promise<RtoChargePage> {
    const { rows, total } = await this.txManager.runAsAdmin('finance:list-rto', (tx) =>
      this.repo.findRtoPage(
        {
          q: dto.q,
          recorded: dto.recorded === undefined ? undefined : dto.recorded === 'true',
          page: dto.page,
          limit: dto.limit,
        },
        tx,
      ),
    );
    return { items: rows.map(toRtoRow), meta: toPageMeta(dto.page, dto.limit, total) };
  }

  /** "Ghi nhận công nợ": the shop owes the return leg (`SHIPPING_DEBT_RETURN`). */
  async recordRtoDebt(shipmentId: string, actorId: string): Promise<RtoChargeRow> {
    return this.txManager.runAsAdmin('finance:record-rto-debt', async (tx) => {
      const charge = await this.repo.findRtoCharge(shipmentId, tx);
      if (charge === undefined) throw new FinanceResourceNotFoundError('Shipment', shipmentId);
      if (charge.shippingStatus !== 'RETURNED') {
        throw new FinanceStateConflictError('Kiện chưa hoàn về kho người bán');
      }
      const view = toRtoRow(charge);
      if (!view.isVendorLiable) {
        throw new FinanceStateConflictError(
          'Phí chiều về do đơn vị vận chuyển hoặc khách chịu, không ghi nợ gian hàng',
          { assessmentStatus: charge.assessmentStatus },
        );
      }
      if (view.debtRecordedAt !== null) {
        throw new FinanceStateConflictError('Công nợ chuyển hoàn đã được ghi nhận');
      }
      if (view.chargeMinor <= 0) {
        throw new FinanceStateConflictError('Kiện không có cước chiều về để ghi nợ');
      }

      await this.ledger.appendVendorEntry(tx, {
        vendorId: charge.vendorId,
        orderId: charge.orderId,
        subOrderId: charge.subOrderId,
        entryType: 'SHIPPING_DEBT_RETURN',
        direction: 'DEBIT',
        amountMinor: view.chargeMinor,
        dedupeKey: rtoDebtKey(shipmentId),
        description: `Ghi nợ cước chuyển hoàn kiện ${charge.trackingCode} (đơn ${charge.subOrderCode})`,
        metadata: { shipmentId, trackingCode: charge.trackingCode, recordedBy: actorId },
      });
      await insertFinanceAudit(tx, {
        actorId,
        vendorId: charge.vendorId,
        action: FINANCE_AUDIT_ACTIONS.RTO_DEBT_RECORDED,
        resourceType: 'Shipment',
        resourceId: shipmentId,
        afterState: { amountMinor: view.chargeMinor, assessmentStatus: charge.assessmentStatus },
      });

      const after = await this.repo.findRtoCharge(shipmentId, tx);
      if (after === undefined) throw new FinanceResourceNotFoundError('Shipment', shipmentId);
      return toRtoRow(after);
    });
  }

  /* ------------------------------------------------- shipping adjustments */

  async listShippingAdjustments(dto: QueryShippingAdjustmentsDto): Promise<ShippingAdjustmentPage> {
    const { rows, total } = await this.txManager.runAsAdmin('finance:list-adjustments', (tx) =>
      this.repo.findAdjustmentPage(
        { q: dto.q, status: dto.status, page: dto.page, limit: dto.limit },
        tx,
      ),
    );
    return { items: rows.map(toAdjustmentRow), meta: toPageMeta(dto.page, dto.limit, total) };
  }

  async createShippingAdjustment(
    dto: CreateShippingAdjustmentDto,
    actorId: string,
  ): Promise<ShippingAdjustmentRow> {
    return this.txManager.runAsAdmin('finance:create-adjustment', async (tx) => {
      const shipment = await this.repo.findShipment(dto.shipmentId, tx);
      if (shipment === undefined) {
        throw new FinanceResourceNotFoundError('Shipment', dto.shipmentId);
      }
      if (await this.repo.hasAdjustmentFor(dto.shipmentId, tx)) {
        throw new FinanceStateConflictError('Kiện này đã có bản ghi chênh lệch vận chuyển');
      }

      const id = await this.repo.insertAdjustment(
        {
          shipment,
          actualWeightGrams: dto.actualWeightGrams,
          actualFeeMinor: dto.actualFeeMinor,
          actualLengthMm: dto.actualLengthMm ?? null,
          actualWidthMm: dto.actualWidthMm ?? null,
          actualHeightMm: dto.actualHeightMm ?? null,
          createdByUserId: actorId,
        },
        tx,
      );
      await insertFinanceAudit(tx, {
        actorId,
        vendorId: shipment.vendorId,
        action: FINANCE_AUDIT_ACTIONS.SHIPPING_ADJUSTMENT_CREATED,
        resourceType: 'ShippingAdjustment',
        resourceId: id,
        afterState: {
          shipmentId: shipment.id,
          declaredFeeMinor: shipment.shippingFeeMinor,
          actualFeeMinor: dto.actualFeeMinor,
        },
      });

      return this.adjustmentRow(id, tx);
    });
  }

  /** "Khấu trừ": the shop owes the extra fee (`SHIPPING_DEBT_WEIGHT`). */
  async deductShippingAdjustment(id: string, actorId: string): Promise<ShippingAdjustmentRow> {
    return this.txManager.runAsAdmin('finance:deduct-adjustment', async (tx) => {
      const adjustment = await this.lockedAdjustment(id, tx);
      if (adjustment.status !== 'PENDING' && adjustment.status !== 'DISPUTED') {
        throw new FinanceStateConflictError('Chênh lệch đã được xử lý', {
          status: adjustment.status,
        });
      }
      if (adjustment.adjustmentMinor <= 0) {
        throw new FinanceStateConflictError(
          'Phí thực tế không cao hơn phí khai báo, không khấu trừ',
        );
      }

      await this.repo.updateAdjustmentStatus(
        id,
        ['PENDING', 'DISPUTED'],
        { status: 'DEDUCTED', resolvedByUserId: actorId },
        tx,
      );
      await this.ledger.appendVendorEntry(tx, {
        vendorId: adjustment.vendorId,
        orderId: adjustment.orderId,
        subOrderId: adjustment.subOrderId,
        entryType: 'SHIPPING_DEBT_WEIGHT',
        direction: 'DEBIT',
        amountMinor: adjustment.adjustmentMinor,
        dedupeKey: weightDebtKey(id),
        description: `Khấu trừ chênh lệch cước kiện ${adjustment.trackingCode} (đơn ${adjustment.subOrderCode})`,
        metadata: { shippingAdjustmentId: id, recordedBy: actorId },
      });
      await insertFinanceAudit(tx, {
        actorId,
        vendorId: adjustment.vendorId,
        action: FINANCE_AUDIT_ACTIONS.SHIPPING_ADJUSTMENT_DEDUCTED,
        resourceType: 'ShippingAdjustment',
        resourceId: id,
        beforeState: { status: adjustment.status },
        afterState: { status: 'DEDUCTED', amountMinor: adjustment.adjustmentMinor },
      });

      return this.adjustmentRow(id, tx);
    });
  }

  /** "Mở khiếu nại" with the carrier: `PENDING → DISPUTED`. */
  async disputeShippingAdjustment(
    id: string,
    note: string,
    actorId: string,
  ): Promise<ShippingAdjustmentRow> {
    return this.txManager.runAsAdmin('finance:dispute-adjustment', async (tx) => {
      const adjustment = await this.lockedAdjustment(id, tx);
      if (adjustment.status !== 'PENDING') {
        throw new FinanceStateConflictError('Chỉ khiếu nại được chênh lệch đang chờ xử lý', {
          status: adjustment.status,
        });
      }
      await this.repo.updateAdjustmentStatus(
        id,
        ['PENDING'],
        { status: 'DISPUTED', disputeNote: note },
        tx,
      );
      await insertFinanceAudit(tx, {
        actorId,
        vendorId: adjustment.vendorId,
        action: FINANCE_AUDIT_ACTIONS.SHIPPING_ADJUSTMENT_DISPUTED,
        resourceType: 'ShippingAdjustment',
        resourceId: id,
        beforeState: { status: adjustment.status },
        afterState: { status: 'DISPUTED', note },
      });
      return this.adjustmentRow(id, tx);
    });
  }

  /** "Miễn trừ": nobody is charged; the note lives in the audit row. */
  async waiveShippingAdjustment(
    id: string,
    note: string,
    actorId: string,
  ): Promise<ShippingAdjustmentRow> {
    return this.txManager.runAsAdmin('finance:waive-adjustment', async (tx) => {
      const adjustment = await this.lockedAdjustment(id, tx);
      if (adjustment.status !== 'PENDING' && adjustment.status !== 'DISPUTED') {
        throw new FinanceStateConflictError('Chênh lệch đã được xử lý', {
          status: adjustment.status,
        });
      }
      await this.repo.updateAdjustmentStatus(
        id,
        ['PENDING', 'DISPUTED'],
        { status: 'WAIVED', resolvedByUserId: actorId },
        tx,
      );
      await insertFinanceAudit(tx, {
        actorId,
        vendorId: adjustment.vendorId,
        action: FINANCE_AUDIT_ACTIONS.SHIPPING_ADJUSTMENT_WAIVED,
        resourceType: 'ShippingAdjustment',
        resourceId: id,
        beforeState: { status: adjustment.status },
        afterState: { status: 'WAIVED', note },
      });
      return this.adjustmentRow(id, tx);
    });
  }

  private async lockedAdjustment(id: string, tx: Tx): Promise<ShippingAdjustmentDbRow> {
    const row = await this.repo.findAdjustment(id, tx, { lock: true });
    if (row === undefined) throw new FinanceResourceNotFoundError('ShippingAdjustment', id);
    return row;
  }

  private async adjustmentRow(id: string, tx: Tx): Promise<ShippingAdjustmentRow> {
    const row = await this.repo.findAdjustment(id, tx);
    if (row === undefined) throw new FinanceResourceNotFoundError('ShippingAdjustment', id);
    return toAdjustmentRow(row);
  }
}

/**
 * Pro-rata split of a refund (DR-0045 §5): the platform gives back its
 * commission share (`amount × commission_rate_bps`, rounded down so the shop
 * never bears less than its share), the shop the rest. The base is the
 * sub-order's `payable_minor`. `PARTIAL` must be less than the base;
 * `FULL` may not exceed it.
 */
export function splitRefund(input: {
  refundScope: RefundScopeValue;
  amountMinor: number;
  basisMinor: number;
  commissionRateBps: number;
}): { prorataBasisMinor: number; vendorBorneMinor: number; platformBorneMinor: number } {
  const { refundScope, amountMinor, basisMinor, commissionRateBps } = input;
  if (amountMinor > basisMinor) {
    throw new FinanceStateConflictError('Số tiền hoàn lớn hơn giá trị đơn con', {
      amountMinor,
      basisMinor,
    });
  }
  if (refundScope === 'PARTIAL' && amountMinor === basisMinor) {
    throw new FinanceStateConflictError('Hoàn bằng toàn bộ đơn con: chọn bồi hoàn toàn phần');
  }
  const platformBorneMinor = Math.floor((amountMinor * commissionRateBps) / 10_000);
  return {
    prorataBasisMinor: basisMinor,
    vendorBorneMinor: amountMinor - platformBorneMinor,
    platformBorneMinor,
  };
}

/**
 * Who bears a returned parcel's return leg.
 * TODO(plan10-finance-rto-liability): the shop by default; not when the
 * dispute desk found the carrier at fault, nor when it charged the customer
 * (that charge is netted from the customer's refund, Pha 4f).
 */
export function isVendorLiableForRto(row: {
  assessmentStatus: string | null;
  customerChargeMinor: number | null;
}): boolean {
  if (row.assessmentStatus === 'CARRIER_FAULT') return false;
  if (row.assessmentStatus === 'CUSTOMER_FAULT' && (row.customerChargeMinor ?? 0) > 0) return false;
  return true;
}

export function toRtoRow(row: RtoChargeDbRow): RtoChargeRow {
  const returnFee = row.returnFeeMinor ?? 0;
  return {
    shipmentId: row.shipmentId,
    trackingCode: row.trackingCode,
    carrierCode: row.carrierCode,
    subOrderCode: row.subOrderCode,
    orderCode: row.orderCode,
    vendor: { id: row.vendorId, name: row.vendorName },
    outboundFeeMinor: row.outboundFeeMinor ?? row.shippingFeeMinor,
    returnFeeMinor: returnFee,
    chargeMinor: returnFee > 0 ? returnFee : row.shippingFeeMinor,
    assessmentStatus: row.assessmentStatus,
    isVendorLiable: isVendorLiableForRto(row),
    debtRecordedAt: row.debtRecordedAt?.toISOString() ?? null,
    debtAmountMinor: row.debtAmountMinor,
    returnedAt: row.returnedAt.toISOString(),
  };
}

export function toAdjustmentRow(row: ShippingAdjustmentDbRow): ShippingAdjustmentRow {
  return {
    id: row.id,
    shipmentId: row.shipmentId,
    trackingCode: row.trackingCode,
    carrierCode: row.carrierCode,
    subOrderCode: row.subOrderCode,
    vendor: { id: row.vendorId, name: row.vendorName },
    declared: {
      weightGrams: row.declaredWeightGrams,
      lengthMm: row.declaredLengthMm,
      widthMm: row.declaredWidthMm,
      heightMm: row.declaredHeightMm,
      feeMinor: row.declaredFeeMinor,
    },
    actual: {
      weightGrams: row.actualWeightGrams,
      lengthMm: row.actualLengthMm,
      widthMm: row.actualWidthMm,
      heightMm: row.actualHeightMm,
      feeMinor: row.actualFeeMinor,
    },
    adjustmentMinor: row.adjustmentMinor,
    status: row.status,
    disputeNote: row.disputeNote,
    resolvedAt: row.resolvedAt?.toISOString() ?? null,
    createdAt: row.createdAt.toISOString(),
  };
}
