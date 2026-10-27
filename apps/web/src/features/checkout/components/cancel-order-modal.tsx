import { AlertTriangle, X } from 'lucide-react';
import React, { useState } from 'react';
import { createPortal } from 'react-dom';

import { useCancelOrder } from '@/features/checkout/api/use-cancel-order';
import { cn } from '@/lib/utils';
import { Alert, Button, useToast } from '@/shared/ui';

const CANCEL_REASONS = [
  'Muốn thay đổi địa chỉ nhận hàng',
  'Muốn thay đổi phương thức thanh toán',
  'Muốn nhập/thay đổi mã giảm giá',
  'Thời gian giao hàng dự kiến quá lâu',
  'Đổi ý, không muốn mua nữa',
  'Khác',
];

export interface CancelOrderModalProps {
  isOpen: boolean;
  onClose: () => void;
  orderCode: string;
  isConfirmedOrPacking?: boolean | undefined;
  onSuccess?: () => void;
}

export const CancelOrderModal: React.FC<CancelOrderModalProps> = ({
  isOpen,
  onClose,
  orderCode,
  isConfirmedOrPacking = false,
  onSuccess,
}) => {
  const { showToast } = useToast();
  const [selectedReason, setSelectedReason] = useState<string>(CANCEL_REASONS[0] ?? '');
  const [customReason, setCustomReason] = useState('');
  const cancelOrderMutation = useCancelOrder();

  if (!isOpen) return null;

  const handleConfirm = () => {
    const finalReason =
      selectedReason === 'Khác' ? customReason.trim() || 'Lý do khác' : selectedReason;

    cancelOrderMutation.mutate(
      {
        orderCode,
        body: { reason: finalReason },
      },
      {
        onSuccess: () => {
          showToast({
            type: 'success',
            message: isConfirmedOrPacking
              ? 'Đã gửi yêu cầu hủy đơn hàng tới Cửa hàng để xét duyệt.'
              : 'Đơn hàng đã được hủy thành công.',
          });
          onSuccess?.();
          onClose();
        },
        onError: (err) => {
          showToast({
            type: 'error',
            message: err.message || 'Không thể hủy đơn hàng vào lúc này.',
          });
        },
      },
    );
  };

  const modalContent = (
    <div
      data-testid="cancel-order-modal-overlay"
      className="bg-overlay backdrop-blur-xs animate-in fade-in fixed inset-0 z-50 flex items-center justify-center p-4 duration-200"
    >
      <div className="rounded-overlay border-border bg-card relative z-10 w-full max-w-md overflow-hidden border shadow-2xl">
        {/* Header màu xanh đặc trưng OCOPify */}
        <div className="bg-primary text-primary-foreground px-5 py-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="rounded-surface text-primary-foreground shadow-2xs flex size-9 items-center justify-center bg-white/15">
                <AlertTriangle className="size-5" />
              </div>
              <div>
                <h3 className="text-body font-bold tracking-tight text-white">
                  {isConfirmedOrPacking ? 'Yêu cầu hủy đơn hàng' : 'Hủy đơn hàng'}
                </h3>
                <p className="text-caption mt-0.5 text-white/80">Mã đơn hàng: #{orderCode}</p>
              </div>
            </div>
            <button
              type="button"
              aria-label="Đóng popup hủy"
              onClick={onClose}
              className="rounded-surface cursor-pointer p-1.5 text-white/80 transition-colors hover:bg-white/15 hover:text-white"
            >
              <X className="size-5" />
            </button>
          </div>
        </div>

        {/* Nội dung bên trong chuẩn Design Tokens OCOPify */}
        <div className="space-y-4 p-5">
          {/* Warning Banner */}
          {isConfirmedOrPacking ? (
            <Alert tone="warning">
              Đơn hàng đã được Người bán đóng gói. Yêu cầu hủy sẽ được gửi đến Cửa hàng để xét duyệt
              trước khi hủy chính thức.
            </Alert>
          ) : (
            <Alert tone="info">
              Đơn hàng sẽ được hủy ngay lập tức. Các mã ưu đãi và giữ chỗ tồn kho sẽ được hoàn trả
              tự động.
            </Alert>
          )}

          {/* Danh sách lý do */}
          <div className="space-y-2">
            <span className="text-label text-foreground font-bold">
              Vui lòng chọn lý do hủy đơn:
            </span>
            <div className="space-y-2">
              {CANCEL_REASONS.map((reason) => {
                const isSelected = selectedReason === reason;
                return (
                  <label
                    key={reason}
                    className={cn(
                      'rounded-surface text-label flex cursor-pointer items-center gap-3 border p-3 transition-all',
                      isSelected
                        ? 'border-primary bg-selected text-foreground shadow-2xs font-semibold'
                        : 'border-border bg-card text-foreground-secondary hover:border-border-strong hover:bg-muted/50',
                    )}
                  >
                    <div
                      className={cn(
                        'rounded-pill flex size-4 shrink-0 items-center justify-center border transition-all',
                        isSelected ? 'border-primary bg-primary' : 'border-border-strong bg-card',
                      )}
                    >
                      {isSelected && <div className="rounded-pill size-1.5 bg-white" />}
                    </div>

                    <input
                      type="radio"
                      name="cancelReason"
                      value={reason}
                      checked={isSelected}
                      onChange={() => {
                        setSelectedReason(reason);
                      }}
                      className="sr-only"
                    />
                    <span>{reason}</span>
                  </label>
                );
              })}
            </div>

            {selectedReason === 'Khác' && (
              <textarea
                rows={2}
                value={customReason}
                onChange={(e) => {
                  setCustomReason(e.target.value);
                }}
                placeholder="Nhập lý do chi tiết của bạn..."
                className="rounded-surface border-input bg-card text-label text-foreground placeholder:text-muted-foreground focus:border-input-focus focus:ring-ring mt-2 w-full border p-2.5 outline-none transition-all focus:ring-1"
              />
            )}
          </div>

          {/* Action buttons footer */}
          <div className="border-border flex items-center justify-end gap-3 border-t pt-4">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={onClose}
              disabled={cancelOrderMutation.isPending}
            >
              Không phải bây giờ
            </Button>
            <Button
              type="button"
              variant="destructive"
              size="sm"
              data-testid="submit-cancel-order-btn"
              onClick={handleConfirm}
              disabled={cancelOrderMutation.isPending}
              isLoading={cancelOrderMutation.isPending}
            >
              {isConfirmedOrPacking ? 'Gửi yêu cầu hủy' : 'Xác nhận hủy đơn'}
            </Button>
          </div>
        </div>
      </div>
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(modalContent, document.body) : null;
};
