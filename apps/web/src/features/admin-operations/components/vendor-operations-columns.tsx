import type { TFunction } from 'i18next';

import { BPS_PER_UNIT, formatRateBps } from '@/features/admin-operations/format';
import type { DisciplineLevel, VendorOperationRow } from '@/features/admin-operations/types';
import {
  ActionsCell,
  Button,
  EmptyCell,
  NumberCell,
  ProgressBar,
  StatusChip,
  TextCell,
  type BadgeTone,
  type DataTableColumn,
} from '@/shared/ui';

/** DR-0042 §3: "Bình thường" success, "Cảnh báo" warning, "Vi phạm" danger. */
const LEVEL_TONE: Record<DisciplineLevel, BadgeTone> = {
  NORMAL: 'success',
  WARNING: 'warning',
  VIOLATION: 'danger',
  // Lệch #16: a shop under the sample size is neither good nor bad yet.
  INSUFFICIENT_DATA: 'neutral',
};

/** The bar under the rate: primary below 5%, warning 5–10%, danger above. */
const LEVEL_BAR: Record<DisciplineLevel, 'primary' | 'warning' | 'danger'> = {
  NORMAL: 'primary',
  WARNING: 'warning',
  VIOLATION: 'danger',
  INSUFFICIENT_DATA: 'primary',
};

export interface VendorOperationsColumnsOptions {
  t: TFunction<'adminOperations'>;
  language: string;
}

/**
 * The six Figma columns of `420:21242`. No column is sortable: the API orders
 * by shop name and allow-lists no `sortBy`, and a sortable header the API
 * cannot honour is a 422 (rule 11 §D8).
 *
 * The level comes from the API, never from comparing the rate here: the
 * thresholds and the 10-order minimum live in `admin-insights` only (plan/09
 * §5, "công thức chỉ sống ở admin-insights.repository.ts").
 */
export function buildVendorOperationsColumns({
  t,
  language,
}: VendorOperationsColumnsOptions): readonly DataTableColumn<VendorOperationRow>[] {
  return [
    {
      id: 'vendorName',
      header: t('operations.columns.vendor'),
      width: 'fill',
      hideable: false,
      cell: (row) => <TextCell value={row.vendorName} />,
    },
    {
      id: 'totalSubOrders',
      header: t('operations.columns.total'),
      kind: 'number',
      cell: (row) => <NumberCell value={row.totalSubOrders} />,
    },
    {
      id: 'cancelledSubOrders',
      header: t('operations.columns.cancelled'),
      kind: 'number',
      cell: (row) => <NumberCell value={row.cancelledSubOrders} />,
    },
    {
      id: 'cancellationRateBps',
      header: t('operations.columns.rate'),
      width: 'sm',
      cell: (row) => {
        const rate = formatRateBps(language, row.cancellationRateBps);
        return (
          <div className="space-y-1">
            <span className="tabular-nums">{rate}</span>
            <ProgressBar
              size="sm"
              tone={LEVEL_BAR[row.disciplineLevel]}
              value={row.cancellationRateBps}
              total={BPS_PER_UNIT}
              label={t('operations.rateLabel', { name: row.vendorName, rate })}
            />
          </div>
        );
      },
    },
    {
      id: 'disciplineLevel',
      header: t('operations.columns.status'),
      kind: 'status',
      hideable: false,
      cell: (row) =>
        row.activeSuspension === null ? (
          <StatusChip
            tone={LEVEL_TONE[row.disciplineLevel]}
            label={t(`operations.status.${row.disciplineLevel}`)}
          />
        ) : (
          <StatusChip tone="neutral" label={t('operations.status.SUSPENDED')} />
        ),
    },
    {
      id: 'actions',
      header: t('operations.columns.actions'),
      kind: 'actions',
      hideable: false,
      /*
       * Figma puts "Khóa gian hàng" on violation rows only. It is disabled with
       * a reason until phase 4 builds the lock (Q32, Q34): plan/09 §3.3 and
       * rule 11 §E3, the way DR-0018 shows an action that is not yet allowed.
       * "Xem chi tiết" is left out — there is no admin shop page to open yet.
       */
      cell: (row) =>
        row.disciplineLevel === 'VIOLATION' && row.activeSuspension === null ? (
          <ActionsCell>
            <Button
              size="sm"
              variant="destructive"
              disabled
              title={t('operations.lockPending')}
              aria-label={t('operations.lockLabel', { name: row.vendorName })}
            >
              {t('operations.lock')}
            </Button>
          </ActionsCell>
        ) : (
          <EmptyCell />
        ),
    },
  ];
}
