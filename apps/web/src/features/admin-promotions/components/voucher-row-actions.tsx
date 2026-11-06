import type { TFunction } from 'i18next';

import { displayStatus, type PlatformVoucher } from '@/features/admin-promotions/types';
import { ActionsCell, Button } from '@/shared/ui';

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
 * Which buttons a row offers follows its status (DR-0042 §4): a running voucher
 * is edited or paused; a paused one is resumed; one that has run out of days or
 * redemptions is extended. "Xoá" stays visible but disabled once the voucher has
 * been redeemed, with the reason attached, because the server would refuse it
 * (Q36) and a missing button reads as a missing feature.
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
  const reasonId = `voucher-delete-reason-${voucher.id}`;

  if (isFinished) {
    return (
      <ActionsCell>
        <Button
          size="sm"
          onClick={() => {
            onExtend(voucher);
          }}
        >
          {t('actions.extend')}
        </Button>
      </ActionsCell>
    );
  }

  return (
    <ActionsCell>
      <Button
        size="sm"
        variant="outline"
        onClick={() => {
          onEdit(voucher);
        }}
      >
        {t('actions.edit')}
      </Button>
      {status === 'RUNNING' ? (
        <Button
          size="sm"
          variant="outline"
          onClick={() => {
            onPause(voucher);
          }}
        >
          {t('actions.pause')}
        </Button>
      ) : null}
      {status === 'PAUSED' ? (
        <Button
          size="sm"
          variant="outline"
          isLoading={resumingId === voucher.id}
          onClick={() => {
            onResume(voucher);
          }}
        >
          {t('actions.resume')}
        </Button>
      ) : null}
      {status === 'RUNNING' ? null : (
        <>
          <Button
            size="sm"
            variant="ghost"
            disabled={isDeleteBlocked}
            title={isDeleteBlocked ? t('actions.deleteBlocked') : undefined}
            aria-describedby={isDeleteBlocked ? reasonId : undefined}
            onClick={() => {
              onDelete(voucher);
            }}
          >
            {t('actions.delete')}
          </Button>
          {isDeleteBlocked ? (
            <span id={reasonId} className="sr-only">
              {t('actions.deleteBlocked')}
            </span>
          ) : null}
        </>
      )}
    </ActionsCell>
  );
}
