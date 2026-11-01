import { Star, X } from 'lucide-react';
import { useTranslation } from 'react-i18next';

import { formatCount, formatDate } from '@/features/admin-operations/format';
import type { CertificationExpiryRow } from '@/features/admin-operations/types';
import {
  Card,
  DataList,
  EMPTY_CELL,
  IconButton,
  StatusChip,
  type DataListEntry,
} from '@/shared/ui';

import { VALIDITY_TONE, remainingLabel } from './certification-columns';

export interface CertificationDetailProps {
  row: CertificationExpiryRow;
  onClose: () => void;
}

/**
 * "Chi tiết chứng nhận", a card under the table rather than a drawer: Figma
 * puts it there so the table stays readable beside it (DR-0042, "Phương án đã
 * loại"). Read from the selected row only, no detail endpoint (plan/09 §3.7).
 *
 * Figma's second card, "Tiến độ gia hạn", is left out — there is no reminder
 * history or preparation percentage anywhere (Lệch #40) — and "Chủ sở hữu tuân
 * thủ" names the shop instead of a person (Lệch #42). The certificate image is
 * in a private bucket and is not shown (DR-0023).
 */
export function CertificationDetail({ row, onClose }: CertificationDetailProps) {
  const { t, i18n } = useTranslation('adminOperations');

  const entries: DataListEntry[] = [
    {
      id: 'kind',
      label: t('certifications.detail.kind'),
      value: t(`certifications.kind.${row.kind}`),
    },
    {
      id: 'issuingAuthority',
      label: t('certifications.detail.issuingAuthority'),
      value: row.issuingAuthority,
    },
    {
      id: 'starRating',
      label: t('certifications.detail.starRating'),
      value:
        row.product === null ? null : (
          <span className="inline-flex items-center gap-1">
            <Star className="text-ocop-star size-4" aria-hidden="true" />
            {t('certifications.detail.starValue', { count: row.product.starRating })}
          </span>
        ),
    },
    {
      id: 'expiresAt',
      label: t('certifications.detail.expiresAt'),
      value: `${formatDate(i18n.language, row.expiresAt)} · ${remainingLabel(t, row.daysRemaining)}`,
    },
    {
      id: 'product',
      label: t('certifications.detail.product'),
      value: row.product?.name ?? t('certifications.facility'),
    },
    {
      id: 'hidden',
      label: t('certifications.detail.hidden'),
      value:
        row.kind === 'VENDOR_FACILITY'
          ? null
          : t('certifications.detail.hiddenValue', {
              count: formatCount(i18n.language, row.hiddenProductCount),
            }),
    },
    { id: 'owner', label: t('certifications.detail.owner'), value: row.vendor.name },
  ];

  return (
    <section aria-labelledby="certification-detail-heading">
      <Card className="space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0 space-y-1">
            <p className="text-muted-foreground text-caption">
              {t('certifications.detail.heading')}
            </p>
            <h2
              id="certification-detail-heading"
              className="text-heading text-foreground font-semibold"
            >
              {row.certificateNumber}
            </h2>
            <div className="flex flex-wrap items-center gap-2">
              <StatusChip
                tone={VALIDITY_TONE[row.validityState]}
                label={t(`certifications.validity.${row.validityState}`)}
              />
              <span className="text-muted-foreground text-body">{row.vendor.name}</span>
            </div>
          </div>
          <IconButton
            size="sm"
            label={t('certifications.detail.close')}
            icon={<X className="size-4" aria-hidden="true" />}
            onClick={onClose}
          />
        </div>
        <DataList entries={entries} fallback={EMPTY_CELL} />
      </Card>
    </section>
  );
}
