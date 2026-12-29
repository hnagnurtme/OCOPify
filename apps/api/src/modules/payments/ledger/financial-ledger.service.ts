import { createHash } from 'node:crypto';

import { Injectable } from '@nestjs/common';
import { asc, desc, eq, sql } from 'drizzle-orm';

import type { AppDatabase, Tx as DrizzleTx } from '@/core/database/drizzle.module.js';
import * as schema from '@/core/database/schema/index.js';

type Tx = DrizzleTx | AppDatabase;

export interface AppendFinancialLedgerInput {
  entryType: schema.FinancialLedgerEntryType;
  direction: schema.LedgerDirection;
  accountBucket: schema.FinancialAccountBucket;
  amountMinor: number;
  orderId?: string | null;
  subOrderId?: string | null;
  paymentId?: string | null;
  refundId?: string | null;
  vendorId?: string | null;
  buyerId?: string | null;
  webhookEventId?: string | null;
  provider?: schema.PaymentProviderCode | 'COD_BANK_PAYOUT' | 'VOUCHER' | null;
  providerTxnId?: string | null;
  bankReferenceCode?: string | null;
  counterpartySnapshot?: schema.PaymentStatementCounterparty | null;
  description: string;
  dedupeKey: string;
  /**
   * When the money moved. Omit it for live postings: the entry then takes the
   * current time. Only for replaying past movements (DR-0071); it is not part
   * of the hash, and the entry still goes to the end of the chain.
   */
  occurredAt?: Date | undefined;
}

export interface AppendVendorLedgerInput {
  vendorId: string;
  orderId?: string | null;
  subOrderId?: string | null;
  refundId?: string | null;
  entryType: schema.VendorLedgerEntryType;
  direction: schema.LedgerDirection;
  amountMinor: number;
  dedupeKey: string;
  description: string;
  metadata?: Record<string, unknown>;
  /** Same rule as `AppendFinancialLedgerInput.occurredAt`. */
  occurredAt?: Date | undefined;
}

const GENESIS_PREV_HASH = '0'.repeat(64);
const FINANCIAL_LEDGER_ADVISORY_LOCK_KEY = 2026101701;

@Injectable()
export class FinancialLedgerService {
  static computeEntryHash(params: {
    transactionRef: string;
    entryType: string;
    direction: string;
    accountBucket: string;
    amountMinor: number;
    balanceBeforeMinor: number;
    balanceAfterMinor: number;
    orderId: string | null;
    paymentId: string | null;
    dedupeKey: string;
    prevEntryHash: string;
  }): string {
    const canonicalPayload = [
      params.transactionRef,
      params.entryType,
      params.direction,
      params.accountBucket,
      String(params.amountMinor),
      String(params.balanceBeforeMinor),
      String(params.balanceAfterMinor),
      params.orderId ?? '',
      params.paymentId ?? '',
      params.dedupeKey,
      params.prevEntryHash,
    ].join('|');

    return createHash('sha256').update(canonicalPayload, 'utf8').digest('hex');
  }

