import type { TFunction } from 'i18next';
import { Eye } from 'lucide-react';

import { formatDate } from '@/features/admin-operations/format';
import type {
  CertificationExpiryRow,
  CertificationValidityState,
} from '@/features/admin-operations/types';
import { OpsStatusBadge, RowActions, type OpsTableColumn } from '@/shared/components';
import {
  CodeCell,
  EmptyCell,
  IdentityCell,
  NumberCell,
  TextCell,
  type BadgeTone,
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
 * The Figma columns of `504:52415`, minus two with no source: "Gia hạn" and
 * "Phụ trách" — DR-0042 Lệch #40.
 */
export function buildCertificationColumns({
  t,
  language,
  linkTo,
}: CertificationColumnsOptions): readonly OpsTableColumn<CertificationExpiryRow>[] {
  return [
    {
      id: 'certificateNumber',
      header: t('certifications.columns.certificate'),
      kind: 'identity',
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
        <IdentityCell
          to={`/admin/vendors/${row.vendor.id}`}
          primary={row.vendor.name}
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
        <OpsStatusBadge
          variant={row.validityState === 'EXPIRED' ? 'solid' : 'status'}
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
        <RowActions
          actions={[
            {
              key: 'details',
              label: t('certifications.detailsLabel', { number: row.certificateNumber }),
              icon: Eye,
              to: linkTo({ cert: row.id }),
              replace: true,
            },
          ]}
        />
      ),
    },
  ];
}
