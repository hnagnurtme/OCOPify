import { ShieldCheck } from 'lucide-react';

export function StockReservationExplainer() {
  return (
    <div
      data-testid="stock-reservation-explainer"
      className="space-y-4 rounded-xl border border-slate-100 bg-white p-5 shadow-[0_1px_3px_rgba(0,0,0,0.03)]"
    >
      <div className="flex items-center gap-2 border-b border-slate-100/80 pb-3">
        <ShieldCheck className="h-5 w-5 text-[#1E4D2B]" />
        <h3 className="text-sm font-bold text-gray-900">Giữ tồn kho hoạt động như thế nào?</h3>
      </div>

      <div className="space-y-3.5 text-xs">
        <div className="flex items-start gap-3">
          <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#1E4D2B] text-[10px] font-bold text-white">
            1
          </span>
          <div>
            <p className="font-semibold text-gray-800">Khóa tồn kho độc quyền 15 phút</p>
            <p className="mt-0.5 leading-relaxed text-gray-500">
              Ngay khi bấm Đặt hàng, số lượng sản phẩm từ các cửa hàng sẽ được khóa riêng cho bạn,
              không ai có thể mua tranh.
            </p>
          </div>
        </div>

        <div className="flex items-start gap-3">
          <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#1E4D2B] text-[10px] font-bold text-white">
            2
          </span>
          <div>
            <p className="font-semibold text-gray-800">Quét mã QR VietQR hoặc Ví điện tử</p>
            <p className="mt-0.5 leading-relaxed text-gray-500">
              Thực hiện chuyển khoản trong 15 phút. Thanh toán sẽ được bảo vệ an toàn cho đến khi
              bạn nhận đủ hàng.
            </p>
          </div>
        </div>

        <div className="flex items-start gap-3">
          <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#F97316] text-[10px] font-bold text-white">
            3
          </span>
          <div>
            <p className="font-semibold text-gray-800">Tự động hoàn kho nếu quá hạn</p>
            <p className="mt-0.5 leading-relaxed text-gray-500">
              Nếu không hoàn tất thanh toán sau 15 phút, đơn tự động hủy và tồn kho được hoàn trả
              ngay lập tức cho các khách hàng khác.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