  async appendFinancialEntry(
    tx: Tx,
    input: AppendFinancialLedgerInput,
  ): Promise<schema.FinancialLedgerEntry> {
    const [existing] = await tx
      .select()
      .from(schema.financialLedgerEntries)
      .where(eq(schema.financialLedgerEntries.dedupeKey, input.dedupeKey))
      .limit(1);

    if (existing) {
      return existing;
    }

    await tx.execute(sql`SELECT pg_advisory_xact_lock(${FINANCIAL_LEDGER_ADVISORY_LOCK_KEY})`);

    const [existingAfterLock] = await tx
      .select()
      .from(schema.financialLedgerEntries)
      .where(eq(schema.financialLedgerEntries.dedupeKey, input.dedupeKey))
      .limit(1);

    if (existingAfterLock) {
      return existingAfterLock;
    }

    const [latestGlobalEntry] = await tx
      .select({
        sequenceNo: schema.financialLedgerEntries.sequenceNo,
        entryHash: schema.financialLedgerEntries.entryHash,
      })
      .from(schema.financialLedgerEntries)
      .orderBy(desc(schema.financialLedgerEntries.sequenceNo))
      .limit(1);

    const [latestBucketEntry] = await tx
      .select({
        balanceAfterMinor: schema.financialLedgerEntries.balanceAfterMinor,
      })
      .from(schema.financialLedgerEntries)
      .where(eq(schema.financialLedgerEntries.accountBucket, input.accountBucket))
      .orderBy(desc(schema.financialLedgerEntries.sequenceNo))
      .limit(1);

    const balanceBeforeMinor = latestBucketEntry?.balanceAfterMinor ?? 0;
    const signedDelta = input.direction === 'CREDIT' ? input.amountMinor : -input.amountMinor;
    const balanceAfterMinor = balanceBeforeMinor + signedDelta;

    const prevEntryHash = latestGlobalEntry?.entryHash ?? GENESIS_PREV_HASH;
    const nextSeqHint = (latestGlobalEntry?.sequenceNo ?? 0) + 1;
    const dateStamp = (input.occurredAt ?? new Date()).toISOString().slice(0, 10).replace(/-/g, '');
    const transactionRef = `TXN-${dateStamp}-${String(nextSeqHint).padStart(6, '0')}`;

    const entryHash = FinancialLedgerService.computeEntryHash({
      transactionRef,
      entryType: input.entryType,
      direction: input.direction,
      accountBucket: input.accountBucket,
      amountMinor: input.amountMinor,
      balanceBeforeMinor,
      balanceAfterMinor,
      orderId: input.orderId ?? null,
      paymentId: input.paymentId ?? null,
      dedupeKey: input.dedupeKey,
      prevEntryHash,
    });

    const [inserted] = await tx
      .insert(schema.financialLedgerEntries)
      .values({
        transactionRef,
        entryType: input.entryType,
        direction: input.direction,
        accountBucket: input.accountBucket,
        amountMinor: input.amountMinor,
        currency: 'VND',
        balanceBeforeMinor,
        balanceAfterMinor,
        orderId: input.orderId ?? null,
        subOrderId: input.subOrderId ?? null,
        paymentId: input.paymentId ?? null,
        refundId: input.refundId ?? null,
        vendorId: input.vendorId ?? null,
        buyerId: input.buyerId ?? null,
        webhookEventId: input.webhookEventId ?? null,
        provider: input.provider ?? null,
        providerTxnId: input.providerTxnId ?? null,
        bankReferenceCode: input.bankReferenceCode ?? null,
        counterpartySnapshot: input.counterpartySnapshot ?? null,
        description: input.description,
        dedupeKey: input.dedupeKey,
        prevEntryHash,
        entryHash,
        ...(input.occurredAt === undefined ? {} : { occurredAt: input.occurredAt }),
      })
      .returning();

    if (!inserted) {
      throw new Error('Không thể ghi bút toán vào sổ cái tài chính.');
    }

    return inserted;
  }

  async appendVendorEntry(
    tx: Tx,
    input: AppendVendorLedgerInput,
  ): Promise<schema.VendorLedgerEntry> {
    const [existing] = await tx
      .select()
      .from(schema.vendorLedgerEntries)
      .where(eq(schema.vendorLedgerEntries.dedupeKey, input.dedupeKey))
      .limit(1);

    if (existing) {
      return existing;
    }

    await tx.execute(sql`SELECT pg_advisory_xact_lock(${FINANCIAL_LEDGER_ADVISORY_LOCK_KEY})`);

    const [latestVendorEntry] = await tx
      .select({
        balanceAfterMinor: schema.vendorLedgerEntries.balanceAfterMinor,
      })
      .from(schema.vendorLedgerEntries)
      .where(eq(schema.vendorLedgerEntries.vendorId, input.vendorId))
      .orderBy(desc(schema.vendorLedgerEntries.sequenceNo))
      .limit(1);

    const balanceBeforeMinor = latestVendorEntry?.balanceAfterMinor ?? 0;
    const signedDelta = input.direction === 'CREDIT' ? input.amountMinor : -input.amountMinor;
    const balanceAfterMinor = balanceBeforeMinor + signedDelta;

    const [inserted] = await tx
      .insert(schema.vendorLedgerEntries)
      .values({
        vendorId: input.vendorId,
        orderId: input.orderId ?? null,
        subOrderId: input.subOrderId ?? null,
        refundId: input.refundId ?? null,
        entryType: input.entryType,
        direction: input.direction,
        amountMinor: input.amountMinor,
        balanceBeforeMinor,
        balanceAfterMinor,
        dedupeKey: input.dedupeKey,
        description: input.description,
        metadata: input.metadata ?? {},
        ...(input.occurredAt === undefined ? {} : { createdAt: input.occurredAt }),
      })
      .returning();

    if (!inserted) {
      throw new Error('Không thể ghi bút toán vào sổ phụ Hợp tác xã.');
    }

    return inserted;
  }

