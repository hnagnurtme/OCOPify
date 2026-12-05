import { useTranslation } from 'react-i18next';

import { Pagination } from '@/shared/ui';

export interface OpsPaginationProps {
  page: number;
  pageSize?: number | undefined;
  total: number;
  totalPages: number;
  /** Noun shown in the range summary, e.g. "sản phẩm" -> "1–20 trong 137 sản phẩm". */
  itemNoun?: string | undefined;
  /** Explicit pre-formatted summary string when a caller already formats its own summary. */
  summary?: string | undefined;
  previousLabel?: string | undefined;
  nextLabel?: string | undefined;
  onPageChange: (nextPage: number) => void;
  /** Enables the `[10, 20, 50, 100]` rows-per-page selector synced to URL `?limit=`. */
  onPageSizeChange?: ((nextSize: number) => void) | undefined;
  /** Hide the footer when everything fits on a single page and pageSize cannot be changed. */
  hideWhenSinglePage?: boolean | undefined;
}

/**
 * Standardized offset pagination footer ported from `device-service`:
 * - Clamps `page` into `[1, max(1, totalPages)]` so a stale `?page=9` URL never
 *   renders an out-of-bounds range.
 * - Formats `1–20 trong 137 <noun>` with locale-aware thousand separators.
 * - Exposes the rows-per-page selector whenever `onPageSizeChange` is wired.
 */
export function OpsPagination({
  page,
  pageSize = 20,
  total,
  totalPages,
  itemNoun,
  summary,
  previousLabel,
  nextLabel,
  onPageChange,
  onPageSizeChange,
  hideWhenSinglePage = false,
}: OpsPaginationProps) {
  const { t, i18n } = useTranslation('common');

  if (total <= 0) return null;
  if (hideWhenSinglePage && totalPages <= 1 && onPageSizeChange === undefined) {
    return null;
  }

  const safeTotalPages = Math.max(1, totalPages);
  const clampedPage = Math.min(Math.max(1, page), safeTotalPages);
  const formatter = new Intl.NumberFormat(i18n.language);

  const from = (clampedPage - 1) * pageSize + 1;
  const to = Math.min(total, clampedPage * pageSize);

  const resolvedSummary =
    summary ??
    t('table.pageSummary', {
      from: formatter.format(from),
      to: formatter.format(to),
      total: formatter.format(total),
      noun: itemNoun ?? t('table.pageSummaryDefaultNoun'),
    });

  return (
    <Pagination
      page={clampedPage}
      totalPages={safeTotalPages}
      summary={resolvedSummary}
      previousLabel={previousLabel ?? t('table.previous')}
      nextLabel={nextLabel ?? t('table.next')}
      pageLabel={t('table.pageLabel', { page: '{{page}}' })}
      {...(onPageSizeChange === undefined ? {} : { pageSize, onPageSizeChange })}
      pageSizeLabel={t('table.rowsPerPage')}
      onPageChange={onPageChange}
    />
  );
}
