import { randomBytes } from 'node:crypto';

import { Inject, Injectable } from '@nestjs/common';

import type { PaginationMeta } from '@repo/shared-types';

import { type Tx } from '@/core/database/drizzle.module.js';
import { TransactionManager } from '@/core/database/transaction.manager.js';
import { FinancialLedgerService } from '@/modules/payments/index.js';
import { insertVendorNotification } from '@/modules/user-profile/index.js';

import {
  ESCROW_HOLD_MS,
  FINANCE_AUDIT_ACTIONS,
  FINANCE_UTC_OFFSET_MS,
  MAX_PAYOUT_PERIOD_DAYS,
  MS_PER_DAY,
  XLSX_MIME_TYPE,
} from './admin-finance.constants.js';
import { toPageMeta } from './admin-finance.service.js';
import type {
  CancelPayoutBatchDto,
  CreatePayoutBatchDto,
  PayoutApprovalDto,
  QueryPayoutBatchesDto,
} from './dto/index.js';
import {
  FinanceInvalidPeriodError,
  FinanceResourceNotFoundError,
  FinanceStateConflictError,
} from './errors/admin-finance.errors.js';
import { buildXlsx } from './export/xlsx-writer.js';
import { insertFinanceAudit, maskAccount } from './finance-audit.js';
import {
  FinancePayoutsRepository,
  type BeneficiaryRow,
  type EligibleSubOrderRow,
  type NewItemInput,
  type PayoutBatchDbRow,
  type PayoutItemDbRow,
  type Window,
} from './finance-payouts.repository.js';
import type {
  FinanceFile,
  PayoutBatchDetail,
  PayoutBatchView,
  PayoutItemView,
  PayoutStatement,
} from './finance-payouts.response.js';

export interface PayoutBatchPage {
  items: PayoutBatchView[];
  meta: PaginationMeta;
}

/**
 * "Đối soát & Chi trả" (step 4c, DR-0045 §7).
 *
 * DRAFT (drawn) → PENDING_APPROVAL (figures locked) → APPROVED (some lines
 * paid) → PAID (no line left open). "Xác nhận & Chuyển tiền" pays approved
 * lines in the same transaction: each sub-order's escrow is released and the
 * payout booked by `FinancialLedgerService`, exactly as the escrow scheduler
 * does, with the payment order code as the bank reference.
 */
@Injectable()
export class FinancePayoutsService {
  constructor(
    @Inject(FinancePayoutsRepository) private readonly repo: FinancePayoutsRepository,
    @Inject(FinancialLedgerService) private readonly ledger: FinancialLedgerService,
    @Inject(TransactionManager) private readonly txManager: TransactionManager,
  ) {}

  async listBatches(dto: QueryPayoutBatchesDto): Promise<PayoutBatchPage> {
    const { rows, total } = await this.txManager.runAsAdmin('finance:list-payout-batches', (tx) =>
      this.repo.findBatchPage({ status: dto.status, page: dto.page, limit: dto.limit }, tx),
    );
    return { items: rows.map(toBatchView), meta: toPageMeta(dto.page, dto.limit, total) };
  }

  async getBatch(id: string): Promise<PayoutBatchDetail> {
    return this.txManager.runAsAdmin('finance:get-payout-batch', (tx) => this.detail(id, tx));
  }

  /** "Lập kỳ": draw every eligible sub-order delivered in the period. */
  async createBatch(dto: CreatePayoutBatchDto, actorId: string): Promise<PayoutBatchDetail> {
    return this.txManager.runAsAdmin('finance:create-payout-batch', async (tx) => {
      const existing = await this.repo.findLiveBatchCode(dto.periodStart, dto.periodEnd, tx);
      if (existing !== undefined) {
        throw new FinanceStateConflictError(
          `Kỳ này đã có đợt chi trả ${existing}. Hãy chọn khoảng ngày khác`,
          { batchCode: existing },
        );
      }
      const batch = await this.drawBatch(dto, actorId, tx);
      if (batch === null) {
        throw new FinanceStateConflictError('Không có đơn con nào đủ điều kiện chi trả trong kỳ');
      }
      return this.detail(batch.id, tx);
    });
  }

