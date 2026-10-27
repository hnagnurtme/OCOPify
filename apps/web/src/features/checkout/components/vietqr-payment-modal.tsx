import { Building2, Check, CheckCircle2, Copy, Loader2, User, X } from 'lucide-react';
import { useState } from 'react';
import { createPortal } from 'react-dom';

import { useOrderDetail, useVerifyPayment } from '@/features/checkout/api';
import { VietQrIcon } from '@/features/checkout/components/payment-icons';
import type { ActivePaymentInfo } from '@/features/checkout/types';
import { formatVnd } from '@/features/home';
import { useToast } from '@/shared/ui';

export interface VietQrPaymentModalProps {
  isOpen: boolean;
  onClose: () => void;
  orderCode: string;
  activePayment: ActivePaymentInfo | null;
  onPaymentSuccess?: () => void;
}

export function VietQrPaymentModal({
  isOpen,
  onClose,
  orderCode,
  activePayment,
  onPaymentSuccess,
}: VietQrPaymentModalProps) {
  const { showToast } = useToast();
  const [copiedField, setCopiedField] = useState<'account' | 'content' | null>(null);

  const { data: currentOrder } = useOrderDetail(orderCode, isOpen);
  const verifyPaymentMutation = useVerifyPayment();

  if (!isOpen || typeof document === 'undefined') return null;

  const nextAction = activePayment?.nextAction;
  const isQrAction = nextAction?.type === 'QR_CODE';
  const qrData = isQrAction ? nextAction : null;

  const isPaid = currentOrder?.status === 'PAID' || currentOrder?.status === 'PROCESSING';

  const handleCopy = (text: string, field: 'account' | 'content') => {
    void navigator.clipboard.writeText(text);
    setCopiedField(field);
    showToast({
      type: 'success',
      message:
        field === 'account' ? 'Đã sao chép số tài khoản!' : 'Đã sao chép nội dung chuyển khoản!',
    });
    setTimeout(() => {
      setCopiedField(null);
    }, 2000);
  };

  const handleVerifyNow = () => {
    verifyPaymentMutation.mutate(orderCode, {
      onSuccess: (data) => {
        if (data.status === 'PAID' || data.status === 'PROCESSING') {
          showToast({
            type: 'success',
            message: 'Thanh toán thành công!',
          });
          onPaymentSuccess?.();
        } else {
          showToast({
            type: 'info',
            message: 'Chưa nhận được giao dịch. Vui lòng kiểm tra lại sau giây lát.',
          });
        }
      },
      onError: (err) => {
        showToast({ type: 'error', message: err.message || 'Lỗi đối soát thanh toán' });
      },
    });
  };

  return createPortal(
    <div
      data-testid="vietqr-modal-overlay"
      className="backdrop-blur-xs animate-in fade-in fixed inset-0 z-[100] flex items-center justify-center bg-black/60 p-4 duration-200"
    >
      <div className="relative z-10 w-full max-w-md overflow-hidden rounded-2xl border border-gray-100 bg-white shadow-2xl">
        {/* Header Modal - Xanh chủ đạo OCOP tinh giản */}
        <div className="bg-[#1E4D2B] px-5 py-4 text-white">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="shadow-xs flex h-9 w-9 items-center justify-center rounded-xl bg-white/10">
                <VietQrIcon className="h-5 w-5" />
              </div>
              <div>
                <h3 className="text-base font-bold tracking-tight">
                  Thanh toán đơn hàng qua VietQR
                </h3>
                <p className="mt-0.5 text-xs text-emerald-100/80">
                  Quét mã QR để thanh toán đơn hàng
                </p>
              </div>
            </div>

            <button
              type="button"
              aria-label="Đóng modal"
              onClick={onClose}
              className="rounded-full p-1.5 text-white/80 transition-colors hover:bg-white/15 hover:text-white"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* Nội dung chuyển khoản tinh gọn */}
        <div className="max-h-[82vh] space-y-4 overflow-y-auto p-5">
          {isPaid ? (
            <div data-testid="vietqr-paid-state" className="space-y-3 py-6 text-center">
              <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-emerald-100 text-[#1E4D2B]">
                <CheckCircle2 className="h-10 w-10" />
              </div>
              <h4 className="text-xl font-bold text-gray-900">Thanh toán thành công!</h4>
              <p className="mx-auto max-w-xs text-xs leading-relaxed text-gray-600">
                Đơn hàng <strong className="font-semibold text-gray-900">#{orderCode}</strong> đã
                được thanh toán thành công.
              </p>
              <div className="pt-2">
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onPaymentSuccess?.();
                  }}
                  className="inline-flex h-10 items-center justify-center rounded-xl bg-[#1E4D2B] px-6 text-sm font-bold text-white transition-all hover:bg-[#166534]"
                >
                  Xem chi tiết đơn hàng
                </button>
              </div>
            </div>
          ) : (
            <>
              {/* Số tiền cần thanh toán */}
              <div className="rounded-xl border border-emerald-100 bg-[#F7FBF8] p-3 text-center">
                <span className="text-xs font-medium text-gray-500">Số tiền thanh toán</span>
                <div
                  data-testid="vietqr-amount"
                  className="mt-0.5 text-2xl font-black tracking-tight text-[#1E4D2B]"
                >
                  {formatVnd(activePayment?.amountMinor ?? 0)}
                </div>
                <div className="mt-0.5 flex items-center justify-center gap-1.5 text-xs text-gray-400">
                  <span>Mã đơn:</span>
                  <span className="font-mono font-semibold text-gray-700">#{orderCode}</span>
                </div>
              </div>

              {/* Khung quét mã VietQR */}
              <div className="space-y-1.5 text-center">
                <div className="shadow-xs mx-auto flex h-52 w-52 items-center justify-center rounded-xl border border-gray-200 bg-white p-2.5">
                  {qrData?.qrImageUrl ? (
                    <img
                      src={qrData.qrImageUrl}
                      alt="Mã QR thanh toán VietQR"
                      data-testid="vietqr-image"
                      className="h-full w-full rounded-lg object-contain"
                    />
                  ) : (
                    <div className="flex flex-col items-center justify-center gap-2 text-gray-400">
                      <Loader2 className="h-7 w-7 animate-spin text-[#1E4D2B]" />
                      <span className="text-xs font-medium">Đang tạo mã QR...</span>
                    </div>
                  )}
                </div>

                <p className="text-xs text-gray-500">
                  Mở ứng dụng ngân hàng hoặc ví điện tử để quét mã
                </p>
              </div>

              {/* Bảng chi tiết thông tin chuyển khoản */}
              {qrData && (
                <div className="space-y-2.5 rounded-xl border border-gray-200 bg-white p-3.5 text-xs">
                  <div className="flex items-center justify-between border-b border-gray-100 pb-2">
                    <span className="flex items-center gap-1.5 text-gray-500">
                      <Building2 className="h-3.5 w-3.5 text-gray-400" />
                      Ngân hàng:
                    </span>
                    <span data-testid="vietqr-bank-name" className="font-semibold text-gray-900">
                      {qrData.bankName}
                    </span>
                  </div>

                  <div className="flex items-center justify-between border-b border-gray-100 pb-2">
                    <span className="flex items-center gap-1.5 text-gray-500">
                      <User className="h-3.5 w-3.5 text-gray-400" />
                      Chủ tài khoản:
                    </span>
                    <span
                      data-testid="vietqr-holder-name"
                      className="font-semibold uppercase text-gray-900"
                    >
                      {qrData.accountHolderName}
                    </span>
                  </div>

                  {/* Số tài khoản */}
                  <div className="flex items-center justify-between border-b border-gray-100 pb-2">
                    <span className="text-gray-500">Số tài khoản:</span>
                    <div className="flex items-center gap-2">
                      <span
                        data-testid="vietqr-account-number"
                        className="rounded border border-gray-200 bg-gray-50 px-2 py-0.5 font-mono text-sm font-bold text-gray-900"
                      >
                        {qrData.accountNumber}
                      </span>
                      <button
                        type="button"
                        data-testid="copy-account-btn"
                        onClick={() => {
                          handleCopy(qrData.accountNumber, 'account');
                        }}
                        className="inline-flex items-center gap-1 rounded-md bg-gray-100 px-2 py-0.5 text-[11px] font-medium text-gray-700 transition-colors hover:bg-gray-200"
                        title="Sao chép số tài khoản"
                      >
                        {copiedField === 'account' ? (
                          <>
                            <Check className="h-3 w-3 text-emerald-600" />
                            <span className="font-semibold text-emerald-700">Đã chép</span>
                          </>
                        ) : (
                          <>
                            <Copy className="h-3 w-3 text-gray-500" />
                            <span>Sao chép</span>
                          </>
                        )}
                      </button>
                    </div>
                  </div>

                  {/* Nội dung chuyển khoản */}
                  <div className="flex items-center justify-between rounded-lg border border-amber-200/60 bg-amber-50/70 p-2.5">
                    <div>
                      <span className="block text-[11px] font-semibold text-amber-900">
                        Nội dung chuyển khoản:
                      </span>
                      <span
                        data-testid="vietqr-transfer-content"
                        className="mt-0.5 block font-mono text-sm font-extrabold tracking-wide text-[#1E4D2B]"
                      >
                        {qrData.transferContent}
                      </span>
                    </div>

                    <button
                      type="button"
                      data-testid="copy-content-btn"
                      onClick={() => {
                        handleCopy(qrData.transferContent, 'content');
                      }}
                      className="inline-flex items-center gap-1 rounded-md bg-[#1E4D2B] px-2.5 py-1 text-xs font-semibold text-white transition-colors hover:bg-[#166534]"
                      title="Sao chép nội dung"
                    >
                      {copiedField === 'content' ? (
                        <>
                          <Check className="h-3 w-3 text-emerald-200" />
                          <span>Đã chép</span>
                        </>
                      ) : (
                        <>
                          <Copy className="h-3 w-3" />
                          <span>Sao chép</span>
                        </>
                      )}
                    </button>
                  </div>

                  <p className="pt-0.5 text-[11px] leading-normal text-gray-500">
                    Vui lòng chuyển đúng số tiền và nội dung ở trên để đơn hàng được xác nhận tự
                    động.
                  </p>
                </div>
              )}

              {/* Nút kiểm tra trạng thái */}
              <div className="pt-1">
                <button
                  type="button"
                  data-testid="verify-now-btn"
                  onClick={handleVerifyNow}
                  disabled={verifyPaymentMutation.isPending}
                  className="shadow-xs flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-[#1E4D2B] text-sm font-bold text-white transition-all hover:bg-[#166534] disabled:opacity-60"
                >
                  {verifyPaymentMutation.isPending ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <CheckCircle2 className="h-4 w-4" />
                  )}
                  Tôi đã chuyển khoản
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </div>,
    document.body,
  );
}
