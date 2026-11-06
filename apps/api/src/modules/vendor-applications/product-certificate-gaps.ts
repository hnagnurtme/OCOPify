import type { VendorApplicationProduct } from '@/core/database/schema/index.js';

/**
 * What a preliminary product still lacks before it can become a product with a
 * certificate (DR-0055 Q63). One rule for two callers: `submitApplication`
 * refuses early, and the acceptance seeding refuses late if data slipped past.
 *
 * @param documentIds ids of the documents that belong to the same application
 */
export function findProductCertificateGaps(
  product: Pick<
    VendorApplicationProduct,
    'certificateNumber' | 'issuingAuthority' | 'documentFileId'
  >,
  documentIds: ReadonlySet<string>,
): string[] {
  const gaps: string[] = [];
  if (product.certificateNumber.trim() === '') gaps.push('thiếu số quyết định');
  if (product.issuingAuthority.trim() === '') gaps.push('thiếu cơ quan cấp');
  if (product.documentFileId === null || !documentIds.has(product.documentFileId)) {
    gaps.push('thiếu tệp quyết định');
  }
  return gaps;
}