  /**
   * The batch the system draws on a payout day (DR-0066). A period that already
   * has a batch is left alone even when that batch was cancelled: cancelling is
   * the accountant's decision. Returns the batch code, or `null` for no batch.
   */
  async createAutomaticBatch(period: {
    periodStart: string;
    periodEnd: string;
  }): Promise<string | null> {
    return this.txManager.runAsAdmin('finance:auto-payout-batch', async (tx) => {
      if (await this.repo.hasBatchForPeriod(period.periodStart, period.periodEnd, tx)) return null;
      const batch = await this.drawBatch(
        { ...period, note: 'Hệ thống tự lập kỳ, chờ kế toán duyệt' },
        null,
        tx,
      );
      return batch?.batchCode ?? null;
    });
  }

  private async drawBatch(
    dto: CreatePayoutBatchDto,
    actorId: string | null,
    tx: Tx,
  ): Promise<{ id: string; batchCode: string } | null> {
    const window = payoutWindow(dto.periodStart, dto.periodEnd);
    const holdCutoff = new Date(Date.now() - ESCROW_HOLD_MS);
    const eligible = await this.repo.findEligibleSubOrders(window, holdCutoff, tx);
    if (eligible.length === 0) return null;

    const vendorIds = [...new Set(eligible.map((row) => row.vendorId))];
    const beneficiaries = await this.repo.findBeneficiaries(vendorIds, tx);
    const debts = await this.repo.lockOutstandingDebts(vendorIds, tx);
    const items = groupIntoItems(eligible, beneficiaries, debts);
    const totalNetMinor = items.reduce((sum, item) => sum + item.netAmountMinor, 0);
    const totalDeductionMinor = items.reduce((sum, item) => sum + item.deductionAmountMinor, 0);
    const batchCode = newBatchCode(dto.periodEnd);

    const id = await this.repo.insertBatch(
      {
        batchCode,
        periodStart: dto.periodStart,
        periodEnd: dto.periodEnd,
        itemCount: items.length,
        totalNetMinor,
        note: dto.note ?? null,
        createdByUserId: actorId,
      },
      tx,
    );
    await this.repo.insertItems(id, items, tx);
    await this.repo.setSubOrdersPayoutStatus(
      eligible.map((row) => row.subOrderId),
      ['HOLDING', 'ELIGIBLE'],
      'PROCESSING',
      tx,
    );
    await insertFinanceAudit(tx, {
      actorId,
      vendorId: null,
      action: FINANCE_AUDIT_ACTIONS.PAYOUT_BATCH_CREATED,
      resourceType: 'PayoutBatch',
      resourceId: id,
      afterState: {
        periodStart: dto.periodStart,
        periodEnd: dto.periodEnd,
        itemCount: items.length,
        subOrderCount: eligible.length,
        totalNetMinor,
        totalDeductionMinor,
      },
    });
    return { id, batchCode };
  }

  /** "Khoá số liệu": `DRAFT → PENDING_APPROVAL`. */
  async lockBatch(id: string, actorId: string): Promise<PayoutBatchDetail> {
    return this.txManager.runAsAdmin('finance:lock-payout-batch', async (tx) => {
      const batch = await this.batchOrThrow(id, tx, true);
      if (batch.status !== 'DRAFT') {
        throw new FinanceStateConflictError('Chỉ khoá số liệu được kỳ đang ở bản nháp', {
          status: batch.status,
        });
      }
      await this.repo.lockBatchFigures(id, actorId, tx);
      await insertFinanceAudit(tx, {
        actorId,
        vendorId: null,
        action: FINANCE_AUDIT_ACTIONS.PAYOUT_BATCH_LOCKED,
        resourceType: 'PayoutBatch',
        resourceId: id,
        beforeState: { status: 'DRAFT' },
        afterState: { status: 'PENDING_APPROVAL' },
      });
      return this.detail(id, tx);
    });
  }

