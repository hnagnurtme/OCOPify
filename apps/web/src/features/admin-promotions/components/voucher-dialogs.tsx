import { useTranslation } from 'react-i18next';

import { VoucherBudgetDialog } from '@/features/admin-promotions/components/voucher-budget-dialog';
import { VoucherExtendDialog } from '@/features/admin-promotions/components/voucher-extend-dialog';
import { VoucherFormDialog } from '@/features/admin-promotions/components/voucher-form-dialog';
import type { PlatformVoucher } from '@/features/admin-promotions/types';
import { ConfirmDialog } from '@/shared/ui';

/** The five modals of DR-0042 §4 plus the monthly budget (Q35); at most one is open. */
export type VoucherDialog =
  | { kind: 'create' }
  | { kind: 'budget'; month: string; allocatedMinor: number | null }
  | { kind: 'edit'; voucher: PlatformVoucher }
  | { kind: 'extend'; voucher: PlatformVoucher }
  | { kind: 'pause'; voucher: PlatformVoucher }
  | { kind: 'delete'; voucher: PlatformVoucher };

interface VoucherDialogsProps {
  dialog: VoucherDialog | null;
  isPausing: boolean;
  isDeleting: boolean;
  onClose: () => void;
  onSaved: (message: string) => void;
  onConfirmPause: (voucher: PlatformVoucher) => void;
  onConfirmDelete: (voucher: PlatformVoucher) => void;
}

/**
 * "Tạm dừng Voucher" confirms with a primary button, not a danger one, as Figma
 * draws it (`430:23809`): pausing is undone with one click on "Tiếp tục".
 * "Xoá Voucher" is the destructive one (`432:25249`).
 */
export function VoucherDialogs({
  dialog,
  isPausing,
  isDeleting,
  onClose,
  onSaved,
  onConfirmPause,
  onConfirmDelete,
}: VoucherDialogsProps) {
  const { t } = useTranslation('adminPromotions');

  if (dialog === null) return null;

  switch (dialog.kind) {
    case 'create':
      return <VoucherFormDialog voucher={undefined} onClose={onClose} onSaved={onSaved} />;
    case 'edit':
      return (
        <VoucherFormDialog
          key={dialog.voucher.id}
          voucher={dialog.voucher}
          onClose={onClose}
          onSaved={onSaved}
        />
      );
    case 'budget':
      return (
        <VoucherBudgetDialog
          month={dialog.month}
          allocatedMinor={dialog.allocatedMinor}
          onClose={onClose}
          onSaved={onSaved}
        />
      );
    case 'extend':
      return <VoucherExtendDialog voucher={dialog.voucher} onClose={onClose} onSaved={onSaved} />;
    case 'pause':
      return (
        <ConfirmDialog
          title={t('pause.title')}
          message={t('pause.message', { code: dialog.voucher.code })}
          confirmLabel={t('pause.confirm')}
          cancelLabel={t('form.cancel')}
          closeLabel={t('common.close')}
          tone="default"
          isPending={isPausing}
          onConfirm={() => {
            onConfirmPause(dialog.voucher);
          }}
          onCancel={onClose}
        />
      );
    case 'delete':
      return (
        <ConfirmDialog
          title={t('delete.title')}
          message={t('delete.message', { code: dialog.voucher.code })}
          confirmLabel={t('delete.confirm')}
          cancelLabel={t('form.cancel')}
          closeLabel={t('common.close')}
          tone="danger"
          isPending={isDeleting}
          onConfirm={() => {
            onConfirmDelete(dialog.voucher);
          }}
          onCancel={onClose}
        />
      );
  }
}
