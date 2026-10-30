import { Building2, CreditCard, ShieldAlert, X } from 'lucide-react';
import React, { useState } from 'react';
import { createPortal } from 'react-dom';

import {
  useRequestRefund,
  type RefundDestinationType,
  type RefundReason,
} from '@/features/checkout/api/use-request-refund';
import { formatVnd } from '@/features/home';
import { cn } from '@/lib/utils';
import { Button, useToast } from '@/shared/ui';

export interface RefundRequestModalProps {
  isOpen: boolean;
  onClose: () => void;
  subOrderId: string;
  subOrderCode: string;
  vendorName: string;
  payableMinor: number;
  onSuccess?: () => void;
}

const COMMON_BANKS = [
  { code: 'VCB', name: 'Vietcombank' },
  { code: 'MB', name: 'MB Bank' },
  { code: 'TCB', name: 'Techcombank' },
  { code: 'BIDV', name: 'BIDV' },
  { code: 'CTG', name: 'VietinBank' },
  { code: 'ACB', name: 'ACB' },
  { code: 'VPB', name: 'VPBank' },
  { code: 'TPB', name: 'TPBank' },
];

export const RefundRequestModal: React.FC<RefundRequestModalProps> = ({
  isOpen,
  onClose,
  subOrderId,
  subOrderCode,
  vendorName,
  payableMinor,
  onSuccess,
}) => {
  const { showToast } = useToast();
  const requestRefundMutation = useRequestRefund();

  const [reason, setReason] = useState<RefundReason>('PERISHABLE_DAMAGED');
  const [isReturnRequired, setIsReturnRequired] = useState<boolean>(false);
  const [destinationType, setDestinationType] = useState<RefundDestinationType>('BANK_ACCOUNT');

  // Bank fields
  const [bankCode, setBankCode] = useState<string>('VCB');
  const [bankName, setBankName] = useState<string>('Vietcombank');
  const [accountNumber, setAccountNumber] = useState<string>('');
  const [accountHolderName, setAccountHolderName] = useState<string>('');
  const [description, setDescription] = useState<string>('');

  if (!isOpen) return null;

  const handleSubmit = (e: React.SyntheticEvent) => {
    e.preventDefault();

    if (description.trim().length < 5) {
      showToast({
        type: 'error',
        message: 'Vui lòng nhập mô tả chi tiết lý do khiếu nại (ít nhất 5 ký tự).',
      });
      return;
    }

    if (destinationType === 'BANK_ACCOUNT') {
      if (!accountNumber.trim() || !accountHolderName.trim()) {
        showToast({
          type: 'error',
          message: 'Vui lòng điền đầy đủ số tài khoản và tên chủ tài khoản ngân hàng.',
        });
        return;
      }
    }

    const payload = {
      subOrderId,
      reason,
      isReturnRequired,
      refundDestinationType: destinationType,
      description: description.trim(),
      ...(destinationType === 'BANK_ACCOUNT'
        ? {
            bankAccount: {
              bankCode,
              bankName,
              accountNumber: accountNumber.trim(),
              accountHolderName: accountHolderName.trim().toUpperCase(),
              saveForFuture: true,
            },
          }
        : {}),
    };

    requestRefundMutation.mutate(payload, {
      onSuccess: () => {
        showToast({
          type: 'success',
          message:
            'Đã gửi yêu cầu Trả hàng / Hoàn tiền. Tiền hàng đã được TẠM GIỮ AN TOÀN để bảo vệ bạn!',
        });
        onSuccess?.();
        onClose();
      },
      onError: (err) => {
        showToast({
          type: 'error',
          message: err.message || 'Không thể gửi yêu cầu khiếu nại vào lúc này.',
        });
      },
    });
  };

  const modalContent = (
    <div
      data-testid="refund-request-modal-overlay"
      className="bg-overlay backdrop-blur-xs animate-in fade-in fixed inset-0 z-50 flex items-center justify-center p-4 duration-200"
    >
      <div className="rounded-overlay border-border bg-card relative z-10 max-h-[92vh] w-full max-w-lg overflow-y-auto border p-6 shadow-2xl">
        {/* Header */}
        <div className="border-border flex items-center justify-between border-b pb-3.5">
          <div className="flex items-center gap-2.5">
            <div className="rounded-surface bg-warning-light text-warning flex size-9 items-center justify-center">
              <ShieldAlert className="size-5" />
            </div>
            <div>
              <h3 className="text-body text-foreground font-bold">Yêu cầu Trả hàng / Hoàn tiền</h3>
              <p className="text-caption text-muted-foreground">
                Kiện hàng #{subOrderCode} • {vendorName} • Hoàn tối đa:{' '}
                <strong className="text-foreground font-semibold">{formatVnd(payableMinor)}</strong>
              </p>
            </div>
          </div>
          <button
            type="button"
            aria-label="Đóng popup hoàn tiền"
            onClick={onClose}
            className="rounded-surface text-muted-foreground hover:text-foreground hover:bg-muted cursor-pointer p-1 transition-colors"
          >
            <X className="size-5" />
          </button>
        </div>

        {/* Banner bảo đảm an toàn */}
        <div className="rounded-surface border-primary-light bg-primary-subtle text-primary text-caption mt-3.5 flex items-start gap-2.5 border p-3">
          <ShieldAlert className="mt-0.5 size-4 shrink-0" />
          <div className="text-caption leading-relaxed">
            <span className="font-bold">Đảm bảo an toàn thanh toán:</span> Số tiền thanh toán của
            kiện hàng này sẽ được tạm giữ an toàn trên hệ thống OCOPify cho đến khi khiếu nại được
            giải quyết.
          </div>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          {/* Lý do khiếu nại */}
          <div>
            <label htmlFor="refund-reason-select" className="text-label text-foreground font-bold">
              Lý do khiếu nại *
            </label>
            <select
              id="refund-reason-select"
              value={reason}
              onChange={(e) => {
                setReason(e.target.value as RefundReason);
              }}
              className="rounded-surface border-input bg-card text-label text-foreground focus:border-input-focus focus:ring-ring mt-1.5 w-full border p-2.5 outline-none focus:ring-1"
            >
              <option value="PERISHABLE_DAMAGED">
                Hàng tươi sống bị dập nát / hư hỏng do vận chuyển
              </option>
              <option value="QUALITY_DISPUTE">
                Hàng kém chất lượng / ôi thiu / sai mô tả OCOP
              </option>
              <option value="GOODS_RETURNED">
                Giao sai hoặc thiếu sản phẩm, muốn trả hàng về kho
              </option>
            </select>
          </div>

          {/* Phân nhánh: Chỉ hoàn tiền vs Trả hàng & Hoàn tiền */}
          <div>
            <span className="text-label text-foreground font-bold">Hình thức xử lý hàng *</span>
            <div className="mt-1.5 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <label
                className={cn(
                  'rounded-surface flex cursor-pointer items-start gap-2.5 border p-3 transition-colors',
                  !isReturnRequired
                    ? 'border-primary bg-selected text-foreground shadow-2xs font-semibold'
                    : 'border-border bg-card text-foreground-secondary hover:border-border-strong hover:bg-muted/50',
                )}
              >
                <input
                  type="radio"
                  name="returnRequired"
                  checked={!isReturnRequired}
                  onChange={() => {
                    setIsReturnRequired(false);
                  }}
                  className="accent-primary mt-0.5 size-4"
                />
                <span className="text-label font-bold">
                  Chỉ Hoàn Tiền (Nông sản tươi sống, không gửi trả)
                </span>
              </label>

              <label
                className={cn(
                  'rounded-surface flex cursor-pointer items-start gap-2.5 border p-3 transition-colors',
                  isReturnRequired
                    ? 'border-primary bg-selected text-foreground shadow-2xs font-semibold'
                    : 'border-border bg-card text-foreground-secondary hover:border-border-strong hover:bg-muted/50',
                )}
              >
                <input
                  type="radio"
                  name="returnRequired"
                  checked={isReturnRequired}
                  onChange={() => {
                    setIsReturnRequired(true);
                  }}
                  className="accent-primary mt-0.5 size-4"
                />
                <span className="text-label font-bold">
                  Trả Hàng & Hoàn Tiền (Đồ khô, thủ công... gửi trả lại)
                </span>
              </label>
            </div>
          </div>

          {/* Phương thức nhận tiền hoàn */}
          <div>
            <span className="text-label text-foreground font-bold">
              Phương thức nhận hoàn tiền *
            </span>
            <div className="mt-1.5 space-y-2">
              <label
                className={cn(
                  'rounded-surface flex cursor-pointer items-center justify-between border p-3 transition-colors',
                  destinationType === 'BANK_ACCOUNT'
                    ? 'border-primary bg-selected text-foreground shadow-2xs font-semibold'
                    : 'border-border bg-card text-foreground-secondary hover:border-border-strong hover:bg-muted/50',
                )}
              >
                <span className="flex items-center gap-2.5">
                  <Building2 className="text-primary size-4" />
                  <span className="text-label font-semibold">Chuyển khoản qua Ngân hàng</span>
                </span>
                <input
                  type="radio"
                  name="destinationType"
                  checked={destinationType === 'BANK_ACCOUNT'}
                  onChange={() => {
                    setDestinationType('BANK_ACCOUNT');
                  }}
                  className="accent-primary size-4"
                />
              </label>

              <label
                className={cn(
                  'rounded-surface flex cursor-pointer items-center justify-between border p-3 transition-colors',
                  destinationType === 'PLATFORM_VOUCHER'
                    ? 'border-primary bg-selected text-foreground shadow-2xs font-semibold'
                    : 'border-border bg-card text-foreground-secondary hover:border-border-strong hover:bg-muted/50',
                )}
              >
                <span className="flex items-center gap-2.5">
                  <CreditCard className="text-warning size-4" />
                  <span className="text-label">
                    <span className="block font-semibold">Voucher Sàn OCOPify 100%</span>
                    <span className="text-caption text-muted-foreground block">
                      Hoàn ngay tức thì, mua sắm sản phẩm khác không cần chờ ngân hàng
                    </span>
                  </span>
                </span>
                <input
                  type="radio"
                  name="destinationType"
                  checked={destinationType === 'PLATFORM_VOUCHER'}
                  onChange={() => {
                    setDestinationType('PLATFORM_VOUCHER');
                  }}
                  className="accent-primary size-4"
                />
              </label>
            </div>
          </div>

          {/* Form điền STK ngân hàng nếu chọn BANK_ACCOUNT */}
          {destinationType === 'BANK_ACCOUNT' && (
            <div className="rounded-surface border-border bg-muted/40 space-y-2.5 border p-3.5">
              <span className="text-label text-foreground font-bold">
                Thông tin tài khoản nhận tiền:
              </span>
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                <div>
                  <label htmlFor="refund-bank-code" className="text-caption text-muted-foreground">
                    Ngân hàng
                  </label>
                  <select
                    id="refund-bank-code"
                    value={bankCode}
                    onChange={(e) => {
                      const sel = COMMON_BANKS.find((b) => b.code === e.target.value);
                      setBankCode(e.target.value);
                      if (sel) setBankName(sel.name);
                    }}
                    className="rounded-control border-input bg-card text-label text-foreground mt-1 w-full border p-2"
                  >
                    {COMMON_BANKS.map((b) => (
                      <option key={b.code} value={b.code}>
                        {b.name} ({b.code})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="refund-account-number"
                    className="text-caption text-muted-foreground"
                  >
                    Số tài khoản
                  </label>
                  <input
                    id="refund-account-number"
                    type="text"
                    required
                    value={accountNumber}
                    onChange={(e) => {
                      setAccountNumber(e.target.value);
                    }}
                    placeholder="VD: 1029384756"
                    className="rounded-control border-input bg-card text-label text-foreground placeholder:text-muted-foreground mt-1 w-full border p-2"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="refund-account-holder"
                  className="text-caption text-muted-foreground"
                >
                  Tên chủ tài khoản (In hoa không dấu)
                </label>
                <input
                  id="refund-account-holder"
                  type="text"
                  required
                  value={accountHolderName}
                  onChange={(e) => {
                    setAccountHolderName(e.target.value.toUpperCase());
                  }}
                  placeholder="VD: NGUYEN VAN A"
                  className="rounded-control border-input bg-card text-label text-foreground placeholder:text-muted-foreground mt-1 w-full border p-2 font-semibold uppercase"
                />
              </div>
            </div>
          )}

          {/* Chi tiết phản hồi */}
          <div>
            <label htmlFor="refund-description" className="text-label text-foreground font-bold">
              Mô tả chi tiết tình trạng sản phẩm *
            </label>
            <textarea
              id="refund-description"
              required
              rows={3}
              value={description}
              onChange={(e) => {
                setDescription(e.target.value);
              }}
              placeholder="VD: Quả bưởi bị dập nát nửa quả do va chạm khi vận chuyển, bao bì rách..."
              className="rounded-surface border-input bg-card text-label text-foreground placeholder:text-muted-foreground focus:border-input-focus focus:ring-ring mt-1.5 w-full border p-2.5 outline-none focus:ring-1"
            />
          </div>

          {/* Action buttons */}
          <div className="border-border flex items-center justify-end gap-3 border-t pt-4">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={onClose}
              disabled={requestRefundMutation.isPending}
            >
              Hủy bỏ
            </Button>
            <Button
              type="submit"
              variant="destructive"
              size="sm"
              data-testid="submit-refund-btn"
              disabled={requestRefundMutation.isPending}
              isLoading={requestRefundMutation.isPending}
            >
              Gửi yêu cầu
            </Button>
          </div>
        </form>
      </div>
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(modalContent, document.body) : null;
};