  /**
   * "Duyệt chi" for one line or many. `APPROVE` pays; `HOLD` parks with a
   * note. All-or-nothing: one line that cannot be paid refuses the request.
   */
  async decide(id: string, dto: PayoutApprovalDto, actorId: string): Promise<PayoutBatchDetail> {
    return this.txManager.runAsAdmin('finance:approve-payout-items', async (tx) => {
      const batch = await this.batchOrThrow(id, tx, true);
      if (batch.status !== 'PENDING_APPROVAL' && batch.status !== 'APPROVED') {
        throw new FinanceStateConflictError('Kỳ chưa khoá số liệu hoặc đã đóng', {
          status: batch.status,
        });
      }

      const itemIds = [...new Set(dto.itemIds)];
      const items = await this.repo.lockItems(id, itemIds, tx);
      if (items.length !== itemIds.length) {
        throw new FinanceResourceNotFoundError('PayoutItem');
      }
      const closed = items.filter((item) => item.status !== 'PENDING' && item.status !== 'ON_HOLD');
      if (closed.length > 0) {
        throw new FinanceStateConflictError('Có dòng đã được chi hoặc đã đóng', {
          itemIds: closed.map((item) => item.id),
        });
      }

      if (dto.decision === 'HOLD') {
        await this.repo.markItemsStatus(itemIds, 'ON_HOLD', dto.note ?? '', tx);
        for (const item of items) {
          await insertFinanceAudit(tx, {
            actorId,
            vendorId: item.vendorId,
            action: FINANCE_AUDIT_ACTIONS.PAYOUT_ITEM_HELD,
            resourceType: 'PayoutItem',
            resourceId: item.id,
            beforeState: { status: item.status },
            afterState: { status: 'ON_HOLD', note: dto.note ?? null },
          });
        }
        return this.detail(id, tx);
      }

      const incomplete = items.filter((item) => !isBeneficiaryComplete(item));
      if (incomplete.length > 0) {
        throw new FinanceStateConflictError('Có gian hàng chưa đủ thông tin tài khoản thụ hưởng', {
          itemIds: incomplete.map((item) => item.id),
        });
      }

      const now = new Date();
      for (const item of items) {
        await this.payItem(batch, item, actorId, now, tx);
      }
      await this.repo.settleBatchStatus(id, actorId, tx);

      // Figma 287:14345 promises an emailed payment order (PDF) to each shop;
      // there is no PDF renderer yet. TODO(plan10-finance-payment-order-email)
      return this.detail(id, tx);
    });
  }