  async recordOrderPaymentInEscrow(
    tx: Tx,
    params: {
      order: schema.Order;
      payment: schema.Payment;
      /** `null` for a payment with no gateway event behind it (DR-0071). */
      webhookEventId: string | null;
      bankStatementDetails: schema.PaymentStatementCounterparty;
      occurredAt?: Date | undefined;
    },
  ): Promise<schema.FinancialLedgerEntry> {
    return this.appendFinancialEntry(tx, {
      occurredAt: params.occurredAt,
      entryType: 'PAYMENT_IN_ESCROW',
      direction: 'CREDIT',
      accountBucket: 'PLATFORM_ESCROW',
      amountMinor: params.payment.amountMinor,
      orderId: params.order.id,
      paymentId: params.payment.id,
      buyerId: params.order.buyerId,
      webhookEventId: params.webhookEventId,
      provider: params.payment.provider,
      providerTxnId: params.payment.providerTxnId,
      bankReferenceCode: params.bankStatementDetails.bankReferenceCode ?? null,
      counterpartySnapshot: params.bankStatementDetails,
      description: `Thu tiền thanh toán đơn hàng ${params.order.orderCode} qua ${params.payment.provider} (${params.payment.method}) vào quỹ tạm giữ Escrow`,
      dedupeKey: `ESCROW_IN:ORDER:${params.order.id}:PAYMENT:${params.payment.id}`,
    });
  }

