import type { TFunction } from 'i18next';
import { Pause, Pencil, Play, Trash2 } from 'lucide-react';

import { formatCount, formatDate, formatPrice } from '@/features/vendor-ops/format';
import type { VendorVoucher, VoucherStatus } from '@/features/vendor-ops/types';
import { OpsStatusBadge, RowActions, type OpsTableColumn } from '@/shared/components';
import { DateTimeCell, TextCell, type BadgeTone } from '@/shared/ui';

/**
 * One tone per state, decided once. `RUNNING` is the only success tone: a
 * scheduled voucher and a paused one are both "not working right now", and
 * telling each of those apart from the live one matters more than telling
 * them apart from each other.
 */
const STATUS_TONE: Record<VoucherStatus, BadgeTone> = {
  RUNNING: 'success',
  SCHEDULED: 'info',
  PAUSED: 'neutral',
  EXHAUSTED: 'warning',
  EXPIRED: 'neutral',
};

export interface VoucherColumnsOptions {
  t: TFunction<'vendorOps'>;
  language: string;
  onEdit: (id: string) => void;
  onToggleActivation: (id: string, isActive: boolean) => void;
  onDelete: (id: string) => void;
}

/**
 * No column is `sortable`: `QueryVendorVouchersSchema` allow-lists four sort
 * fields, and the screen does not offer sorting yet — marking a column
 * sortable without wiring the parameter is a 422 the first time somebody
 * clicks a header.
 */
export function buildVoucherColumns({
  t,
  language,
  onEdit,
  onToggleActivation,
  onDelete,
}: VoucherColumnsOptions): OpsTableColumn<VendorVoucher>[] {
  function discountValue(row: VendorVoucher): string {
    if (row.discountType !== 'PERCENTAGE') {
      return formatPrice(language, row.discountValue) ?? String(row.discountValue);
    }

    const cap = formatPrice(language, row.maxDiscountMinor);
    return cap === null
      ? t('promotions.value.percentage', { value: row.discountValue })
      : t('promotions.value.percentageCapped', { value: row.discountValue, cap });
  }

  return [
    {
      id: 'code',
      header: t('promotions.columns.code'),
      kind: 'identity',
      hideable: false,
      cell: (row) => <TextCell value={row.code} secondary={row.title} />,
    },
    {
      id: 'discountType',
      header: t('promotions.columns.type'),
      priority: 2,
      cell: (row) => <TextCell value={t(`promotions.discountType.${row.discountType}`)} />,
    },
    {
      id: 'discountValue',
      header: t('promotions.columns.value'),
      cell: (row) => <TextCell value={discountValue(row)} />,
    },
    {
      id: 'minOrderValueMinor',
      header: t('promotions.columns.minOrder'),
      align: 'end',
      priority: 2,
      cell: (row) => <TextCell value={formatPrice(language, row.minOrderValueMinor)} />,
    },
    {
      id: 'expiresAt',
      header: t('promotions.columns.expiresAt'),
      cell: (row) => <DateTimeCell value={formatDate(language, row.expiresAt)} />,
    },
    {
      id: 'usedCount',
      header: t('promotions.columns.used'),
      align: 'end',
      cell: (row) => (
        <TextCell
          value={
            row.usageLimit === null
              ? t('promotions.usageUnlimited', { used: formatCount(language, row.usedCount) })
              : t('promotions.usage', {
                  used: formatCount(language, row.usedCount),
                  limit: formatCount(language, row.usageLimit),
                })
          }
        />
      ),
    },
    {
      id: 'fundingSource',
      header: t('promotions.columns.fundingSource'),
      priority: 3,
      /* There is no funding-source column in the schema and DR-0024 Q22 says
         there will not be one; the single value Figma draws is a string. */
      cell: () => <TextCell value={t('promotions.fundingSource')} />,
    },
    {
      id: 'status',
      header: t('promotions.columns.status'),
      kind: 'status',
      cell: (row) => (
        <OpsStatusBadge
          tone={STATUS_TONE[row.status]}
          label={t(`promotions.status.${row.status}`)}
        />
      ),
    },
    {
      id: 'actions',
      header: t('promotions.columns.actions'),
      kind: 'actions',
      width: 'xs',
      sticky: 'right',
      hideable: false,
      cell: (row) => (
        <RowActions
          maxInline={3}
          actions={[
            {
              key: 'edit',
              label: t('promotions.actions.edit'),
              icon: Pencil,
              onClick: () => {
                onEdit(row.id);
              },
            },
            {
              key: 'toggle',
              label: row.isActive
                ? t('promotions.actions.pause')
                : t('promotions.actions.activate'),
              icon: row.isActive ? Pause : Play,
              /* An expired voucher cannot be resumed into a running one, so the
                 switch is hidden cleanly without printing a stray dash. */
              hidden: row.status === 'EXPIRED',
              onClick: () => {
                onToggleActivation(row.id, !row.isActive);
              },
            },
            {
              key: 'delete',
              label: t('promotions.actions.delete'),
              icon: Trash2,
              tone: 'danger',
              onClick: () => {
                onDelete(row.id);
              },
            },
          ]}
        />
      ),
    },
  ];
}