  private async payItem(
    batch: PayoutBatchDbRow,
    item: PayoutItemDbRow,
    actorId: string,
    at: Date,
    tx: Tx,
  ): Promise<void> {
    const paymentOrderCode = paymentOrderCodeOf(batch.batchCode, item.id);
    const lines = await this.repo.lockLineSubOrders(item.id, tx);
    const frozen = lines.filter(
      ({ subOrder }) =>
        subOrder.escrowStatus !== 'HOLDING' || subOrder.payoutStatus !== 'PROCESSING',
    );
    if (frozen.length > 0) {
      throw new FinanceStateConflictError(
        'Có đơn con bị phong tỏa hoặc đổi trạng thái sau khi lập kỳ: tạm giữ dòng này',
        { itemId: item.id, subOrderCodes: frozen.map(({ subOrder }) => subOrder.subOrderCode) },
      );
    }

    const shares = await this.repo.findRefundShares(
      lines.map(({ subOrder }) => subOrder.id),
      tx,
    );
    // The shop's debt comes off its sub-orders in turn until it is used up.
    let deductionLeftMinor = item.deductionAmountMinor;
    for (const { subOrder: fullSubOrder, order } of lines) {
      const share = shares.get(fullSubOrder.id);
      const subOrder = share === undefined ? fullSubOrder : netOfRefund(fullSubOrder, share);
      await this.repo.markSubOrderPaid(subOrder.id, tx);
      await this.ledger.recordSubOrderEscrowRelease(tx, { order, subOrder });
      if (share !== undefined) {
        const refundedMinor = share.vendorBorneMinor + share.platformBorneMinor;
        if (refundedMinor > 0) {
          // The sale was booked whole; the partial refund comes off the shop's balance.
          await this.ledger.appendVendorEntry(tx, {
            vendorId: subOrder.vendorId,
            orderId: subOrder.orderId,
            subOrderId: subOrder.id,
            entryType: 'REFUND',
            direction: 'DEBIT',
            amountMinor: refundedMinor,
            dedupeKey: `VENDOR_REFUND:SUB_ORDER:${subOrder.id}`,
            description: `Hoàn tiền một phần cho khách đơn ${subOrder.subOrderCode} (đã trả lại hoa hồng ${String(share.platformBorneMinor)}₫)`,
            metadata: { ...share },
          });
        }
      }
      const deductionMinor = Math.min(deductionLeftMinor, subOrder.vendorNetEarningMinor);
      deductionLeftMinor -= deductionMinor;
      await this.ledger.recordVendorPayout(tx, {
        subOrder,
        deductionMinor,
        bankTransferRef: paymentOrderCode,
        recipientBankSnapshot: {
          bankCode: item.beneficiaryBankCode,
          bankName: item.beneficiaryBankName,
          accountNumberMasked: maskAccount(item.beneficiaryAccountNumber),
          accountHolder: item.beneficiaryAccountHolder,
          payoutBatchCode: batch.batchCode,
        },
      });
    }

    if (deductionLeftMinor > 0) {
      throw new FinanceStateConflictError(
        'Tiền hàng còn lại không đủ cấn trừ nợ cước: huỷ kỳ và lập lại',
        { itemId: item.id },
      );
    }

    await this.repo.markItemPaid(item.id, { paymentOrderCode, userId: actorId, at }, tx);
    await insertVendorNotification(tx, item.vendorId, {
      event: 'PAYOUT_PAID',
      paymentOrderCode,
      netAmountMinor: item.netAmountMinor,
      deductionAmountMinor: item.deductionAmountMinor,
    });
    await insertFinanceAudit(tx, {
      actorId,
      vendorId: item.vendorId,
      action: FINANCE_AUDIT_ACTIONS.PAYOUT_ITEM_PAID,
      resourceType: 'PayoutItem',
      resourceId: item.id,
      beforeState: { status: item.status },
      afterState: {
        status: 'PAID',
        paymentOrderCode,
        netAmountMinor: item.netAmountMinor,
        deductionAmountMinor: item.deductionAmountMinor,
        subOrderCount: lines.length,
      },
    });
  }

  /** "Huỷ kỳ": only while nothing is paid; the sub-orders go back to the pool. */
  async cancelBatch(
    id: string,
    dto: CancelPayoutBatchDto,
    actorId: string,
  ): Promise<PayoutBatchDetail> {
    return this.txManager.runAsAdmin('finance:cancel-payout-batch', async (tx) => {
      const batch = await this.batchOrThrow(id, tx, true);
      if (batch.status !== 'DRAFT' && batch.status !== 'PENDING_APPROVAL') {
        throw new FinanceStateConflictError('Kỳ đã có dòng được chi, không huỷ được', {
          status: batch.status,
        });
      }

      const subOrderIds = await this.repo.findLineSubOrderIds(id, tx);
      await this.repo.setSubOrdersPayoutStatus(subOrderIds, ['PROCESSING'], 'HOLDING', tx);
      await this.repo.deleteBatchLines(id, tx);
      await this.repo.cancelBatch(id, dto.note, tx);
      await insertFinanceAudit(tx, {
        actorId,
        vendorId: null,
        action: FINANCE_AUDIT_ACTIONS.PAYOUT_BATCH_CANCELLED,
        resourceType: 'PayoutBatch',
        resourceId: id,
        beforeState: {
          status: batch.status,
          itemCount: batch.itemCount,
          totalNetMinor: batch.totalNetMinor,
        },
        afterState: { status: 'CANCELLED', note: dto.note, releasedSubOrders: subOrderIds.length },
      });
      return this.detail(id, tx);
    });
  }