  async recordSubOrderEscrowRelease(
    tx: Tx,
    params: {
      order: schema.Order;
      subOrder: schema.SubOrder;
      occurredAt?: Date | undefined;
    },
  ): Promise<void> {
    const { order, subOrder } = params;
    const commissionRatePercent = String(subOrder.commissionRateBps / 100);

    if (subOrder.payableMinor > 0) {
      await this.appendFinancialEntry(tx, {
        occurredAt: params.occurredAt,
        entryType: 'ESCROW_RELEASE_TO_VENDOR',
        direction: 'DEBIT',
        accountBucket: 'PLATFORM_ESCROW',
        amountMinor: subOrder.payableMinor,
        orderId: order.id,
        subOrderId: subOrder.id,
        vendorId: subOrder.vendorId,
        buyerId: order.buyerId,
        description: `Giải ngân quỹ Escrow cho đơn hàng con ${subOrder.subOrderCode}`,
        dedupeKey: `ESCROW_RELEASE:SUB_ORDER:${subOrder.id}`,
      });
    }

    const totalPlatformSubsidy =
      subOrder.platformDiscountAllocatedMinor + subOrder.shippingDiscountAllocatedMinor;
    if (totalPlatformSubsidy > 0) {
      await this.appendFinancialEntry(tx, {
        occurredAt: params.occurredAt,
        entryType: 'VOUCHER_SUBSIDY',
        direction: 'CREDIT',
        accountBucket: 'PLATFORM_PROMOTION_EXPENSE',
        amountMinor: totalPlatformSubsidy,
        orderId: order.id,
        subOrderId: subOrder.id,
        vendorId: subOrder.vendorId,
        buyerId: order.buyerId,
        description: `Sàn OCOPify tài trợ Voucher phân bổ cho đơn con ${subOrder.subOrderCode}`,
        dedupeKey: `VOUCHER_SUBSIDY:SUB_ORDER:${subOrder.id}`,
      });
    }

    if (subOrder.vendorNetEarningMinor > 0) {
      await this.appendFinancialEntry(tx, {
        occurredAt: params.occurredAt,
        entryType: 'ESCROW_RELEASE_TO_VENDOR',
        direction: 'CREDIT',
        accountBucket: 'VENDOR_PAYABLE',
        amountMinor: subOrder.vendorNetEarningMinor,
        orderId: order.id,
        subOrderId: subOrder.id,
        vendorId: subOrder.vendorId,
        buyerId: order.buyerId,
        description: `Ghi có doanh thu thuần phải trả HTX cho đơn con ${subOrder.subOrderCode}`,
        dedupeKey: `VENDOR_PAYABLE_CREDIT:SUB_ORDER:${subOrder.id}`,
      });
    }

    if (subOrder.commissionAmountMinor > 0) {
      await this.appendFinancialEntry(tx, {
        occurredAt: params.occurredAt,
        entryType: 'PLATFORM_COMMISSION',
        direction: 'CREDIT',
        accountBucket: 'PLATFORM_REVENUE',
        amountMinor: subOrder.commissionAmountMinor,
        orderId: order.id,
        subOrderId: subOrder.id,
        vendorId: subOrder.vendorId,
        buyerId: order.buyerId,
        description: `Thu phí hoa hồng sàn (${commissionRatePercent}%) từ đơn con ${subOrder.subOrderCode}`,
        dedupeKey: `PLATFORM_COMMISSION:SUB_ORDER:${subOrder.id}`,
      });
    }

    if (subOrder.shippingFeeMinor > 0) {
      await this.appendFinancialEntry(tx, {
        occurredAt: params.occurredAt,
        entryType: 'SHIPPING_CLEARING',
        direction: 'CREDIT',
        accountBucket: 'PLATFORM_SHIPPING_CLEARING',
        amountMinor: subOrder.shippingFeeMinor,
        orderId: order.id,
        subOrderId: subOrder.id,
        vendorId: subOrder.vendorId,
        buyerId: order.buyerId,
        description: `Kết chuyển phí vận chuyển kiện hàng ${subOrder.subOrderCode}`,
        dedupeKey: `SHIPPING_CLEARING:SUB_ORDER:${subOrder.id}`,
      });
    }

    if (subOrder.subOrderValueMinor > 0) {
      await this.appendVendorEntry(tx, {
        occurredAt: params.occurredAt,
        vendorId: subOrder.vendorId,
        orderId: order.id,
        subOrderId: subOrder.id,
        entryType: 'SALE',
        direction: 'CREDIT',
        amountMinor: subOrder.subOrderValueMinor,
        dedupeKey: `VENDOR_SALE:SUB_ORDER:${subOrder.id}`,
        description: `Doanh thu bán hàng đơn ${subOrder.subOrderCode} (sau chiết khấu voucher HTX)`,
        metadata: {
          rawSubtotalMinor: subOrder.rawSubtotalMinor,
          vendorDiscountMinor: subOrder.vendorDiscountMinor,
          platformDiscountAllocatedMinor: subOrder.platformDiscountAllocatedMinor,
        },
      });
    }

    if (subOrder.commissionAmountMinor > 0) {
      await this.appendVendorEntry(tx, {
        occurredAt: params.occurredAt,
        vendorId: subOrder.vendorId,
        orderId: order.id,
        subOrderId: subOrder.id,
        entryType: 'COMMISSION',
        direction: 'DEBIT',
        amountMinor: subOrder.commissionAmountMinor,
        dedupeKey: `VENDOR_COMMISSION:SUB_ORDER:${subOrder.id}`,
        description: `Khấu trừ phí hoa hồng sàn (${commissionRatePercent}%) đơn ${subOrder.subOrderCode}`,
        metadata: {
          commissionRateBps: subOrder.commissionRateBps,
        },
      });
    }
  }

  async recordCustomerRefundOut(
    tx: Tx,
    params: {
      order: schema.Order;
      subOrder?: schema.SubOrder | null;
      refund: schema.Refund;
      occurredAt?: Date | undefined;
    },
  ): Promise<void> {
    await this.appendFinancialEntry(tx, {
      occurredAt: params.occurredAt,
      entryType: 'REFUND_OUT',
      direction: 'DEBIT',
      accountBucket: 'PLATFORM_ESCROW',
      amountMinor: params.refund.amountMinor,
      orderId: params.order.id,
      subOrderId: params.subOrder?.id ?? null,
      paymentId: params.refund.paymentId,
      refundId: params.refund.id,
      vendorId: params.subOrder?.vendorId ?? null,
      buyerId: params.order.buyerId,
      provider: params.refund.provider,
      description: `Trích quỹ Escrow hoàn tiền mã ${params.refund.refundCode} (Lý do: ${params.refund.reason})`,
      dedupeKey: `ESCROW_REFUND_DEBIT:REFUND:${params.refund.id}`,
    });

    await this.appendFinancialEntry(tx, {
      occurredAt: params.occurredAt,
      entryType: 'REFUND_OUT',
      direction: 'CREDIT',
      accountBucket: 'CUSTOMER_REFUND',
      amountMinor: params.refund.amountMinor,
      orderId: params.order.id,
      subOrderId: params.subOrder?.id ?? null,
      paymentId: params.refund.paymentId,
      refundId: params.refund.id,
      vendorId: params.subOrder?.vendorId ?? null,
      buyerId: params.order.buyerId,
      provider: params.refund.provider,
      description: `Hoàn tiền cho khách hàng mã ${params.refund.refundCode} đơn ${params.order.orderCode}`,
      dedupeKey: `CUSTOMER_REFUND_CREDIT:REFUND:${params.refund.id}`,
    });
  }

