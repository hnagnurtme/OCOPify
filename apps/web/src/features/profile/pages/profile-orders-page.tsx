import { ArrowRight, CheckCircle2, Clock, Package, QrCode, Truck } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';

import { useMyOrders } from '@/features/checkout';
import { formatVnd } from '@/features/home';
import { cn } from '@/lib/utils';

type OrderTab = 'ALL' | 'PENDING_PAYMENT' | 'PAID' | 'PROCESSING' | 'COMPLETED' | 'CANCELLED';

export function ProfileOrdersPage() {
  const { t } = useTranslation('profile');
  const [activeTab, setActiveTab] = useState<OrderTab>('ALL');

  const { data: orders = [], isLoading } = useMyOrders(activeTab);

  const tabs: { key: OrderTab; label: string }[] = [
    { key: 'ALL', label: t('orders.tabs.all') || 'Tất cả' },
    { key: 'PENDING_PAYMENT', label: t('orders.tabs.pendingPayment') || 'Chờ thanh toán' },
    { key: 'PAID', label: t('orders.tabs.shipping') || 'Chờ giao hàng' },
    { key: 'PROCESSING', label: t('orders.tabs.delivering') || 'Đang giao' },
    { key: 'COMPLETED', label: t('orders.tabs.completed') || 'Hoàn thành' },
    { key: 'CANCELLED', label: t('orders.tabs.cancelled') || 'Đã hủy' },
  ];

  return (
    <div className="space-y-4">
      {/* 1. Header Tabs trạng thái với viền mềm & nền trắng nổi nhẹ */}
      <div className="scrollbar-none flex overflow-x-auto rounded-2xl border-b border-slate-100 bg-white px-2 shadow-[0_1px_3px_rgba(0,0,0,0.03)]">
        {tabs.map((tab) => (
          <button
            key={tab.key}
            type="button"
            onClick={() => {
              setActiveTab(tab.key);
            }}
            className={cn(
              'relative min-w-[115px] flex-1 whitespace-nowrap border-b-2 px-3 py-3.5 text-center text-sm font-semibold transition-all',
              activeTab === tab.key
                ? 'border-[#1E4D2B] text-[#1E4D2B]'
                : 'rounded-t-xl border-transparent text-slate-500 hover:bg-slate-50/50 hover:text-slate-800',
            )}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* 2. Danh sách Đơn mua */}
      {isLoading ? (
        <div className="flex h-64 items-center justify-center">
          <div className="h-8 w-8 animate-spin rounded-full border-2 border-[#1E4D2B] border-t-transparent" />
        </div>
      ) : orders.length === 0 ? (
        <div className="rounded-2xl border border-slate-100 bg-white py-16 text-center shadow-[0_1px_3px_rgba(0,0,0,0.03)]">
          <div className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-full bg-slate-50 text-slate-300">
            <Package className="h-7 w-7" />
          </div>
          <p className="text-sm font-medium text-slate-600">
            {t('orders.noOrders') || 'Chưa có đơn hàng nào trong mục này.'}
          </p>
          <p className="mt-1 text-xs text-slate-400">
            Sản phẩm OCOP đã mua sẽ được cập nhật lộ trình chi tiết tại đây.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {orders.map((order) => {
            const isPendingPayment = order.status === 'PENDING_PAYMENT';

            return (
              <div
                key={order.id}
                className="overflow-hidden rounded-2xl border border-slate-100/90 bg-white shadow-[0_2px_12px_-4px_rgba(0,0,0,0.05),0_1px_3px_rgba(0,0,0,0.03)] transition-all hover:shadow-[0_4px_16px_-4px_rgba(0,0,0,0.08)]"
              >
                {/* Header đơn: Nền xám nhạt tự nhiên, phân cách dịu mắt */}
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100/80 bg-slate-50/70 px-5 py-3.5">
                  <div className="flex items-center gap-2.5">
                    <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-emerald-50 text-[#1E4D2B]">
                      <Package className="h-4 w-4" />
                    </div>
                    <span className="font-mono text-sm font-bold text-slate-800">
                      #{order.orderCode}
                    </span>
                    <span className="text-xs text-slate-400">
                      • {new Date(order.createdAt).toLocaleDateString('vi-VN')}
                    </span>
                  </div>

                  {/* Badge trạng thái pastel mềm mại, không có viền đen thô */}
                  {order.status === 'PENDING_PAYMENT' && (
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-50 px-3 py-1 text-xs font-semibold text-amber-700">
                      <Clock className="h-3 w-3 text-amber-500" />
                      Chờ thanh toán (15p)
                    </span>
                  )}
                  {order.status === 'PAID' && (
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-700">
                      <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-500" />
                      Đã thanh toán • Chờ giao hàng
                    </span>
                  )}
                  {order.status === 'PROCESSING' && (
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-blue-50 px-3 py-1 text-xs font-semibold text-blue-700">
                      <Truck className="h-3.5 w-3.5 text-blue-500" />
                      Đang giao hàng
                    </span>
                  )}
                  {order.status === 'COMPLETED' && (
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-700">
                      <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                      Giao thành công
                    </span>
                  )}
                  {order.status === 'CANCELLED' && (
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-rose-50 px-3 py-1 text-xs font-semibold text-rose-700">
                      Đã hủy
                    </span>
                  )}
                </div>

                {/* Sản phẩm đại diện */}
                <div className="flex items-center gap-4 bg-white p-5">
                  <div className="shadow-2xs h-16 w-16 shrink-0 overflow-hidden rounded-xl border border-slate-100 bg-slate-50/60 sm:h-20 sm:w-20">
                    {order.firstItemThumbnailUrl ? (
                      <img
                        src={order.firstItemThumbnailUrl}
                        alt={order.firstItemProductName ?? 'Sản phẩm'}
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <div className="flex h-full w-full items-center justify-center text-slate-300">
                        <Package className="h-7 w-7" />
                      </div>
                    )}
                  </div>

                  <div className="min-w-0 flex-1 space-y-1">
                    <h4 className="line-clamp-1 text-sm font-semibold text-slate-900 sm:text-base">
                      {order.firstItemProductName ?? 'Sản phẩm OCOP'}
                    </h4>
                    <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                      <span className="inline-flex items-center rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600">
                        Đơn gồm {order.subOrderCount} kiện từ {order.subOrderCount} cửa hàng
                      </span>
                      <span>•</span>
                      <span>Tổng {order.totalItemQuantity} sản phẩm</span>
                    </div>
                  </div>

                  <div className="pl-3 text-right">
                    <span className="mb-0.5 block text-[11px] text-slate-400">Thành tiền</span>
                    <div className="text-base font-extrabold tracking-tight text-[#1E4D2B] sm:text-lg">
                      {formatVnd(order.grandTotalMinor)}
                    </div>
                  </div>
                </div>

                {/* Footer đơn hàng: Gợi ý trạng thái thực tế + nút thao tác mượt mà */}
                <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100/80 bg-slate-50/40 px-5 py-3.5">
                  <div className="flex items-center gap-2 text-xs text-slate-500">
                    {order.status === 'PENDING_PAYMENT' && (
                      <span className="flex items-center gap-1.5 font-medium text-amber-600">
                        <Clock className="h-3.5 w-3.5" />
                        Vui lòng quét mã thanh toán để hoàn tất đặt hàng
                      </span>
                    )}
                    {order.status === 'PAID' && (
                      <span className="flex items-center gap-1.5 text-slate-600">
                        <Package className="h-3.5 w-3.5 text-emerald-600" />
                        Cửa hàng đang chuẩn bị và đóng gói sản phẩm
                      </span>
                    )}
                    {order.status === 'PROCESSING' && (
                      <span className="flex items-center gap-1.5 font-medium text-blue-600">
                        <Truck className="h-3.5 w-3.5" />
                        Đơn hàng đang trên đường vận chuyển tới bạn
                      </span>
                    )}
                    {order.status === 'COMPLETED' && (
                      <span className="flex items-center gap-1.5 font-medium text-emerald-700">
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        Kiện hàng đã được giao thành công
                      </span>
                    )}
                    {order.status === 'CANCELLED' && (
                      <span className="text-slate-400">Đơn hàng đã được hủy</span>
                    )}
                  </div>

                  <div className="flex items-center gap-2.5">
                    <Link
                      to={`/orders/${order.orderCode}`}
                      className="shadow-2xs inline-flex h-9 items-center justify-center gap-1.5 rounded-xl border border-slate-200/90 bg-white px-4 text-xs font-semibold text-slate-700 transition-all hover:border-slate-300 hover:bg-slate-50"
                    >
                      Xem chi tiết kiện hàng
                      <ArrowRight className="h-3.5 w-3.5 text-slate-400" />
                    </Link>

                    {isPendingPayment && (
                      <Link
                        to={`/orders/${order.orderCode}`}
                        className="shadow-xs inline-flex h-9 items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-[#1E4D2B] to-[#166534] px-4 text-xs font-bold text-white transition-all hover:from-[#166534] hover:to-[#14532D]"
                      >
                        <QrCode className="h-3.5 w-3.5" />
                        Quét mã thanh toán ngay
                      </Link>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