  async getStatement(batchId: string, itemId: string): Promise<PayoutStatement> {
    return this.txManager.runAsAdmin('finance:get-payout-statement', async (tx) => {
      const detail = await this.detail(batchId, tx);
      const item = detail.items.find((candidate) => candidate.id === itemId);
      if (item === undefined) throw new FinanceResourceNotFoundError('PayoutItem', itemId);
      const lines = await this.repo.findStatement(itemId, tx);
      return {
        batch: detail.batch,
        item,
        lines: lines.map((line) => ({
          ...line,
          deliveredAt: line.deliveredAt?.toISOString() ?? null,
        })),
      };
    });
  }

  /** The bank-transfer sheet: full account numbers, for the bank's portal. */
  async exportBatch(id: string): Promise<FinanceFile> {
    return this.txManager.runAsAdmin('finance:export-payout-batch', async (tx) => {
      const batch = await this.batchOrThrow(id, tx, false);
      const items = await this.repo.findItems(id, tx);
      const content = buildXlsx({
        name: batch.batchCode,
        header: [
          'STT',
          'Gian hàng',
          'Mã ngân hàng',
          'Ngân hàng',
          'Số tài khoản',
          'Chủ tài khoản',
          'Số đơn',
          'Doanh thu (đ)',
          'Phí dịch vụ (đ)',
          'Khấu trừ (đ)',
          'Thực nhận (đ)',
          'Trạng thái',
          'Mã lệnh chi',
        ],
        rows: items.map((item, index) => [
          index + 1,
          item.vendorName,
          item.beneficiaryBankCode,
          item.beneficiaryBankName,
          item.beneficiaryAccountNumber,
          item.beneficiaryAccountHolder,
          item.orderCount,
          item.grossAmountMinor,
          item.commissionAmountMinor,
          item.deductionAmountMinor,
          item.netAmountMinor,
          item.status,
          item.paymentOrderCode,
        ]),
        widths: [6, 32, 12, 24, 20, 26, 8, 16, 16, 14, 16, 12, 28],
      });
      return {
        fileName: `${batch.batchCode}.xlsx`,
        mimeType: XLSX_MIME_TYPE,
        contentBase64: content.toString('base64'),
        rowCount: items.length,
      };
    });
  }

