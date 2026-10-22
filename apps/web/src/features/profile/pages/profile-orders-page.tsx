import { Package, Store } from 'lucide-react';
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
    { key: 'ALL', label: t('orders.tabs.all') },
    { key: 'PENDING_PAYMENT', label: t('orders.tabs.pendingPayment') },
    { key: 'SHIPPING', label: t('orders.tabs.shipping') },
    { key: 'DELIVERING', label: t('orders.tabs.delivering') },
    { key: 'COMPLETED', label: t('orders.tabs.completed') },
    { key: 'CANCELLED', label: t('orders.tabs.cancelled') },
  ];

  const handleSearchSubmit = (e: React.SyntheticEvent) => {
    e.preventDefault();
    setSearchQuery(searchInput.trim());
  };

  return (
    <div className="space-y-4">
      {/* 1. Status Tabs Header */}
      <div className="border-border flex border-b">
        {tabs.map((tab) => (
          <button
            key={tab.key}
            type="button"
            onClick={() => {
              setActiveTab(tab.key);
            }}
            className={cn(
              'text-body flex-1 whitespace-nowrap border-b-2 py-3 text-center font-medium transition-colors',
              activeTab === tab.key
                ? 'border-primary text-primary'
                : 'text-muted-foreground hover:text-foreground border-transparent',
            )}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* 2. Search Bar in Gray Container matching Figma */}
      <div className="bg-muted p-3">
        <form onSubmit={handleSearchSubmit} className="relative">
          <input
            type="text"
            value={searchInput}
            onChange={(e) => {
              setSearchInput(e.target.value);
            }}
            placeholder={t('orders.searchPlaceholder')}
            className="rounded-inner border-border text-body text-foreground placeholder:text-foreground-disabled focus:border-border-strong w-full border bg-white px-4 py-2 outline-none"
          />
        </form>
      </div>

      {/* 3. Orders List */}
      {isLoading ? (
        <div className="flex h-64 items-center justify-center">
          <div className="rounded-pill border-primary size-8 animate-spin border-2 border-t-transparent" />
        </div>
      ) : orders.length === 0 ? (
        <div className="py-16 text-center">
          <Package className="text-foreground-disabled mx-auto mb-3 size-10" />
          <p className="text-body text-muted-foreground">{t('orders.noOrders')}</p>
        </div>
      ) : (
        <div className="space-y-4">
          {orders.map((order) => (
            <div key={order.id} className="rounded-inner border-border border bg-white">
              {/* Order Shop Header */}
              <div className="border-border flex flex-wrap items-center justify-between gap-3 border-b p-4">
                <div className="flex items-center gap-2.5">
                  <Store className="text-foreground-secondary size-4" />
                  <span className="text-body text-foreground font-bold">{order.vendorName}</span>
                  <Link
                    to={`/vendors/${order.vendorSlug}`}
                    className="bg-primary text-label text-primary-foreground hover:bg-primary-hover rounded px-2 py-0.5 font-medium"
                  >
                    {t('orders.viewShop')}
                  </Link>
                </div>

                <div className="flex items-center gap-2">
                  <span className="text-label text-muted-foreground font-semibold">
                    {order.shippingCarrier
                      ? `${order.shippingCarrier.toUpperCase()} | `
                      : 'OCOPIFY BƯU CHÍNH | '}
                  </span>
                  <span className="text-label text-primary font-bold uppercase tracking-wide">
                    {order.statusLabel}
                  </span>
                </div>
              </div>

              {/* Order Items */}
              <div className="divide-border divide-y px-4">
                {order.items.map((item) => (
                  <div key={item.id} className="flex items-start gap-4 py-4">
                    <div className="rounded-inner border-border bg-muted relative size-20 shrink-0 overflow-hidden border">
                      {item.thumbnailUrl ? (
                        <img
                          src={item.thumbnailUrl}
                          alt={item.name}
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        <div className="text-foreground-disabled flex h-full w-full items-center justify-center">
                          <Package className="size-6" />
                        </div>
                      )}
                    </div>

                    <div className="flex flex-1 flex-col justify-between self-stretch">
                      <div>
                        <h4 className="text-body text-foreground line-clamp-1 font-medium">
                          {item.name}
                        </h4>
                        <p className="text-label text-muted-foreground mt-0.5">
                          {item.variantName}
                        </p>
                        <p className="text-label text-muted-foreground mt-1">x{item.quantity}</p>
                      </div>
                    </div>

                    <div className="text-right">
                      <span className="text-body text-foreground font-medium">
                        {formatVnd(item.priceMinor)}
                      </span>
                    </div>
                  </div>
                ))}
              </div>

              {/* Order Footer */}
              <div className="border-border border-t p-4">
                <div className="mb-4 text-right">
                  <span className="text-body text-muted-foreground mr-2">
                    {t('orders.totalAmount')}
                  </span>
                  <span className="text-heading text-primary font-bold">
                    {formatVnd(order.totalPayableMinor)}
                  </span>
                </div>

                <div className="flex items-center justify-end gap-3">
                  <button
                    type="button"
                    onClick={() => {
                      showToast({
                        type: 'info',
                        message: 'Đang mở cửa sổ chat với ' + order.vendorName,
                      });
                    }}
                    className="rounded-inner border-border-strong text-body text-foreground-secondary hover:bg-muted border bg-white px-4 py-2 font-normal transition-colors"
                  >
                    {t('orders.contactSeller')}
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      showToast({
                        type: 'success',
                        message: 'Xác nhận đơn hàng thành công!',
                      });
                    }}
                    className="rounded-inner bg-primary text-body text-primary-foreground hover:bg-primary-hover px-5 py-2 font-medium transition-colors"
                  >
                    {t('orders.receivedOrder')}
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
