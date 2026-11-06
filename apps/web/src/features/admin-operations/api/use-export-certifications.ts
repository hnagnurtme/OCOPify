import { useMutation, type UseMutationResult } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';

import {
  certificationExportFileName,
  downloadTextFile,
  toCsv,
} from '@/features/admin-operations/csv';
import { compactDate, formatDate } from '@/features/admin-operations/format';
import type {
  CertificationExpiryRow,
  CertificationFilter,
} from '@/features/admin-operations/types';
import type { ApiError } from '@/lib/http/client';

import { fetchCertificationExpiryPage } from './use-certification-expiries';

/** The largest `limit` `QueryCertificationExpiriesSchema` accepts. */
const EXPORT_PAGE_SIZE = 100;

export interface CertificationExportResult {
  fileName: string;
  rowCount: number;
}

/**
 * "Xuất danh sách": every page of the current filter, walked one request at a
 * time with the same endpoint the table reads, then written as a UTF-8 CSV
 * with a BOM (plan/09 §3.7). A filter that needs more than 2 000 rows is the
 * signal plan/09 names for a server-side export; until then it still walks.
 */
export function useExportCertifications(): UseMutationResult<
  CertificationExportResult,
  ApiError,
  CertificationFilter
> {
  const { t, i18n } = useTranslation('adminOperations');

  return useMutation<CertificationExportResult, ApiError, CertificationFilter>({
    mutationFn: async (filter) => {
      const rows: CertificationExpiryRow[] = [];
      let page = 1;
      let totalPages = 1;

      do {
        const result = await fetchCertificationExpiryPage({
          ...filter,
          page,
          limit: EXPORT_PAGE_SIZE,
        });
        rows.push(...result.items);
        totalPages = result.meta.totalPages;
        page += 1;
      } while (page <= totalPages);

      const header = [
        t('certifications.csv.certificateNumber'),
        t('certifications.csv.kind'),
        t('certifications.csv.issuingAuthority'),
        t('certifications.csv.vendor'),
        t('certifications.csv.product'),
        t('certifications.csv.starRating'),
        t('certifications.csv.expiresAt'),
        t('certifications.csv.daysRemaining'),
        t('certifications.csv.validityState'),
        t('certifications.csv.hiddenProducts'),
      ];

      const body = rows.map((row) => [
        row.certificateNumber,
        t(`certifications.kind.${row.kind}`),
        row.issuingAuthority,
        row.vendor.name,
        row.product?.name ?? '',
        row.product === null ? '' : String(row.product.starRating),
        formatDate(i18n.language, row.expiresAt),
        String(row.daysRemaining),
        t(`certifications.validity.${row.validityState}`),
        String(row.hiddenProductCount),
      ]);

      const fileName = certificationExportFileName(compactDate(new Date()));
      downloadTextFile(fileName, toCsv(header, body), 'text/csv;charset=utf-8');

      return { fileName, rowCount: rows.length };
    },
  });
}
