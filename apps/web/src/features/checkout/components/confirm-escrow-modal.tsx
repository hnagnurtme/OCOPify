import { AlertCircle, Loader2, ShieldCheck, X } from 'lucide-react';
import { createPortal } from 'react-dom';

import { useConfirmDelivery } from '@/features/checkout/api';
import type { SubOrderPackage } from '@/features/checkout/types';
import { formatVnd } from '@/features/home';
import { useToast } from '@/shared/ui';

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
      className="backdrop-blur-xs fixed inset-0 z-[100] flex items-center justify-center bg-black/50 p-4"
    >
      <div className="relative z-10 w-full max-w-md rounded-2xl border border-slate-100 bg-white p-6 shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-100/80 pb-3">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-5 w-5 text-[#1E4D2B]" />
            <h3 className="text-base font-bold text-slate-900">Xác nhận nhận hàng & Giải ngân</h3>
          </div>
          <button
            type="button"
            aria-label="Đóng xác nhận"
            onClick={onClose}
            className="rounded p-1 text-slate-400 transition-colors hover:text-slate-600"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="my-4 space-y-3 text-xs leading-relaxed text-slate-600">
          <p>
            Bạn đang xác nhận đã nhận kiện hàng{' '}
            <strong className="font-bold text-slate-900">Kiện {packageData.packageIndex}</strong> từ{' '}
            <strong className="font-bold text-slate-900">{packageData.vendorName}</strong>.
          </p>

          <div className="space-y-1.5 rounded-xl border border-amber-200/70 bg-amber-50/70 p-3.5 text-amber-900">
            <div className="flex items-center gap-1.5 font-bold">
              <AlertCircle className="h-4 w-4 text-amber-600" />
              <span>Lưu ý quan trọng</span>
            </div>
            <p>
              Chỉ nhấn nút này khi bạn đã kiểm tra và hoàn toàn hài lòng với chất lượng sản phẩm.
              Sau khi xác nhận, đơn hàng sẽ hoàn tất và số tiền{' '}
              <strong className="font-bold text-[#1E4D2B]">
                {formatVnd(packageData.payableMinor)}
              </strong>{' '}
              sẽ được chuyển cho cửa hàng.
            </p>
          </div>
        </div>

        <div className="flex items-center justify-end gap-3 pt-2">
          <button
            type="button"
            onClick={onClose}
            disabled={confirmDeliveryMutation.isPending}
            className="h-10 rounded-xl border border-slate-200 px-4 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50"
          >
            Chưa nhận / Xem lại
          </button>
          <button
            type="button"
            data-testid="submit-release-escrow-btn"
            onClick={handleConfirm}
            disabled={confirmDeliveryMutation.isPending}
            className="flex h-10 items-center justify-center gap-1.5 rounded-xl bg-[#1E4D2B] px-5 text-xs font-bold text-white transition-colors hover:bg-[#166534] disabled:opacity-60"
          >
            {confirmDeliveryMutation.isPending && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
            Đã nhận đủ & Hài lòng (Giải ngân)
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
