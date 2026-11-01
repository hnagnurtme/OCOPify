import {
  CERTIFICATION_EXPIRING_SOON_DAYS,
  DISCIPLINE_THRESHOLDS,
  MS_PER_DAY,
  type CertificationValidityState,
  type DisciplineLevel,
} from './admin-insights.constants.js';
import type {
  CertificationDbRow,
  SummaryTotalsRow,
  VendorOperationDbRow,
} from './admin-insights.repository.js';
import type {
  CertificationExpiryRow,
  DashboardTotals,
  VendorOperationRow,
} from './admin-insights.response.js';

/**
 * Cancellation rate in basis points, rounded to the nearest. No paid
 * sub-orders is 0, not a division by zero: the level, not the rate, says
 * whether the sample is meaningful.
 */
export function toCancellationRateBps(cancelled: number, paid: number): number {
  if (paid <= 0) return 0;
  return Math.round((cancelled * 10_000) / paid);
}

/**
 * The single definition of the discipline level (Spec §8.3). Both the table
 * and the strip of counts above it go through here, so they cannot disagree.
 */
export function deriveDisciplineLevel(paid: number, rateBps: number): DisciplineLevel {
  if (paid < DISCIPLINE_THRESHOLDS.minSampleSize) return 'INSUFFICIENT_DATA';
  if (rateBps > DISCIPLINE_THRESHOLDS.violationAboveBps) return 'VIOLATION';
  if (rateBps >= DISCIPLINE_THRESHOLDS.warningFromBps) return 'WARNING';
  return 'NORMAL';
}

export function toDashboardTotals(row: SummaryTotalsRow): DashboardTotals {
  return {
    gmvMinor: row.gmvMinor,
    paidSubOrderCount: row.paidSubOrderCount,
    cancelledSubOrderCount: row.cancelledSubOrderCount,
    cancellationRateBps: toCancellationRateBps(row.cancelledSubOrderCount, row.paidSubOrderCount),
    refundedSubOrderCount: row.refundedSubOrderCount,
    activeVendorCount: row.activeVendorCount,
  };
}

export function toVendorOperationRow(row: VendorOperationDbRow): VendorOperationRow {
  const cancellationRateBps = toCancellationRateBps(row.cancelledSubOrders, row.totalSubOrders);

  return {
    vendorId: row.vendorId,
    vendorName: row.vendorName,
    totalSubOrders: row.totalSubOrders,
    cancelledSubOrders: row.cancelledSubOrders,
    cancellationRateBps,
    disciplineLevel: deriveDisciplineLevel(row.totalSubOrders, cancellationRateBps),
    operationalStatus: row.operationalStatus,
    isActive: row.isActive,
    // Phase 4 (`vendor_suspensions`, Q32) fills this in.
    activeSuspension: null,
  };
}

/** `EXPIRED` wins over `EXPIRING_SOON`: a paper that lapsed is a gap. */
export function deriveValidityState(expiresAt: Date, now: Date): CertificationValidityState {
  const remaining = expiresAt.getTime() - now.getTime();
  if (remaining <= 0) return 'EXPIRED';
  if (remaining <= CERTIFICATION_EXPIRING_SOON_DAYS * MS_PER_DAY) return 'EXPIRING_SOON';
  return 'VALID';
}

export function toCertificationExpiryRow(
  row: CertificationDbRow,
  now: Date,
): CertificationExpiryRow {
  return {
    id: row.id,
    kind: row.kind,
    certificateNumber: row.certificateNumber,
    issuingAuthority: row.issuingAuthority,
    expiresAt: row.expiresAt.toISOString(),
    daysRemaining: Math.ceil((row.expiresAt.getTime() - now.getTime()) / MS_PER_DAY),
    validityState: deriveValidityState(row.expiresAt, now),
    vendor: { id: row.vendorId, name: row.vendorName },
    product: row.product,
    hiddenProductCount: row.hiddenProductCount,
  };
}

const LEVEL_SEVERITY: Record<DisciplineLevel, number> = {
  VIOLATION: 0,
  WARNING: 1,
  NORMAL: 2,
  INSUFFICIENT_DATA: 3,
};

/** Worst shops first; a tiny sample never outranks a real violation. */
export function compareVendorOperationRows(a: VendorOperationRow, b: VendorOperationRow): number {
  return (
    LEVEL_SEVERITY[a.disciplineLevel] - LEVEL_SEVERITY[b.disciplineLevel] ||
    b.cancellationRateBps - a.cancellationRateBps ||
    b.totalSubOrders - a.totalSubOrders ||
    a.vendorName.localeCompare(b.vendorName, 'vi')
  );
}
