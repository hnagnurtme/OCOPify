import type { TFunction } from 'i18next';
import { Split } from 'lucide-react';

import { formatAmount, formatDateTime } from '@/features/finance/format';
import type { FinanceRefundRow, RefundStatus } from '@/features/finance/types';
import { OpsStatusBadge, RowActions, type OpsTableColumn } from '@/shared/components';
import { DateTimeCell, TextCell, type BadgeTone } from '@/shared/ui';

export interface RefundColumnsOptions {
  t: TFunction<'finance'>;
  language: string;
  /** Step 4d: opens the allocation dialog. Absent, the column is not drawn. */
  onAllocate?: ((row: FinanceRefundRow) => void) | undefined;
}

/** A refund tied to a sub-order that has not failed, and is not settled-and-allocated. */
export function canAllocate(row: FinanceRefundRow): boolean {
  if (row.subOrderCode === null || row.subOrderPayableMinor === null) return false;
  if (row.status === 'FAILED') return false;
  return !(row.status === 'SUCCEEDED' && row.vendorBorneMinor !== null);
}

const STATUS_TONE: Record<RefundStatus, BadgeTone> = {
  PENDING: 'warning',
  PROCESSING: 'info',
  SUCCEEDED: 'success',
  FAILED: 'danger',
};

/**
 * Columns of Figma `287:14546` (DR-0045 Lệch): "Phân loại" is the scope
 * (toàn phần / bán phần) over the reason, "Chi tiết phân bổ (Pro-rata)" the
 * shop's and the platform's share once allocated (step 4d). "Tác vụ" opens
 * the allocation dialog; paying a refund stays the dispute desk's `resolve`.
 * An open refund's status names the step it waits for, not just "processing".
 */
export function buildRefundColumns({
  t,
  language,
  onAllocate,
}: RefundColumnsOptions): readonly OpsTableColumn<FinanceRefundRow>[] {
  const actions: OpsTableColumn<FinanceRefundRow>[] =
    onAllocate === undefined
      ? []
      : [
          {
            id: 'actions',
            header: t('refunds.columns.actions'),
            kind: 'actions',
            width: 'xs',
            sticky: 'right',
            hideable: false,
            cell: (row) => (
              <RowActions
                actions={[
                  {
                    key: 'allocate',
                    label: t(
                      row.vendorBorneMinor === null
                        ? 'refunds.allocation.open'
                        : 'refunds.allocation.edit',
                    ),
                    icon: Split,
                    hidden: !canAllocate(row),
                    onClick: () => {
                      onAllocate(row);
                    },
                  },
                ]}
              />
            ),
          },
        ];
  return [
    {
      id: 'refundCode',
      header: t('refunds.columns.code'),
      kind: 'code',
      hideable: false,
      cell: (row) => (
        <TextCell
          value={row.refundCode}
          secondary={t('refunds.orderCode', { code: row.subOrderCode ?? row.orderCode })}
        />
      ),
    },
    {
      id: 'reason',
      header: t('refunds.columns.reason'),
      kind: 'badge',
      cell: (row) => (
        <div className="flex flex-col items-start gap-1">
          <OpsStatusBadge
            variant="outline"
            tone={row.refundScope === 'PARTIAL' ? 'warning' : 'neutral'}
            label={t(`refunds.scope.${row.refundScope}`)}
          />
          <span className="text-muted-foreground text-caption">
            {t(`refunds.reason.${row.reason}`)}
          </span>
        </div>
      ),
    },
    {
      id: 'allocation',
      header: t('refunds.columns.allocation'),
      priority: 2,
      cell: (row) =>
        row.vendorBorneMinor === null || row.platformBorneMinor === null ? (
          <TextCell value={t('refunds.allocation.none')} />
        ) : (
          <TextCell
            value={t('refunds.allocation.vendor', {
              amount: formatAmount(language, row.vendorBorneMinor),
            })}
            secondary={t('refunds.allocation.platform', {
              amount: formatAmount(language, row.platformBorneMinor),
            })}
          />
        ),
    },
    {
      id: 'notes',
      header: t('refunds.columns.notes'),
      width: 'fill',
      priority: 2,
      // Bounded, or a long note pushes the amount and the status off the screen.
      cell: (row) => (
        <div className="max-w-56">
          <TextCell value={row.notes} secondary={row.vendor?.name ?? null} />
        </div>
      ),
    },
    {
      id: 'createdAt',
      header: t('refunds.columns.createdAt'),
      kind: 'datetime',
      priority: 3,
      cell: (row) => <DateTimeCell value={formatDateTime(language, row.createdAt)} />,
    },
    {
      id: 'amountMinor',
      header: t('refunds.columns.amount'),
      kind: 'number',
      cell: (row) => (
        <span className="text-foreground tabular-nums">
          {formatAmount(language, row.amountMinor)}
        </span>
      ),
    },
    {
      id: 'status',
      header: t('refunds.columns.status'),
      kind: 'status',
      hideable: false,
      cell: (row) => (
        <OpsStatusBadge
          tone={STATUS_TONE[row.status]}
          label={t(
            // Truthy, not `=== null`: an API older than this field sends nothing.
            row.waitingOn ? `refunds.waitingOn.${row.waitingOn}` : `refunds.status.${row.status}`,
          )}
        />
      ),
    },
    ...actions,
  ];
}