  async recordCodCollectedByCarrier(
    tx: Tx,
    params: {
      order: schema.Order;
      subOrder: schema.SubOrder;
      shipment: schema.Shipment;
      codAmountMinor: number;
      occurredAt?: Date | undefined;
    },
  ): Promise<void> {
    if (params.codAmountMinor <= 0) return;

    // Ghi Nợ (DEBIT) CARRIER_RECEIVABLE - Phải thu từ đơn vị vận chuyển
    await this.appendFinancialEntry(tx, {
      occurredAt: params.occurredAt,
      entryType: 'COD_COLLECTED_BY_CARRIER',
      direction: 'DEBIT',
      accountBucket: 'CARRIER_RECEIVABLE',
      amountMinor: params.codAmountMinor,
      orderId: params.order.id,
      subOrderId: params.subOrder.id,
      buyerId: params.order.buyerId,
      vendorId: params.subOrder.vendorId,
      description: `Bưu tá đã thu tiền COD kiện ${params.shipment.trackingCode} (Đơn ${params.order.orderCode})`,
      dedupeKey: `COD_COLLECTED_DEBIT:SHIPMENT:${params.shipment.id}`,
    });

    // Ghi Có (CREDIT) COD_CLEARING - Trung gian thanh toán COD chờ đối soát
    await this.appendFinancialEntry(tx, {
      occurredAt: params.occurredAt,
      entryType: 'COD_COLLECTED_BY_CARRIER',
      direction: 'CREDIT',
      accountBucket: 'COD_CLEARING',
      amountMinor: params.codAmountMinor,
      orderId: params.order.id,
      subOrderId: params.subOrder.id,
      buyerId: params.order.buyerId,
      vendorId: params.subOrder.vendorId,
      description: `Tạm treo doanh thu COD kiện ${params.shipment.trackingCode} vào tài khoản chờ đối soát`,
      dedupeKey: `COD_COLLECTED_CREDIT:SHIPMENT:${params.shipment.id}`,
    });
  }

