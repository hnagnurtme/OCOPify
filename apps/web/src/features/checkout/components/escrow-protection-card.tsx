import { CheckCircle2, ShieldCheck } from 'lucide-react';
import { Link } from 'react-router-dom';

import { formatVnd } from '@/features/home';

export interface EscrowProtectionCardProps {
  amountMinor: number;
}

export function EscrowProtectionCard({ amountMinor }: EscrowProtectionCardProps) {
  return (
    <div
      data-testid="escrow-protection-card"
      className="space-y-3 rounded-xl border border-emerald-100/80 bg-gradient-to-br from-emerald-50/40 via-white to-teal-50/20 p-5 shadow-[0_1px_3px_rgba(0,0,0,0.03)]"
    >
      <div className="flex items-center gap-2.5">
        <div className="flex h-9 w-9 items-center justify-center rounded-full bg-emerald-100/70 text-[#1E4D2B]">
          <ShieldCheck className="h-5 w-5" />
        </div>
        <div>
          <h3 className="text-sm font-bold text-gray-900">Đảm bảo quyền lợi khách hàng</h3>
          <p className="text-xs text-gray-500">Cam kết chất lượng sản phẩm OCOP Việt Nam</p>
        </div>
      </div>

      <p className="text-xs leading-relaxed text-gray-600">
        Đơn hàng trị giá{' '}
        <strong className="font-bold text-[#1E4D2B]">{formatVnd(amountMinor)}</strong> của bạn được
        đảm bảo 100%. Người bán chỉ nhận thanh toán khi bạn đã nhận đủ hàng và xác nhận hài lòng.
      </p>

      <div className="grid grid-cols-1 gap-2 pt-1 text-[11px] text-gray-600 sm:grid-cols-2">
        <div className="flex items-center gap-1.5">
          <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
          <span>Đổi trả 100% nếu sản phẩm bị lỗi/hư hỏng</span>
        </div>
        <div className="flex items-center gap-1.5">
          <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
          <span>Sản phẩm OCOP nguồn gốc rõ ràng</span>
        </div>
      </div>

      <div className="border-t border-emerald-100/60 pt-2 text-right">
        <Link
          to="/policies/quality"
          className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-800 transition-colors hover:text-emerald-950 hover:underline"
        >
          <span>Tìm hiểu chính sách bảo vệ thanh toán 72 giờ →</span>
        </Link>
      </div>
    </div>
  );
}
