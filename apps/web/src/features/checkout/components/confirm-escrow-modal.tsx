import { CheckCircle2, X } from 'lucide-react';
import { createPortal } from 'react-dom';

import { useConfirmDelivery } from '@/features/checkout/api';
import type { SubOrderPackage } from '@/features/checkout/types';
import { Button, useToast } from '@/shared/ui';

export interface ConfirmEscrowModalProps {
  isOpen: boolean;
  onClose: () => void;
  packageData: SubOrderPackage;
}

export function ConfirmEscrowModal({ isOpen, onClose, packageData }: ConfirmEscrowModalProps) {
  const { showToast } = useToast();
  const confirmDeliveryMutation = useConfirmDelivery();

  if (!isOpen || typeof document === 'undefined') return null;

  const handleConfirm = () => {
    confirmDeliveryMutation.mutate(packageData.id, {
      onSuccess: () => {
        showToast({
          type: 'success',
          message: `Đã xác nhận nhận kiện hàng từ ${packageData.vendorName}! Giao dịch hoàn tất thành công.`,
        });
        onClose();
      },
      onError: (err) => {
        showToast({
          type: 'error',
          message: err.message || 'Không thể xác nhận nhận hàng lúc này.',
        });
      },
    });
  };

  return createPortal(
    <div
      data-testid="confirm-escrow-modal-overlay"
      className="bg-overlay backdrop-blur-xs animate-in fade-in fixed inset-0 z-50 flex items-center justify-center p-4 duration-200"
    >
      <div className="rounded-overlay border-border bg-card relative z-10 w-full max-w-md border p-6 shadow-2xl">
        <div className="border-border flex items-center justify-between border-b pb-3.5">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="text-primary size-5" />
            <h3 className="text-body text-foreground font-bold">Xác nhận đã nhận hàng</h3>
          </div>
          <button
            type="button"
            aria-label="Đóng xác nhận"
            onClick={onClose}
            className="rounded-surface text-muted-foreground hover:text-foreground hover:bg-muted cursor-pointer p-1 transition-colors"
          >
            <X className="size-5" />
          </button>
        </div>

        <div className="text-body text-foreground-secondary my-5 leading-relaxed">
          Bạn có chắc chắn muốn xác nhận đã nhận kiện hàng{' '}
          <strong className="text-foreground font-bold">Kiện {packageData.packageIndex}</strong> từ{' '}
          <strong className="text-foreground font-bold">{packageData.vendorName}</strong>?
        </div>

        <div className="border-border flex items-center justify-end gap-3 border-t pt-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={onClose}
            disabled={confirmDeliveryMutation.isPending}
          >
            Hủy bỏ
          </Button>
          <Button
            type="button"
            variant="primary"
            size="sm"
            data-testid="submit-release-escrow-btn"
            onClick={handleConfirm}
            disabled={confirmDeliveryMutation.isPending}
            isLoading={confirmDeliveryMutation.isPending}
          >
            Xác nhận
          </Button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
