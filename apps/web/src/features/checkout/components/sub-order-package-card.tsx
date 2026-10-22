import { CheckCircle2, CircleDot, Package, Star, Store } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';

import { ConfirmEscrowModal } from '@/features/checkout/components/confirm-escrow-modal';
import type { SubOrderPackage } from '@/features/checkout/types';
import { formatVnd } from '@/features/home';

export interface SubOrderPackageCardProps {
  packageData: SubOrderPackage;
  totalPackages: number;
}

const TIMELINE_STEPS = [
  { key: 'PENDING_PAYMENT', label: 'Đã đặt hàng & thanh toán' },
  { key: 'AWAITING_CONFIRMATION', label: 'Chờ cửa hàng xác nhận' },
  { key: 'CONFIRMED', label: 'Bưu tá lấy hàng từ cửa hàng' },
  { key: 'SHIPPING', label: 'Đang vận chuyển' },
  { key: 'DELIVERED', label: 'Giao hàng thành công' },
  { key: 'COMPLETED', label: 'Giao dịch hoàn tất' },
] as const;

export function SubOrderPackageCard({ packageData, totalPackages }: SubOrderPackageCardProps) {
  const [isConfirmModalOpen, setIsConfirmModalOpen] = useState(false);

  const currentStepIndex = (() => {
    switch (packageData.status) {
      case 'PENDING_PAYMENT':
        return 0;
      case 'AWAITING_CONFIRMATION':
        return 1;
      case 'CONFIRMED':
      case 'PACKING':
        return 2;
      case 'SHIPPING':
        return 3;
      case 'DELIVERED':
        return 4;
      case 'COMPLETED':
        return 5;
      default:
        return 1;
    }
  })();

  const canReleaseEscrow =
    packageData.status === 'DELIVERED' ||
    (packageData.status === 'SHIPPING' && packageData.escrowStatus === 'HOLDING');

  const isEscrowReleased = packageData.escrowStatus === 'RELEASED';

  return (
    <div
      data-testid={`sub-order-package-${packageData.subOrderCode}`}
      className="space-y-4 overflow-hidden rounded-xl border border-slate-100 bg-white shadow-[0_1px_3px_rgba(0,0,0,0.03)]"
    >
      {/* 1. Header HTX và Kiện số */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100/80 bg-slate-50/50 px-5 py-3.5">
        <div className="flex items-center gap-2.5">
          <span className="rounded-md bg-[#1E4D2B] px-2.5 py-1 text-xs font-bold text-white">
            Kiện {packageData.packageIndex}/{totalPackages}
          </span>
          <Store className="h-4 w-4 text-slate-500" />
          <Link
            to={`/vendors/${packageData.vendorSlug}`}
            className="text-sm font-bold text-slate-900 transition-colors hover:text-[#1E4D2B]"
          >
            {packageData.vendorName}
          </Link>
        </div>

        <div className="flex items-center gap-2">
          <span className="font-mono text-xs text-slate-400">#{packageData.subOrderCode}</span>
          <span className="rounded-full border border-emerald-100/80 bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-800">
            {isEscrowReleased ? 'Đã hoàn tất thanh toán' : 'Đã thanh toán an toàn'}
          </span>
        </div>
      </div>

      {/* 2. Danh sách sản phẩm trong kiện */}
      <div className="divide-y divide-slate-100/70 px-5">
        {packageData.items.map((item) => (
          <div key={item.id} className="flex items-center gap-4 py-3">
            <div className="h-16 w-16 shrink-0 overflow-hidden rounded-lg border border-slate-100 bg-slate-50/60">
              {item.thumbnailUrlSnapshot ? (
                <img
                  src={item.thumbnailUrlSnapshot}
                  alt={item.productNameSnapshot}
                  className="h-full w-full object-cover"
                />
              ) : (
                <div className="flex h-full w-full items-center justify-center text-slate-300">
                  <Package className="h-6 w-6" />
                </div>
              )}
            </div>

            <div className="min-w-0 flex-1">
              <h4 className="line-clamp-1 text-sm font-semibold text-slate-900">
                {item.productNameSnapshot}
              </h4>
              <p className="mt-0.5 text-xs text-slate-500">
                {item.variantNameSnapshot} • {item.unitLabelSnapshot}
              </p>
              {item.ocopStarRatingSnapshot && (
                <div className="mt-1 flex w-fit items-center gap-1 rounded bg-amber-50 px-2 py-0.5 text-[11px] font-bold text-amber-700">
                  <Star className="h-3 w-3 fill-amber-500 text-amber-500" />
                  <span>OCOP {item.ocopStarRatingSnapshot} Sao</span>
                </div>
              )}
            </div>

            <div className="text-right">
              <div className="text-sm font-bold text-slate-900">
                {formatVnd(item.lineTotalMinor)}
              </div>
              <div className="text-xs text-slate-400">
                {formatVnd(item.unitPriceMinor)} x {item.quantity}
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* 3. Lộ trình vận chuyển 6 bước dọc */}
      <div className="border-t border-slate-100/80 bg-slate-50/30 px-5 py-4">
        <h4 className="mb-3 text-xs font-bold uppercase tracking-wider text-slate-500">
          Lộ trình vận chuyển
        </h4>

        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
          {TIMELINE_STEPS.map((step, idx) => {
            const isCompleted = idx < currentStepIndex;
            const isCurrent = idx === currentStepIndex;

            return (
              <div
                key={step.key}
                data-testid={`timeline-step-${step.key}`}
                className={`relative flex flex-col items-center rounded-lg border p-2 text-center transition-all ${
                  isCurrent
                    ? 'shadow-xs border-[#1E4D2B] bg-emerald-50/60'
                    : isCompleted
                      ? 'border-slate-100 bg-white text-slate-700'
                      : 'border-transparent text-slate-400 opacity-60'
                }`}
              >
                <div className="mb-1.5">
                  {isCompleted ? (
                    <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                  ) : isCurrent ? (
                    <CircleDot className="h-4 w-4 animate-pulse text-[#1E4D2B]" />
                  ) : (
                    <span className="flex h-4 w-4 items-center justify-center rounded-full border border-slate-200 text-[10px] text-slate-500">
                      {idx + 1}
                    </span>
                  )}
                </div>
                <span className="text-[11px] font-medium leading-tight">{step.label}</span>
              </div>
            );
          })}
        </div>
      </div>

      {/* 4. Footer Kiện hàng & Nút Xác nhận nhận hàng */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100/80 bg-white px-5 py-3.5">
        <div className="text-xs text-slate-600">
          <span>Tiền kiện hàng: </span>
          <strong className="text-sm font-bold text-[#1E4D2B]">
            {formatVnd(packageData.payableMinor)}
          </strong>
        </div>

        <div className="flex items-center gap-2">
          {canReleaseEscrow && (
            <button
              type="button"
              data-testid="release-escrow-trigger-btn"
              onClick={() => {
                setIsConfirmModalOpen(true);
              }}
              className="inline-flex h-9 items-center justify-center rounded-lg bg-[#1E4D2B] px-4 text-xs font-bold text-white transition-colors hover:bg-[#166534]"
            >
              Đã Nhận Và Hài Lòng (Giải Ngân)
            </button>
          )}

          {isEscrowReleased && (
            <span
              data-testid="escrow-released-badge"
              className="inline-flex items-center gap-1 rounded-lg border border-emerald-200/80 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-700"
            >
              <CheckCircle2 className="h-3.5 w-3.5" />
              Đã hoàn tất thanh toán cho cửa hàng
            </span>
          )}
        </div>
      </div>

      {/* Modal xác nhận giải ngân Escrow */}
      <ConfirmEscrowModal
        isOpen={isConfirmModalOpen}
        onClose={() => {
          setIsConfirmModalOpen(false);
        }}
        packageData={packageData}
      />
    </div>
  );
}
