import type { TFunction } from 'i18next';
import { Lock, Unlock } from 'lucide-react';

import { BPS_PER_UNIT, formatDateTime, formatRateBps } from '@/features/admin-operations/format';
import type { DisciplineLevel, VendorOperationRow } from '@/features/admin-operations/types';
import { OpsStatusBadge, RowActions, type OpsTableColumn } from '@/shared/components';
import { EmptyCell, IdentityCell, NumberCell, ProgressBar, type BadgeTone } from '@/shared/ui';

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
 */
export function buildVendorOperationsColumns({
  t,
  language,
  now,
  onSuspend,
  onLift,
}: VendorOperationsColumnsOptions): readonly OpsTableColumn<VendorOperationRow>[] {
  return [
    {
      id: 'vendorName',
      header: t('operations.columns.vendor'),
      kind: 'identity',
      width: 'fill',
      hideable: false,
      cell: (row) => (
        <IdentityCell to={`/admin/vendors/${row.vendorId}`} primary={row.vendorName} />
      ),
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
          <OpsStatusBadge
            variant={row.disciplineLevel === 'VIOLATION' ? 'solid' : 'status'}
            tone={LEVEL_TONE[row.disciplineLevel]}
            label={t(`operations.status.${row.disciplineLevel}`)}
          />
        ) : (
          <OpsStatusBadge tone="neutral" label={t('operations.status.SUSPENDED')} />
        ),
    },
    {
      id: 'actions',
      header: t('operations.columns.actions'),
      kind: 'actions',
      hideable: false,
      cell: (row) => {
        const suspension = row.activeSuspension;
        if (suspension !== null) {
          const isDue = Date.parse(suspension.minLiftedAt) <= now.getTime();
          const opensAt = formatDateTime(language, suspension.minLiftedAt);
          const blockedReason = isDue ? undefined : t('operations.liftNotYet', { date: opensAt });
          return (
            <div className="flex flex-col items-end gap-1">
              <RowActions
                actions={[
                  {
                    key: 'lift',
                    label: t('operations.liftLabel', { name: row.vendorName }),
                    icon: Unlock,
                    disabled: !isDue,
                    onClick: () => {
                      onLift(row);
                    },
                  },
                ]}
              />
              {blockedReason === undefined ? null : (
                <span className="text-muted-foreground text-caption">{blockedReason}</span>
              )}
            </div>
          );
        }
        if (row.disciplineLevel !== 'VIOLATION') return <EmptyCell />;
        return (
          <RowActions
            actions={[
              {
                key: 'suspend',
                label: t('operations.lockLabel', { name: row.vendorName }),
                icon: Lock,
                tone: 'danger',
                onClick: () => {
                  onSuspend(row);
                },
              },
            ]}
          />
        );
      },
    },
  ];
}