  /** "Sao kê" of one line by sub-order. TODO(plan10-finance-statement-pdf): PDF. */
  async exportStatement(batchId: string, itemId: string): Promise<FinanceFile> {
    const statement = await this.getStatement(batchId, itemId);
    const content = buildXlsx({
      name: 'Sao ke',
      header: [
        'STT',
        'Mã đơn con',
        'Mã đơn',
        'Ngày giao',
        'Giá trị hàng (đ)',
        'Tỷ lệ phí (%)',
        'Phí dịch vụ (đ)',
        'Thực nhận (đ)',
      ],
      rows: statement.lines
        .map((line, index) => [
          index + 1,
          line.subOrderCode,
          line.orderCode,
          line.deliveredAt === null ? null : line.deliveredAt.slice(0, 10),
          line.subOrderValueMinor,
          line.commissionRateBps / 100,
          line.commissionAmountMinor,
          line.netAmountMinor,
        ])
        .concat(
          statement.item.deductionAmountMinor === 0
            ? []
            : [
                [
                  null,
                  'Cấn trừ nợ cước vận chuyển',
                  null,
                  null,
                  null,
                  null,
                  null,
                  -statement.item.deductionAmountMinor,
                ],
              ],
        ),
      widths: [6, 22, 22, 12, 16, 12, 16, 16],
    });
    const slug = statement.item.vendor.name
      .normalize('NFD')
      .replace(/[̀-ͯ]/g, '')
      .replace(/đ/g, 'd')
      .replace(/Đ/g, 'D')
      .replace(/[^A-Za-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 40);
    return {
      fileName: `${statement.batch.batchCode}-${slug === '' ? 'sao-ke' : slug}.xlsx`,
      mimeType: XLSX_MIME_TYPE,
      contentBase64: content.toString('base64'),
      rowCount: statement.lines.length,
    };
  }

  private async batchOrThrow(id: string, tx: Tx, lock: boolean): Promise<PayoutBatchDbRow> {
    const batch = await this.repo.findBatch(id, tx, { lock });
    if (batch === undefined) throw new FinanceResourceNotFoundError('PayoutBatch', id);
    return batch;
  }

  private async detail(id: string, tx: Tx): Promise<PayoutBatchDetail> {
    const batch = await this.batchOrThrow(id, tx, false);
    const items = await this.repo.findItems(id, tx);
    return { batch: toBatchView(batch), items: items.map(toItemView) };
  }
}

/**
 * `[00:00 of periodStart, 00:00 of the day after periodEnd)` in
 * `Asia/Ho_Chi_Minh`, as UTC instants.
 */
export function payoutWindow(periodStart: string, periodEnd: string): Window {
  const start = Date.parse(`${periodStart}T00:00:00.000Z`);
  const end = Date.parse(`${periodEnd}T00:00:00.000Z`);
  if (Number.isNaN(start) || Number.isNaN(end)) {
    throw new FinanceInvalidPeriodError('Ngày của kỳ chi trả không hợp lệ');
  }
  if (end < start) {
    throw new FinanceInvalidPeriodError('Ngày kết thúc kỳ phải sau ngày bắt đầu');
  }
  if ((end - start) / MS_PER_DAY + 1 > MAX_PAYOUT_PERIOD_DAYS) {
    throw new FinanceInvalidPeriodError(
      `Một kỳ chi trả dài tối đa ${String(MAX_PAYOUT_PERIOD_DAYS)} ngày`,
    );
  }
  return {
    from: new Date(start - FINANCE_UTC_OFFSET_MS),
    to: new Date(end + MS_PER_DAY - FINANCE_UTC_OFFSET_MS),
  };
}

/**
 * One line per shop. The shop's shipping debt comes off the transfer, down to
 * zero at most; the rest waits for the next batch (DR-0066). The CHECK
 * `net = gross − commission − deduction` holds.
 */
export function groupIntoItems(
  rows: readonly EligibleSubOrderRow[],
  beneficiaries: readonly BeneficiaryRow[],
  debts: ReadonlyMap<string, number> = new Map(),
): NewItemInput[] {
  const byVendor = new Map<string, NewItemInput>();
  const accounts = new Map(beneficiaries.map((row) => [row.vendorId, row]));

  for (const row of rows) {
    const item = byVendor.get(row.vendorId) ?? {
      vendorId: row.vendorId,
      orderCount: 0,
      grossAmountMinor: 0,
      commissionAmountMinor: 0,
      deductionAmountMinor: 0,
      netAmountMinor: 0,
      beneficiary: accounts.get(row.vendorId),
      subOrders: [],
    };
    item.orderCount += 1;
    item.commissionAmountMinor += row.commissionAmountMinor;
    item.netAmountMinor += row.vendorNetEarningMinor;
    item.grossAmountMinor = item.netAmountMinor + item.commissionAmountMinor;
    item.subOrders.push({ subOrderId: row.subOrderId, netAmountMinor: row.vendorNetEarningMinor });
    byVendor.set(row.vendorId, item);
  }

  return [...byVendor.values()].map((item) => {
    const deductionAmountMinor = Math.min(debts.get(item.vendorId) ?? 0, item.netAmountMinor);
    return {
      ...item,
      deductionAmountMinor,
      netAmountMinor: item.netAmountMinor - deductionAmountMinor,
    };
  });
}

export function isBeneficiaryComplete(item: {
  beneficiaryBankCode: string | null;
  beneficiaryAccountNumber: string | null;
  beneficiaryAccountHolder: string | null;
}): boolean {
  return [
    item.beneficiaryBankCode,
    item.beneficiaryAccountNumber,
    item.beneficiaryAccountHolder,
  ].every((value) => value !== null && value.trim() !== '');
}

/**
 * A package after a partial refund (DR-0057 B8, C1): escrow releases only
 * what is left, the shop's net loses its share and the commission the
 * platform's. The sale itself stays whole so the shop's ledger shows the refund.
 */
export function netOfRefund<
  T extends {
    payableMinor: number;
    vendorNetEarningMinor: number;
    commissionAmountMinor: number;
  },
>(subOrder: T, share: { vendorBorneMinor: number; platformBorneMinor: number }): T {
  return {
    ...subOrder,
    payableMinor: subOrder.payableMinor - share.vendorBorneMinor - share.platformBorneMinor,
    vendorNetEarningMinor: subOrder.vendorNetEarningMinor - share.vendorBorneMinor,
    commissionAmountMinor: subOrder.commissionAmountMinor - share.platformBorneMinor,
  };
}

/** `KCT-20261031-3F9A`: period end plus four random hex digits. */
export function newBatchCode(periodEnd: string): string {
  return `KCT-${periodEnd.replace(/-/g, '')}-${randomBytes(2).toString('hex').toUpperCase()}`;
}

/** "Mã lệnh chi": unique per line (`uq_payout_items_payment_order_code`). */
export function paymentOrderCodeOf(batchCode: string, itemId: string): string {
  return `UNC-${batchCode.replace(/^KCT-/, '')}-${itemId.replace(/-/g, '').slice(0, 8).toUpperCase()}`;
}

export function toBatchView(row: PayoutBatchDbRow): PayoutBatchView {
  return {
    id: row.id,
    batchCode: row.batchCode,
    periodStart: row.periodStart,
    periodEnd: row.periodEnd,
    status: row.status,
    itemCount: row.itemCount,
    totalNetMinor: row.totalNetMinor,
    paidNetMinor: row.paidNetMinor,
    pendingItemCount: row.pendingItemCount,
    currencyCode: row.currencyCode,
    lockedAt: row.lockedAt?.toISOString() ?? null,
    approvedAt: row.approvedAt?.toISOString() ?? null,
    paidAt: row.paidAt?.toISOString() ?? null,
    note: row.note,
    createdAt: row.createdAt.toISOString(),
  };
}

export function toItemView(row: PayoutItemDbRow): PayoutItemView {
  return {
    id: row.id,
    vendor: { id: row.vendorId, name: row.vendorName },
    status: row.status,
    orderCount: row.orderCount,
    grossAmountMinor: row.grossAmountMinor,
    commissionAmountMinor: row.commissionAmountMinor,
    deductionAmountMinor: row.deductionAmountMinor,
    netAmountMinor: row.netAmountMinor,
    beneficiary: {
      bankCode: row.beneficiaryBankCode,
      bankName: row.beneficiaryBankName,
      accountNumberMasked: maskAccount(row.beneficiaryAccountNumber),
      accountHolder: row.beneficiaryAccountHolder,
      isComplete: isBeneficiaryComplete(row),
    },
    paymentOrderCode: row.paymentOrderCode,
    approvedAt: row.approvedAt?.toISOString() ?? null,
    paidAt: row.paidAt?.toISOString() ?? null,
    note: row.note,
  };
}