  async recordCarrierReconciliationSettlement(
    tx: Tx,
    params: {
      reconciliation: schema.CarrierReconciliation;
      shipments: {
        shipment: schema.Shipment;
        subOrder: schema.SubOrder;
        order: schema.Order;
      }[];
      occurredAt?: Date | undefined;
    },
  ): Promise<void> {
    const { reconciliation, shipments } = params;
    const receivedAmount =
      reconciliation.actualReceivedAmountMinor > 0
        ? reconciliation.actualReceivedAmountMinor
        : reconciliation.netExpectedPayoutMinor;

    // 1. Tiền về tài khoản ngân hàng sàn (PLATFORM_BANK - DEBIT)
    if (receivedAmount > 0) {
      await this.appendFinancialEntry(tx, {
        occurredAt: params.occurredAt,
        entryType: 'CARRIER_RECONCILIATION_SETTLED',
        direction: 'DEBIT',
        accountBucket: 'PLATFORM_BANK',
        amountMinor: receivedAmount,
        bankReferenceCode: reconciliation.bankTransferReference,
        description: `Nhận tiền chuyển khoản đối soát COD từ ${reconciliation.carrierCode} kỳ ${reconciliation.reconciliationCode}`,
        dedupeKey: `RECONCILIATION_SETTLED_BANK:RECON:${reconciliation.id}`,
      });
    }

    // 2. Cấn trừ cước phí vận chuyển mà nhà xe đã khấu trừ (nếu có)
    if (reconciliation.totalShippingFeeDeductedMinor > 0) {
      await this.appendFinancialEntry(tx, {
        occurredAt: params.occurredAt,
        entryType: 'SHIPPING_CLEARING',
        direction: 'DEBIT',
        accountBucket: 'PLATFORM_SHIPPING_CLEARING',
        amountMinor: reconciliation.totalShippingFeeDeductedMinor,
        description: `Khấu trừ cước vận chuyển đối soát từ ${reconciliation.carrierCode} kỳ ${reconciliation.reconciliationCode}`,
        dedupeKey: `RECONCILIATION_SHIPPING_FEE:RECON:${reconciliation.id}`,
      });
    }

    // 3. Giảm công nợ phải thu của nhà xe (CARRIER_RECEIVABLE - CREDIT)
    if (reconciliation.totalCodCollectedMinor > 0) {
      await this.appendFinancialEntry(tx, {
        occurredAt: params.occurredAt,
        entryType: 'CARRIER_RECONCILIATION_SETTLED',
        direction: 'CREDIT',
        accountBucket: 'CARRIER_RECEIVABLE',
        amountMinor: reconciliation.totalCodCollectedMinor,
        bankReferenceCode: reconciliation.bankTransferReference,
        description: `Tất toán công nợ COD bưu tá thu kỳ ${reconciliation.reconciliationCode}`,
        dedupeKey: `RECONCILIATION_CARRIER_RECEIVABLE_CREDIT:RECON:${reconciliation.id}`,
      });
    }

    // 4. Kết chuyển từng đơn từ COD_CLEARING sang PLATFORM_ESCROW để sẵn sàng giải ngân
    for (const item of shipments) {
      if (item.shipment.codAmountMinor <= 0) continue;

      await this.appendFinancialEntry(tx, {
        occurredAt: params.occurredAt,
        entryType: 'COD_ESCROW_ALLOCATED',
        direction: 'DEBIT',
        accountBucket: 'COD_CLEARING',
        amountMinor: item.shipment.codAmountMinor,
        orderId: item.order.id,
        subOrderId: item.subOrder.id,
        vendorId: item.subOrder.vendorId,
        buyerId: item.order.buyerId,
        description: `Chuyển tiền COD đã đối soát kiện ${item.shipment.trackingCode} khỏi tài khoản chờ`,
        dedupeKey: `COD_ESCROW_ALLOC_DEBIT:SHIPMENT:${item.shipment.id}`,
      });

      await this.appendFinancialEntry(tx, {
        occurredAt: params.occurredAt,
        entryType: 'COD_ESCROW_ALLOCATED',
        direction: 'CREDIT',
        accountBucket: 'PLATFORM_ESCROW',
        amountMinor: item.shipment.codAmountMinor,
        orderId: item.order.id,
        subOrderId: item.subOrder.id,
        vendorId: item.subOrder.vendorId,
        buyerId: item.order.buyerId,
        description: `Nhập quỹ bảo chứng Escrow tiền COD kiện ${item.shipment.trackingCode} sau đối soát`,
        dedupeKey: `COD_ESCROW_ALLOC_CREDIT:SHIPMENT:${item.shipment.id}`,
      });
    }
  }

