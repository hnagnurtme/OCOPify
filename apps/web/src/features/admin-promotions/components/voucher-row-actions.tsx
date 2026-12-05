import type { TFunction } from 'i18next';
import { CalendarPlus, Pause, Pencil, Play, Trash2 } from 'lucide-react';

import { displayStatus, type PlatformVoucher } from '@/features/admin-promotions/types';
import { RowActions } from '@/shared/components';

export interface VoucherRowHandlers {
  onEdit: (voucher: PlatformVoucher) => void;
  onPause: (voucher: PlatformVoucher) => void;
  onResume: (voucher: PlatformVoucher) => void;
  onExtend: (voucher: PlatformVoucher) => void;
  onDelete: (voucher: PlatformVoucher) => void;
}

export interface VoucherColumnsOptions extends VoucherRowHandlers {
  t: TFunction<'adminPromotions'>;
  language: string;
  /** The id of the row whose resume request is in flight. */
  resumingId: string | null;
}

export interface VoucherRowActionsProps extends VoucherColumnsOptions {
  voucher: PlatformVoucher;
}

/**
 * Standardized `RowActions` for platform vouchers:
 * - Expired / exhausted vouchers expose `Gia hạn` (`CalendarPlus`).
 * - Active / scheduled / paused vouchers expose `Sửa`, `Tạm dừng` / `Tiếp tục`,
 *   and `Xoá` (disabled with accessible reason + portal tooltip once redeemed).
 */
export function VoucherRowActions({
  voucher,
  t,
  resumingId,
  onEdit,
  onPause,
  onResume,
  onExtend,
  onDelete,
}: VoucherRowActionsProps) {
  const status = displayStatus(voucher);
  const isFinished = status === 'EXPIRED' || status === 'EXHAUSTED';
  const isDeleteBlocked = voucher.usedCount > 0;

  if (isFinished) {
    return (
      <RowActions
        actions={[
          {
            key: 'extend',
            label: t('actions.extend'),
            icon: CalendarPlus,
            tone: 'primary',
            onClick: () => {
              onExtend(voucher);
            },
          },
        ]}
      />
    );
  }

  return (
    <RowActions
      maxInline={3}
      actions={[
        {
          key: 'edit',
          label: t('actions.edit'),
          icon: Pencil,
          onClick: () => {
            onEdit(voucher);
          },
        },
        {
          key: 'pause',
          label: t('actions.pause'),
          icon: Pause,
          hidden: status !== 'RUNNING',
          onClick: () => {
            onPause(voucher);
          },
        },
        {
          key: 'resume',
          label: t('actions.resume'),
          icon: Play,
          hidden: status !== 'PAUSED',
          isLoading: resumingId === voucher.id,
          onClick: () => {
            onResume(voucher);
          },
        },
        {
          key: 'delete',
          label: t('actions.delete'),
          icon: Trash2,
          tone: 'danger',
          hidden: status === 'RUNNING',
          disabled: isDeleteBlocked,
          disabledReason: isDeleteBlocked ? t('actions.deleteBlocked') : undefined,
          onClick: () => {
            onDelete(voucher);
          },
        },
      ]}
    />
  );
}
