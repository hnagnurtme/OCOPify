import { keepPreviousData, useQuery, type UseQueryResult } from '@tanstack/react-query';

import type { components } from '@repo/api-contract';

import { apiClient, type ApiError } from '@/lib/http/client';

import { complianceKeys } from './keys';

type RawPage = components['schemas']['CertificationExpiryPageResponseDto'];
type RawRow = RawPage['data'][number];

export const OCOP_CERTIFICATION_STATES = ['VALID', 'EXPIRING', 'EXPIRED'] as const;
export type OcopCertificationStateFilter = (typeof OCOP_CERTIFICATION_STATES)[number];

/** Where "Sắp hết hạn" starts: the API's own `EXPIRING_SOON` band, so filter and badge agree. */
export const OCOP_EXPIRING_SOON_DAYS = 30;

export interface OcopCertificationQuery {
  page: number;
  limit: number;
  q?: string | undefined;
  state?: OcopCertificationStateFilter | undefined;
}

export interface OcopCertificationRow {
  id: string;
  certificateNumber: string;
  expiresAt: string;
  validityState: RawRow['validityState'];
  vendorName: string;
  product: { id: string; name: string; starRating: number } | null;
}

export interface OcopCertificationPage {
  items: OcopCertificationRow[];
  meta: RawPage['meta'];
}

/*
 * `openapi-typescript` renders the nullable `product` object as `unknown`;
 * narrow it here rather than trusting a cast.
 */
function toProduct(value: unknown): OcopCertificationRow['product'] {
  if (typeof value !== 'object' || value === null) return null;
  const id: unknown = Reflect.get(value, 'id');
  const name: unknown = Reflect.get(value, 'name');
  const starRating: unknown = Reflect.get(value, 'starRating');
  if (typeof id !== 'string' || typeof name !== 'string' || typeof starRating !== 'number') {
    return null;
  }
  return { id, name, starRating };
}

function toRow(row: RawRow): OcopCertificationRow {
  return {
    id: row.id,
    certificateNumber: row.certificateNumber,
    expiresAt: row.expiresAt,
    validityState: row.validityState,
    vendorName: row.vendor.name,
    product: toProduct(row.product),
  };
}

/**
 * Every current product OCOP certificate, soonest to lapse first, for `/compliance/certifications` (Figma
 * `226:15709`), from `GET admin/certification-expiries` — on `ComplianceDesk`
 * since plan/10 step 0d. Facility papers are not OCOP and stay out.
 */
export function useOcopCertifications(
  query: OcopCertificationQuery,
): UseQueryResult<OcopCertificationPage, ApiError> {
  return useQuery<OcopCertificationPage, ApiError>({
    queryKey: complianceKeys.certifications(query),
    queryFn: async () => {
      const envelope = await apiClient.getEnvelope('/api/v1/admin/certification-expiries', {
        params: {
          page: query.page,
          limit: query.limit,
          kind: 'PRODUCT_OCOP',
          withinDays: OCOP_EXPIRING_SOON_DAYS,
          state: query.state ?? 'ALL',
          ...(query.q === undefined || query.q === '' ? {} : { q: query.q }),
        },
      });
      return { items: envelope.data.map(toRow), meta: envelope.meta };
    },
    placeholderData: keepPreviousData,
  });
}
