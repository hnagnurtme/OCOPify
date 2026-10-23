import { Package, Search, Store } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';

import { formatVnd } from '@/features/home';
import { useUserOrders } from '@/features/profile/api';
import { cn } from '@/lib/utils';
import { useToast } from '@/shared/ui';

type OrderTab = 'ALL' | 'PENDING_PAYMENT' | 'SHIPPING' | 'DELIVERING' | 'COMPLETED' | 'CANCELLED';

export function ProfileOrdersPage() {
  const { t } = useTranslation('profile');
  const { showToast } = useToast();
  const [activeTab, setActiveTab] = useState<OrderTab>('ALL');
  const [searchInput, setSearchInput] = useState('');
  const [searchQuery, setSearchQuery] = useState('');

  const { data: orders = [], isLoading } = useUserOrders(activeTab, searchQuery);

  const tabs: { key: OrderTab; label: string }[] = [
    { key: 'ALL', label: t('orders.tabs.all') || 'Tất cả' },
    { key: 'PENDING_PAYMENT', label: t('orders.tabs.pendingPayment') || 'Chờ thanh toán' },
    { key: 'SHIPPING', label: t('orders.tabs.shipping') || 'Vận chuyển' },
    { key: 'DELIVERING', label: t('orders.tabs.delivering') || 'Đang giao' },
    { key: 'COMPLETED', label: t('orders.tabs.completed') || 'Hoàn thành' },
    { key: 'CANCELLED', label: t('orders.tabs.cancelled') || 'Đã hủy' },
  ];

  const handleSearchSubmit = (e: React.SyntheticEvent) => {
    e.preventDefault();
    setSearchQuery(searchInput.trim());
  };

  return (
    <div className="space-y-4">
      {/* 1. Thanh Tabs trạng thái */}
      <div className="scrollbar-none border-border/60 flex overflow-x-auto border-b bg-white">
        {tabs.map((tab) => (
          <button
            key={tab.key}
            type="button"
            onClick={() => {
              setActiveTab(tab.key);
            }}
            className={cn(
              'min-w-[100px] flex-1 whitespace-nowrap border-b-2 py-3 text-center text-sm transition-colors',
              activeTab === tab.key
                ? 'border-primary text-primary font-semibold'
                : 'text-muted-foreground hover:text-foreground border-transparent font-normal',
            )}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* 2. Thanh tìm kiếm hài hoà phía trên */}
      <form onSubmit={handleSearchSubmit}>
        <div className="relative">
          <Search className="text-muted-foreground pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2" />
          <input
            type="text"
            value={searchInput}
            onChange={(e) => {
              setSearchInput(e.target.value);
            }}
            placeholder={
              t('orders.searchPlaceholder') ||
              'Tìm kiếm theo Tên Shop, ID đơn hàng hoặc Tên Sản phẩm'
            }
            className="border-border/80 bg-muted/30 text-foreground placeholder:text-muted-foreground focus:border-primary focus:ring-primary/10 w-full rounded-lg border py-2.5 pl-10 pr-4 text-sm outline-none transition-all focus:bg-white focus:ring-2"
          />
        </div>
      </form>

      {/* 3. Danh sách Đơn hàng: Từng đơn hàng là 1 block card riêng biệt, KHÔNG có viền đen xung quanh */}
      {isLoading ? (
        <div className="flex h-64 items-center justify-center">
          <div className="border-primary h-8 w-8 animate-spin rounded-full border-2 border-t-transparent" />
        </div>
      ) : orders.length === 0 ? (
        <div className="rounded-xl bg-white py-16 text-center shadow-[0_2px_8px_rgba(0,0,0,0.03)]">
          <Package className="text-muted-foreground/40 mx-auto mb-3 h-10 w-10" />
          <p className="text-foreground-secondary text-sm font-medium">
            {t('orders.noOrders') || 'Chưa có đơn hàng nào trong mục này.'}
          </p>
          <p className="text-muted-foreground mt-1 text-xs">
            Sản phẩm OCOP đã mua sẽ được cập nhật lộ trình chi tiết tại đây.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {orders.map((order) => (
            <div
              key={order.id}
              className="rounded-xl bg-white p-5 shadow-[0_2px_10px_rgba(0,0,0,0.03)] transition-all hover:shadow-[0_4px_16px_rgba(0,0,0,0.06)]"
            >
              {/* Header block đơn: Tên gian hàng + Nút xem shop + Trạng thái vận chuyển */}
              <div className="border-border/40 flex flex-wrap items-center justify-between gap-3 border-b pb-3.5">
                <div className="flex items-center gap-2">
                  <Store className="text-foreground-secondary h-4 w-4 shrink-0" />
                  <span className="text-foreground text-sm font-semibold">{order.vendorName}</span>
                  <Link
                    to={`/vendors/${order.vendorSlug}`}
                    className="bg-primary hover:bg-primary-hover inline-flex items-center gap-1 rounded px-2 py-0.5 text-xs font-medium text-white transition-colors"
                  >
                    <Store className="h-3 w-3" />
                    <span>{t('orders.viewShop') || 'Xem Shop'}</span>
                  </Link>
                </div>

                <div className="flex items-center gap-1.5 text-xs">
                  <span className="text-muted-foreground font-normal uppercase">
                    {order.shippingCarrier || 'OCOPIFY BƯU CHÍNH'}
                  </span>
                  <span className="text-border">|</span>
                  <span className="text-primary font-semibold uppercase tracking-wide">
                    {order.statusLabel}
                  </span>
                </div>
              </div>

              {/* Danh sách mặt hàng trong đơn */}
              <div className="divide-border/20 divide-y">
                {order.items.map((item) => (
                  <div
                    key={item.id}
                    className="flex items-start gap-4 py-3.5 first:pt-3.5 last:pb-3.5"
                  >
                    <div className="border-border/40 bg-muted/20 relative h-20 w-20 shrink-0 overflow-hidden rounded-lg border">
                      {item.thumbnailUrl ? (
                        <img
                          src={item.thumbnailUrl}
                          alt={item.name}
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        <div className="text-muted-foreground/40 flex h-full w-full items-center justify-center">
                          <Package className="h-6 w-6" />
                        </div>
                      )}
                    </div>

                    <div className="flex flex-1 flex-col justify-between self-stretch pr-4">
                      <div>
                        <Link
                          to={`/orders/${order.orderCode}`}
                          className="text-foreground hover:text-primary line-clamp-2 text-sm font-medium transition-colors"
                        >
                          {item.name}
                        </Link>
                        {item.variantName && (
                          <p className="text-muted-foreground mt-1 text-xs">
                            Phân loại hàng: {item.variantName}
                          </p>
                        )}
                        <p className="text-muted-foreground mt-1 text-xs">x{item.quantity}</p>
                      </div>
                    </div>

                    <div className="shrink-0 text-right">
                      <span className="text-foreground text-sm font-semibold">
                        {formatVnd(item.priceMinor)}
                      </span>
                    </div>
                  </div>
                ))}
              </div>

              {/* Footer block đơn: Mã đơn hàng, Thành tiền & Nút thao tác */}
              <div className="border-border/40 border-t pt-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="text-muted-foreground text-xs">
                    Mã đơn hàng:{' '}
                    <span className="text-foreground-secondary font-medium">
                      #{order.orderCode}
                    </span>
                  </div>

                  <div className="flex items-center gap-2 text-right">
                    <span className="text-muted-foreground text-sm">
                      {t('orders.totalAmount') || 'Thành tiền:'}
                    </span>
                    <span className="text-primary text-xl font-bold">
                      {formatVnd(order.totalPayableMinor)}
                    </span>
                  </div>
                </div>

                <div className="mt-3 flex items-center justify-end gap-2.5">
                  <button
                    type="button"
                    onClick={() => {
                      showToast({
                        type: 'info',
                        message: `Đang kết nối tới ${order.vendorName}...`,
                      });
                    }}
                    className="border-border text-foreground-secondary hover:bg-muted/30 hover:text-foreground rounded-lg border bg-white px-4 py-2 text-xs font-medium transition-colors sm:text-sm"
                  >
                    {t('orders.contactSeller') || 'Liên hệ Người bán'}
                  </button>

                  {order.status === 'PENDING_PAYMENT' ? (
                    <Link
                      to={`/orders/${order.orderCode}`}
                      className="bg-primary hover:bg-primary-hover rounded-lg px-5 py-2 text-xs font-medium text-white transition-colors sm:text-sm"
                    >
                      Thanh toán ngay
                    </Link>
                  ) : order.status === 'DELIVERING' ? (
                    <button
                      type="button"
                      onClick={() => {
                        showToast({
                          type: 'success',
                          message: 'Xác nhận đã nhận hàng thành công!',
                        });
                      }}
                      className="bg-primary hover:bg-primary-hover rounded-lg px-5 py-2 text-xs font-medium text-white transition-colors sm:text-sm"
                    >
                      {t('orders.receivedOrder') || 'Đã Nhận Được Hàng'}
                    </button>
                  ) : (
                    <Link
                      to={`/orders/${order.orderCode}`}
                      className="bg-primary hover:bg-primary-hover rounded-lg px-5 py-2 text-xs font-medium text-white transition-colors sm:text-sm"
                    >
                      Xem chi tiết
                    </Link>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
