import type { Tx } from '@/core/database/drizzle.module.js';
import type { FinancialLedgerService } from '@/modules/payments/index.js';

import type { DisputesRepository } from './disputes.repository.js';

/**
 * Spec 7.1 / DR-0057 C3: the courier's fee for fetching faulty goods is the
 * shop's debt, deducted from its next payout. Booked once per retrieval
 * waybill when the claim is upheld with the goods back; a claim that falls
 * (never picked up, rejected) books nothing.
 */
export async function postRetrievalDebt(
  tx: Tx,
  ledger: FinancialLedgerService,
  repo: DisputesRepository,
  returnShipmentId: string,
): Promise<void> {
  const shipment = await repo.findShipmentById(returnShipmentId, tx);
  if (shipment === null || shipment.shippingFeeMinor <= 0) return;
  await ledger.appendVendorEntry(tx, {
    vendorId: shipment.vendorId,
    orderId: shipment.orderId,
    subOrderId: shipment.subOrderId,
    entryType: 'SHIPPING_DEBT_RETURN',
    direction: 'DEBIT',
    amountMinor: shipment.shippingFeeMinor,
    dedupeKey: `SHIPPING_DEBT_RETRIEVAL:SHIPMENT:${shipment.id}`,
    description: `Ghi nợ cước thu hồi hàng khiếu nại ${shipment.trackingCode}`,
    metadata: { shipmentId: shipment.id, trackingCode: shipment.trackingCode },
  });
}
