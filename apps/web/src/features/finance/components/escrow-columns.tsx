import type { TFunction } from 'i18next';
import { Lock, Unlock } from 'lucide-react';

import { formatAmount, formatDateTime, remainingHold } from '@/features/finance/format';
import type { EscrowRow } from '@/features/finance/types';
import { OpsStatusBadge, RowActions, type OpsTableColumn } from '@/shared/components';
import { DateTimeCell, TextCell, type BadgeTone } from '@/shared/ui';

export interface EscrowColumnsOptions {
  t: TFunction<'finance'>;
  language: string;
  /** The moment the remaining hold is measured from; a parameter so a test can pin it. */
  now: Date;
  /** Q50: opens the freeze / unfreeze dialog. Absent, the column is not drawn. */
  onHold?: ((row: EscrowRow, action: 'freeze' | 'unfreeze') => void) | undefined;
}

/**
 * Q50: the desk may freeze a held escrow, and lift only a freeze it placed.
 * A dispute freeze shows no button: it is the dispute desk's to lift.
 */
export function holdActionOf(row: EscrowRow): 'freeze' | 'unfreeze' | null {
  if (row.escrowStatus === 'HOLDING' && row.payoutStatus !== 'PAID') {
    return row.status === 'PENDING_PAYMENT' || row.status === 'CANCELLED' ? null : 'freeze';
  }
  if (row.escrowStatus === 'FROZEN' && row.holdSource === 'FINANCE') return 'unfreeze';
  return null;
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
    return (
      <TextCell
        value={t('escrow.hold.frozen')}
        secondary={
          row.holdSource === 'FINANCE'
            ? t('escrow.hold.byFinance', { reason: row.holdReason ?? '' })
            : t('escrow.hold.byDispute')
        }
      />
    );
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
): readonly OpsTableColumn<EscrowRow>[] {
  const { t, language, onHold } = options;
  const actions: OpsTableColumn<EscrowRow>[] =
    onHold === undefined
      ? []
      : [
          {
            id: 'actions',
            header: t('escrow.columns.actions'),
            kind: 'actions',
            width: 'xs',
            sticky: 'right',
            hideable: false,
            cell: (row) => {
              const action = holdActionOf(row);
              return (
                <RowActions
                  actions={
                    action === null
                      ? []
                      : [
                          {
                            key: action,
                            label: t(`escrow.hold.actions.${action}`),
                            icon: action === 'freeze' ? Lock : Unlock,
                            tone: action === 'freeze' ? 'danger' : 'default',
                            onClick: () => {
                              onHold(row, action);
                            },
                          },
                        ]
                  }
                />
              );
            },
          },
        ];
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
        return (
          <OpsStatusBadge
            variant={state === 'FROZEN' ? 'solid' : 'status'}
            tone={CASH_TONE[state]}
            label={t(`escrow.status.${state}`)}
          />
        );
      },
    },
    ...actions,
  ];
}
