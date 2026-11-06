import type { TFunction } from 'i18next';

import { formatAmount, formatDateTime } from '@/features/finance/format';
import type { FinanceRefundRow, RefundStatus } from '@/features/finance/types';
import {
  DateTimeCell,
  StatusChip,
  TextCell,
  type BadgeTone,
  type DataTableColumn,
} from '@/shared/ui';

export interface RefundColumnsOptions {
  t: TFunction<'finance'>;
  language: string;
}

const STATUS_TONE: Record<RefundStatus, BadgeTone> = {
  PENDING: 'warning',
  PROCESSING: 'info',
  SUCCEEDED: 'success',
  FAILED: 'danger',
};

/**
 * Columns of Figma `287:14546`, reshaped to what exists today (DR-0045 Lệch):
 * "Phân loại" shows the refund reason — full/partial scope waits for Pha 3d —
 * the pro-rata column is left out (`TODO(plan10-3d)`), and "Tác vụ" becomes
 * the status: deciding a refund is the dispute desk's `resolve`, not ours.
 */
export function buildRefundColumns({
  t,
  language,
}: RefundColumnsOptions): readonly DataTableColumn<FinanceRefundRow>[] {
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
      cell: (row) => <StatusChip tone="neutral" label={t(`refunds.reason.${row.reason}`)} />,
    },
    {
      id: 'notes',
      header: t('refunds.columns.notes'),
      width: 'fill',
      priority: 2,
      cell: (row) => <TextCell value={row.notes} secondary={row.vendor?.name ?? null} />,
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
        <StatusChip tone={STATUS_TONE[row.status]} label={t(`refunds.status.${row.status}`)} />
      ),
    },
  ];
}
