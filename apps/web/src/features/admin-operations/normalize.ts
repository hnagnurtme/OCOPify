import type { components } from '@repo/api-contract';

import type {
  ActiveSuspension,
  CertificationExpiryRow,
  CertificationProduct,
  SuspensionLiftResult,
  VendorOperationRow,
} from './types';

/*
 * `openapi-typescript` turns a nullable value into `T | unknown`. Those
 * fields of this feature are checked here, once, with a runtime guard rather
 * than a cast (rule 12 §I.3).
 */

type RawVendorOperationRow =
  components['schemas']['VendorOperationsPageResponseDto']['data'][number];
type RawCertificationRow =
  components['schemas']['CertificationExpiryPageResponseDto']['data'][number];
type RawSuspensionLift = components['schemas']['VendorSuspensionLiftResponseDto']['data'];

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function toSuspension(value: unknown): ActiveSuspension | null {
  if (!isRecord(value)) return null;
  const { id, startsAt, minLiftedAt } = value;
  if (typeof id !== 'string' || typeof startsAt !== 'string' || typeof minLiftedAt !== 'string') {
    return null;
  }
  return { id, startsAt, minLiftedAt };
}

function toProduct(value: unknown): CertificationProduct | null {
  if (!isRecord(value)) return null;
  const { id, name, starRating } = value;
  if (typeof id !== 'string' || typeof name !== 'string' || typeof starRating !== 'number') {
    return null;
  }
  return { id, name, starRating };
}

export function toVendorOperationRow(raw: RawVendorOperationRow): VendorOperationRow {
  return { ...raw, activeSuspension: toSuspension(raw.activeSuspension) };
}

export function toCertificationExpiryRow(raw: RawCertificationRow): CertificationExpiryRow {
  return { ...raw, product: toProduct(raw.product) };
}

export function toSuspensionLiftResult(raw: RawSuspensionLift): SuspensionLiftResult {
  return {
    reopened: raw.reopened,
    operationalStatus: raw.operationalStatus,
    reopenBlockedReason:
      typeof raw.reopenBlockedReason === 'string' ? raw.reopenBlockedReason : null,
  };
}
