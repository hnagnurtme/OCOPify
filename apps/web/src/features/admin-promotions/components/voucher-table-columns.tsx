import {
  VoucherRowActions,
  type VoucherColumnsOptions,
} from '@/features/admin-promotions/components/voucher-row-actions';
import { formatCount, formatDate, formatPrice } from '@/features/admin-promotions/format';
import {
  displayStatus,
  type PlatformVoucher,
  type VoucherDisplayStatus,
} from '@/features/admin-promotions/types';
import { OpsStatusBadge, type OpsTableColumn } from '@/shared/components';
import { DateTimeCell, TextCell, type BadgeTone } from '@/shared/ui';

/** DR-0042 §4 and "Quy màu về token": running is the only success tone. */
const STATUS_TONE: Record<VoucherDisplayStatus, BadgeTone> = {
  RUNNING: 'success',
  SCHEDULED: 'warning',
  PAUSED: 'neutral',
  EXHAUSTED: 'neutral',
  EXPIRED: 'neutral',
};

/**
 * The eight columns Figma draws, in its order. No column is `sortable`: the
 * list endpoint takes no `sortBy`, and a sortable header the API ignores is a
 * button that lies.
 */
export function buildVoucherColumns(
  options: VoucherColumnsOptions,
): OpsTableColumn<PlatformVoucher>[] {
  const { t, language } = options;

  function discountType(row: PlatformVoucher): string {
    if (row.voucherScope === 'SHIPPING_DISCOUNT') return t('discountType.SHIPPING');
    return t(`discountType.${row.discountType}`);
  }

  function discountValue(row: PlatformVoucher): string {
    if (row.discountType !== 'PERCENTAGE') return formatPrice(language, row.discountValue);
    return row.maxDiscountMinor === null
      ? t('value.percentage', { value: row.discountValue })
      : t('value.percentageCapped', {
          value: row.discountValue,
          cap: formatPrice(language, row.maxDiscountMinor),
        });
  }

  return [
    {
      id: 'code',
      header: t('columns.code'),
      kind: 'identity',
      hideable: false,
      cell: (row) => <TextCell value={row.code} secondary={row.title} />,
    },
    {
      id: 'discountType',
      header: t('columns.type'),
      priority: 2,
      cell: (row) => <TextCell value={discountType(row)} />,
    },
    {
      id: 'discountValue',
      header: t('columns.value'),
      cell: (row) => <TextCell value={discountValue(row)} />,
    },
    {
      id: 'minOrderValueMinor',
      header: t('columns.minOrder'),
      kind: 'number',
      priority: 2,
      cell: (row) => <TextCell value={formatPrice(language, row.minOrderValueMinor)} />,
    },
    {
      id: 'usage',
      header: t('columns.usage'),
      kind: 'number',
      cell: (row) => (
        <TextCell
          value={
            row.usageLimit === null
              ? t('usageUnlimited', { used: formatCount(language, row.usedCount) })
              : t('usage', {
                  used: formatCount(language, row.usedCount),
                  limit: formatCount(language, row.usageLimit),
                })
          }
        />
      ),
    },
    {
      id: 'validity',
      header: t('columns.validity'),
      kind: 'datetime',
      priority: 2,
      cell: (row) => (
        <DateTimeCell
          value={t('validity', {
            start: formatDate(language, row.startsAt),
            end: formatDate(language, row.expiresAt),
          })}
        />
      ),
    },
    {
      id: 'status',
      header: t('columns.status'),
      kind: 'status',
      cell: (row) => {
        const status = displayStatus(row);
        return <OpsStatusBadge tone={STATUS_TONE[status]} label={t(`status.${status}`)} />;
      },
    },
    {
      id: 'actions',
      header: t('columns.actions'),
      kind: 'actions',
      hideable: false,
      cell: (row) => <VoucherRowActions voucher={row} {...options} />,
    },
  ];
}

export type {
  VoucherColumnsOptions,
  VoucherRowHandlers,
} from '@/features/admin-promotions/components/voucher-row-actions';
