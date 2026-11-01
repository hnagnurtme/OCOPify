import type { TFunction } from 'i18next';
import { Link } from 'react-router-dom';

import { formatDate } from '@/features/admin-operations/format';
import type {
  CertificationExpiryRow,
  CertificationValidityState,
} from '@/features/admin-operations/types';
import {
  ActionsCell,
  CodeCell,
  EmptyCell,
  NumberCell,
  StatusChip,
  TextCell,
  buttonVariants,
  type BadgeTone,
  type DataTableColumn,
} from '@/shared/ui';

/** DR-0042 §7: "Sắp hết hạn" warning, "Đã hết hạn" danger. */
export const VALIDITY_TONE: Record<CertificationValidityState, BadgeTone> = {
  EXPIRED: 'danger',
  EXPIRING_SOON: 'warning',
  VALID: 'neutral',
};

/** "Còn 12 ngày" / "Hết hạn hôm nay" / "Quá 2 ngày" from the API's whole days. */
export function remainingLabel(t: TFunction<'adminOperations'>, daysRemaining: number): string {
  if (daysRemaining > 0) return t('certifications.remaining.future', { count: daysRemaining });
  if (daysRemaining === 0) return t('certifications.remaining.today');
  return t('certifications.remaining.past', { count: -daysRemaining });
}

export interface CertificationColumnsOptions {
  t: TFunction<'adminOperations'>;
  language: string;
  /** Builds `?cert=<id>` while keeping the current filters and page. */
  linkTo: (patch: Record<string, string | undefined>) => string;
}

/**
 * The Figma columns of `504:52415`, minus two with no source: "Gia hạn" (no
 * renewal record is derived yet) and "Phụ trách" (no assignee exists) —
 * DR-0042 Lệch #40. Nothing is sortable: the API has one order, expired first
 * then soonest-to-lapse, and allow-lists no `sortBy`.
 */
export function buildCertificationColumns({
  t,
  language,
  linkTo,
}: CertificationColumnsOptions): readonly DataTableColumn<CertificationExpiryRow>[] {
  return [
    {
      id: 'certificateNumber',
      header: t('certifications.columns.certificate'),
      hideable: false,
      cell: (row) => (
        <div className="min-w-0 space-y-1">
          <CodeCell value={row.certificateNumber} />
          <p className="text-muted-foreground text-caption">
            {t(`certifications.kind.${row.kind}`)}
          </p>
        </div>
      ),
    },
    {
      id: 'subject',
      header: t('certifications.columns.subject'),
      width: 'fill',
      cell: (row) => (
        <TextCell
          value={row.vendor.name}
          secondary={row.product?.name ?? t('certifications.facility')}
        />
      ),
    },
    {
      id: 'expiresAt',
      header: t('certifications.columns.expiresAt'),
      cell: (row) => (
        <TextCell
          value={formatDate(language, row.expiresAt)}
          secondary={remainingLabel(t, row.daysRemaining)}
        />
      ),
    },
    {
      id: 'validityState',
      header: t('certifications.columns.validity'),
      kind: 'status',
      hideable: false,
      cell: (row) => (
        <StatusChip
          tone={VALIDITY_TONE[row.validityState]}
          label={t(`certifications.validity.${row.validityState}`)}
        />
      ),
    },
    {
      id: 'hiddenProductCount',
      header: t('certifications.columns.hidden'),
      kind: 'number',
      priority: 2,
      // A facility certificate never hides a product (`catalog_product_is_public`
      // reads product certificates only), so "0" there would read as good news.
      cell: (row) =>
        row.kind === 'VENDOR_FACILITY' ? (
          <EmptyCell />
        ) : (
          <NumberCell value={row.hiddenProductCount} />
        ),
    },
    {
      id: 'actions',
      header: t('certifications.columns.actions'),
      kind: 'actions',
      hideable: false,
      cell: (row) => (
        <ActionsCell>
          <Link
            to={linkTo({ cert: row.id })}
            replace
            aria-label={t('certifications.detailsLabel', { number: row.certificateNumber })}
            className={buttonVariants({ variant: 'outline', size: 'sm' })}
          >
            {t('certifications.details')}
          </Link>
        </ActionsCell>
      ),
    },
  ];
}
