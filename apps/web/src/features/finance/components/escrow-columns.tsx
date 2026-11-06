import type { TFunction } from 'i18next';

import { formatAmount, formatDateTime, remainingHold } from '@/features/finance/format';
import type { EscrowRow } from '@/features/finance/types';
import {
  DateTimeCell,
  StatusChip,
  TextCell,
  type BadgeTone,
  type DataTableColumn,
} from '@/shared/ui';

export interface EscrowColumnsOptions {
  t: TFunction<'finance'>;
  language: string;
  /** The moment the remaining hold is measured from; a parameter so a test can pin it. */
  now: Date;
}

type CashState =
  'HOLDING' | 'FROZEN' | 'REFUNDED' | 'ELIGIBLE' | 'PROCESSING' | 'PAID' | 'ON_HOLD' | 'RELEASED';

const CASH_TONE: Record<CashState, BadgeTone> = {
  HOLDING: 'warning',
  FROZEN: 'danger',
  REFUNDED: 'neutral',
  ELIGIBLE: 'success',
  PROCESSING: 'info',
  PAID: 'neutral',
  ON_HOLD: 'warning',
  RELEASED: 'info',
};

/**
 * "Trạng thái Dòng tiền" (Figma `287:12857`…): one word for where the money
 * is. While escrow holds it the escrow status says it all; once released the
 * payout status takes over.
 */
export function cashStateOf(row: EscrowRow): CashState {
  if (row.escrowStatus !== 'RELEASED') return row.escrowStatus;
  return row.payoutStatus === 'HOLDING' ? 'RELEASED' : row.payoutStatus;
}

function HoldCell({ row, t, language, now }: { row: EscrowRow } & EscrowColumnsOptions) {
  if (row.escrowStatus === 'FROZEN') {
    return <span className="text-destructive text-body">{t('escrow.hold.frozen')}</span>;
  }
  if (row.escrowStatus !== 'HOLDING') return <TextCell value={null} />;
  if (row.escrowReleaseAt === null) {
    return <TextCell value={t('escrow.hold.awaitingDelivery')} />;
  }
  const left = remainingHold(row.escrowReleaseAt, now);
  return (
    <TextCell
      value={formatDateTime(language, row.escrowReleaseAt)}
      secondary={
        left === null
          ? t('escrow.hold.due')
          : t(`escrow.hold.left.${left.unit}`, { count: left.count })
      }
    />
  );
}

/**
 * The six Figma columns of `287:12828`. No column is sortable: the API orders
 * by newest first and allow-lists no `sortBy`. "Mã Đối tác" is the shop name —
 * shops carry no partner code (DR-0045 Lệch).
 */
export function buildEscrowColumns(
  options: EscrowColumnsOptions,
): readonly DataTableColumn<EscrowRow>[] {
  const { t, language } = options;
  return [
    {
      id: 'subOrderCode',
      header: t('escrow.columns.code'),
      kind: 'code',
      hideable: false,
      cell: (row) => (
        <TextCell
          value={row.subOrderCode}
          secondary={t('escrow.orderCode', { code: row.orderCode })}
        />
      ),
    },
    {
      id: 'vendor',
      header: t('escrow.columns.vendor'),
      width: 'fill',
      cell: (row) => <TextCell value={row.vendor.name} />,
    },
    {
      id: 'payableMinor',
      header: t('escrow.columns.amount'),
      kind: 'number',
      cell: (row) => (
        <span className="tabular-nums">{formatAmount(language, row.payableMinor)}</span>
      ),
    },
    {
      id: 'deliveredAt',
      header: t('escrow.columns.deliveredAt'),
      kind: 'datetime',
      priority: 2,
      cell: (row) => (
        <DateTimeCell
          value={row.deliveredAt === null ? null : formatDateTime(language, row.deliveredAt)}
        />
      ),
    },
    {
      id: 'escrowReleaseAt',
      header: t('escrow.columns.hold'),
      width: 'md',
      cell: (row) => <HoldCell row={row} {...options} />,
    },
    {
      id: 'cashState',
      header: t('escrow.columns.status'),
      kind: 'status',
      hideable: false,
      cell: (row) => {
        const state = cashStateOf(row);
        return <StatusChip tone={CASH_TONE[state]} label={t(`escrow.status.${state}`)} />;
      },
    },
  ];
}