  /**
   * Pays one sub-order out. `deductionMinor` is the part of the shop's net kept
   * back for its shipping debt (DR-0066): the platform owes the shop that much
   * less and recovers the freight, and only the rest leaves the bank. On the
   * shop's ledger the debt is already a debit, so the smaller payout settles it.
   */
  async recordVendorPayout(
    tx: Tx,
    params: {
      subOrder: schema.SubOrder;
      deductionMinor?: number;
      bankTransferRef?: string | null;
      recipientBankSnapshot?: Record<string, unknown> | null;
      occurredAt?: Date | undefined;
    },
  ): Promise<void> {
    const { subOrder, bankTransferRef } = params;
    if (subOrder.vendorNetEarningMinor <= 0) return;

    const deductionMinor = params.deductionMinor ?? 0;
    const transferMinor = subOrder.vendorNetEarningMinor - deductionMinor;

    if (deductionMinor > 0) {
      await this.appendFinancialEntry(tx, {
        occurredAt: params.occurredAt,
        entryType: 'SHIPPING_CLEARING',
        direction: 'DEBIT',
        accountBucket: 'VENDOR_PAYABLE',
        amountMinor: deductionMinor,
        orderId: subOrder.orderId,
        subOrderId: subOrder.id,
        vendorId: subOrder.vendorId,
        description: `Cấn trừ nợ cước vận chuyển của HTX vào tiền hàng đơn ${subOrder.subOrderCode}`,
        dedupeKey: `SHIPPING_DEBT_OFFSET_DEBIT:SUB_ORDER:${subOrder.id}`,
      });
      await this.appendFinancialEntry(tx, {
        occurredAt: params.occurredAt,
        entryType: 'SHIPPING_CLEARING',
        direction: 'CREDIT',
        accountBucket: 'PLATFORM_SHIPPING_CLEARING',
        amountMinor: deductionMinor,
        orderId: subOrder.orderId,
        subOrderId: subOrder.id,
        vendorId: subOrder.vendorId,
        description: `Thu hồi nợ cước vận chuyển của HTX từ đơn ${subOrder.subOrderCode}`,
        dedupeKey: `SHIPPING_DEBT_OFFSET_CREDIT:SUB_ORDER:${subOrder.id}`,
      });
    }

    if (transferMinor <= 0) return;

    // Giảm công nợ phải trả HTX (VENDOR_PAYABLE - DEBIT)
    await this.appendFinancialEntry(tx, {
      occurredAt: params.occurredAt,
      entryType: 'PAYOUT_OUT',
      direction: 'DEBIT',
      accountBucket: 'VENDOR_PAYABLE',
      amountMinor: transferMinor,
      orderId: subOrder.orderId,
      subOrderId: subOrder.id,
      vendorId: subOrder.vendorId,
      bankReferenceCode: bankTransferRef ?? null,
      description: `Tất toán công nợ thanh toán doanh thu cho HTX đơn hàng con ${subOrder.subOrderCode}`,
      dedupeKey: `VENDOR_PAYOUT_DEBIT:SUB_ORDER:${subOrder.id}`,
    });

    // Giảm tiền gửi ngân hàng sàn (PLATFORM_BANK - CREDIT)
    await this.appendFinancialEntry(tx, {
      occurredAt: params.occurredAt,
      entryType: 'PAYOUT_OUT',
      direction: 'CREDIT',
      accountBucket: 'PLATFORM_BANK',
      amountMinor: transferMinor,
      orderId: subOrder.orderId,
      subOrderId: subOrder.id,
      vendorId: subOrder.vendorId,
      bankReferenceCode: bankTransferRef ?? null,
      description: `Chuyển khoản thanh toán doanh thu đơn ${subOrder.subOrderCode} tới tài khoản ngân hàng HTX`,
      dedupeKey: `VENDOR_PAYOUT_CREDIT:SUB_ORDER:${subOrder.id}`,
    });

    // Ghi vào sổ phụ HTX
    await this.appendVendorEntry(tx, {
      occurredAt: params.occurredAt,
      vendorId: subOrder.vendorId,
      orderId: subOrder.orderId,
      subOrderId: subOrder.id,
      entryType: 'PAYOUT',
      direction: 'DEBIT',
      amountMinor: transferMinor,
      dedupeKey: `VENDOR_PAYOUT_RECORD:SUB_ORDER:${subOrder.id}`,
      description: `Rút tiền / Nhận quyết toán doanh thu đơn hàng ${subOrder.subOrderCode}${deductionMinor > 0 ? ` (đã cấn trừ ${String(deductionMinor)}₫ nợ cước)` : ''}`,
      metadata: {
        bankTransferRef: bankTransferRef ?? null,
        shippingDebtDeductedMinor: deductionMinor,
        recipientBankSnapshot: params.recipientBankSnapshot ?? null,
      },
    });
  }

  async getOrderLedgerEntriesWithIntegrityCheck(
    tx: Tx,
    orderId: string,
  ): Promise<{
    entries: schema.FinancialLedgerEntry[];
    allHashesValid: boolean;
  }> {
    const entries = await tx
      .select()
      .from(schema.financialLedgerEntries)
      .where(eq(schema.financialLedgerEntries.orderId, orderId))
      .orderBy(asc(schema.financialLedgerEntries.sequenceNo));

    let allHashesValid = true;
    for (const entry of entries) {
      const expectedHash = FinancialLedgerService.computeEntryHash({
        transactionRef: entry.transactionRef,
        entryType: entry.entryType,
        direction: entry.direction,
        accountBucket: entry.accountBucket,
        amountMinor: entry.amountMinor,
        balanceBeforeMinor: entry.balanceBeforeMinor,
        balanceAfterMinor: entry.balanceAfterMinor,
        orderId: entry.orderId,
        paymentId: entry.paymentId,
        dedupeKey: entry.dedupeKey,
        prevEntryHash: entry.prevEntryHash,
      });

      if (expectedHash !== entry.entryHash) {
        allHashesValid = false;
        break;
      }
    }

    return { entries, allHashesValid };
  }
}
