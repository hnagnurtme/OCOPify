import type { z } from 'zod';

import type { VendorCertificationRow } from './vendor-certifications.repository.js';
import type { VendorCertificationSchema } from './vendor-certifications.response.js';
import { CERTIFICATION_EXPIRY_WARNING_MS } from './vendor-ops.constants.js';

export type VendorCertification = z.infer<typeof VendorCertificationSchema>;
export type CertificationValidityState = VendorCertification['validityState'];

/**
 * Three states, three labels, one definition.
 *
 * `EXPIRED` wins over `EXPIRING_SOON` because a paper that already lapsed is
 * not a reminder, it is a gap. The threshold is the backend constant, so the
 * band on the screen and the reminder that will be sent later cannot drift
 * apart (DR-0025 Q28).
 */
export function deriveValidityState(
  expiresAt: Date,
  now: Date = new Date(),
): CertificationValidityState {
  const remaining = expiresAt.getTime() - now.getTime();
  if (remaining <= 0) return 'EXPIRED';
  if (remaining <= CERTIFICATION_EXPIRY_WARNING_MS) return 'EXPIRING_SOON';
  return 'VALID';
}

export function toVendorCertification(
  row: VendorCertificationRow,
  documentUrl: string | null,
  now: Date = new Date(),
): VendorCertification {
  const { certification } = row;

  return {
    id: certification.id,
    vendorId: certification.vendorId,
    vendorName: row.vendorName,
    certificationType: certification.certificationType,
    certificateNumber: certification.certificateNumber,
    issuingAuthority: certification.issuingAuthority,
    issuedAt: certification.issuedAt.toISOString(),
    expiresAt: certification.expiresAt.toISOString(),
    documentAssetId: certification.documentAssetId,
    documentUrl,
    documentMimeType: row.documentAsset?.mimeType ?? null,
    status: certification.status,
    isCurrent: certification.isCurrent,
    validityState: deriveValidityState(certification.expiresAt, now),
    verifiedAt: certification.verifiedAt?.toISOString() ?? null,
    rejectionReason: certification.rejectionReason,
    createdAt: certification.createdAt.toISOString(),
    updatedAt: certification.updatedAt.toISOString(),
  };
}
