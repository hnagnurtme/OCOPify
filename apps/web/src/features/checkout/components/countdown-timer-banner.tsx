import { AlertTriangle, Clock, RefreshCw } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';

export interface CountdownTimerBannerProps {
  expiresAt: string;
  onExpired?: () => void;
}

export function CountdownTimerBanner({ expiresAt, onExpired }: CountdownTimerBannerProps) {
  const [remainingSeconds, setRemainingSeconds] = useState<number>(() => {
    const diff = Math.floor((new Date(expiresAt).getTime() - Date.now()) / 1000);
    return Math.max(0, diff);
  });

  useEffect(() => {
    const interval = setInterval(() => {
      const diff = Math.floor((new Date(expiresAt).getTime() - Date.now()) / 1000);
      if (diff <= 0) {
        setRemainingSeconds(0);
        clearInterval(interval);
        onExpired?.();
      } else {
        setRemainingSeconds(diff);
      }
    }, 1000);

    return () => {
      clearInterval(interval);
    };
  }, [expiresAt, onExpired]);

  const minutes = Math.floor(remainingSeconds / 60);
  const seconds = remainingSeconds % 60;
  const formattedTime = `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
  const isExpired = remainingSeconds <= 0;
  const isUrgent = remainingSeconds > 0 && remainingSeconds <= 300;

  if (isExpired) {
    return (
      <div
        data-testid="countdown-expired-banner"
        className="rounded-xl border border-red-300 bg-red-50 p-4 text-red-900 shadow-sm"
      >
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-red-100 text-red-600">
              <AlertTriangle className="h-5 w-5" />
            </div>
            <div>
              <p className="font-bold">Đã hết thời gian giữ sản phẩm!</p>
              <p className="text-xs text-red-700">
                Đơn hàng tạm thời đã hết hạn 15 phút và số lượng tồn kho đã được hoàn trả lại cho
                cửa hàng.
              </p>
            </div>
          </div>
          <Link
            to="/cart"
            className="inline-flex h-9 items-center justify-center gap-1.5 rounded-lg bg-red-600 px-4 text-xs font-bold text-white transition-colors hover:bg-red-700"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Đặt lại giỏ hàng
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div data-testid="countdown-active-banner" className="space-y-3">
      {/* 1. Thanh đếm ngược cam nổi bật Figma 497:25912 */}
      <div className="flex items-center justify-between rounded-xl bg-[#F97316] px-4 py-3 text-white shadow-sm">
        <div className="flex items-center gap-2.5">
          <Clock className="h-5 w-5 animate-pulse" />
          <span className="text-sm font-bold">Hàng đang được giữ riêng cho bạn</span>
        </div>
        <div className="flex items-center gap-1.5 rounded-lg bg-white/20 px-3 py-1 font-mono text-base font-extrabold tracking-wider">
          <span data-testid="countdown-timer-value">{formattedTime}</span>
          <span className="text-xs font-medium">còn lại</span>
        </div>
      </div>

      {/* 2. Cảnh báo màu vàng cam khi thời gian giữ hàng sắp hết */}
      {isUrgent && (
        <div
          data-testid="countdown-urgent-warning"
          className="flex items-start gap-2.5 rounded-xl border border-amber-300 bg-amber-50 p-3 text-amber-900"
        >
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
          <p className="text-xs leading-relaxed">
            <strong className="font-semibold">Sắp hết thời gian giữ hàng!</strong> Vui lòng hoàn tất
            thanh toán trước khi đồng hồ kết thúc để đảm bảo các sản phẩm không bị hoàn trả lại cho
            người khác.
          </p>
        </div>
      )}
    </div>
  );
}
