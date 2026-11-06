import type { TFunction } from 'i18next';

import { BPS_PER_UNIT, formatDateTime, formatRateBps } from '@/features/admin-operations/format';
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
  /** The moment the lift button is judged against; a parameter so a test can pin it. */
  now: Date;
  onSuspend: (row: VendorOperationRow) => void;
  onLift: (row: VendorOperationRow) => void;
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
  now,
  onSuspend,
  onLift,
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
       * Figma puts "Khóa gian hàng" on violation rows only (DR-0042 §3). A
       * locked shop shows "Gỡ khoá" instead, switched off until the seven-day
       * floor with the date it opens printed under it — not only in a tooltip
       * (rule 11 §E3). The API refuses an early lift with 409 regardless.
       * "Xem chi tiết" is left out — there is no admin shop page to open yet.
       */
      cell: (row) => {
        const suspension = row.activeSuspension;
        if (suspension !== null) {
          const isDue = Date.parse(suspension.minLiftedAt) <= now.getTime();
          const opensAt = formatDateTime(language, suspension.minLiftedAt);
          return (
            <ActionsCell>
              <div className="flex flex-col items-end gap-1">
                <Button
                  size="sm"
                  variant="outline"
                  disabled={!isDue}
                  title={isDue ? undefined : t('operations.liftNotYet', { date: opensAt })}
                  aria-label={t('operations.liftLabel', { name: row.vendorName })}
                  onClick={() => {
                    onLift(row);
                  }}
                >
                  {t('operations.lift')}
                </Button>
                {isDue ? null : (
                  <span className="text-muted-foreground text-caption">
                    {t('operations.liftNotYet', { date: opensAt })}
                  </span>
                )}
              </div>
            </ActionsCell>
          );
        }
        if (row.disciplineLevel !== 'VIOLATION') return <EmptyCell />;
        return (
          <ActionsCell>
            <Button
              size="sm"
              variant="destructive"
              aria-label={t('operations.lockLabel', { name: row.vendorName })}
              onClick={() => {
                onSuspend(row);
              }}
            >
              {t('operations.lock')}
            </Button>
          </ActionsCell>
        );
      },
    },
  ];
}
