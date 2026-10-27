import { type z } from 'zod';

import { type LedgerRow, type PayoutRow } from './vendor-finance.repository.js';
import {
  type VendorLedgerEntrySchema,
  type VendorPayoutSchema,
  type VendorFinanceSummarySchema,
  type VendorRevenueSeriesSchema,
} from './vendor-finance.response.js';

export type VendorFinanceSummary = z.infer<typeof VendorFinanceSummarySchema>;
export type VendorRevenueSeries = z.infer<typeof VendorRevenueSeriesSchema>;
export type VendorPayout = z.infer<typeof VendorPayoutSchema>;
export type VendorLedgerEntryView = z.infer<typeof VendorLedgerEntrySchema>;

export function toVendorPayout(row: PayoutRow): VendorPayout {
  return {
    id: row.id,
    sequenceNo: row.sequenceNo,
    subOrderId: row.subOrderId,
    subOrderCode: row.subOrderCode,
    amountMinor: row.amountMinor,
    balanceAfterMinor: row.balanceAfterMinor,
    bankTransferRef: row.bankTransferRef,
    description: row.description,
    settledAt: row.createdAt.toISOString(),
  };
}

export function toVendorLedgerEntry(row: LedgerRow): VendorLedgerEntryView {
  return {
    id: row.id,
    sequenceNo: row.sequenceNo,
    entryType: row.entryType,
    direction: row.direction,
    amountMinor: row.amountMinor,
    balanceBeforeMinor: row.balanceBeforeMinor,
    balanceAfterMinor: row.balanceAfterMinor,
    subOrderCode: row.subOrderCode,
    description: row.description,
    createdAt: row.createdAt.toISOString(),
  };
}
