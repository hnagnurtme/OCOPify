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
      <div className="flex border-b border-gray-200">
        {tabs.map((tab) => (
          <button
            key={tab.key}
            type="button"
            onClick={() => {
              setActiveTab(tab.key);
            }}
            className={cn(
              'flex-1 whitespace-nowrap border-b-2 py-3 text-center text-sm font-medium transition-colors',
              activeTab === tab.key
                ? 'border-[#1E4D2B] text-[#1E4D2B]'
                : 'border-transparent text-gray-600 hover:text-gray-900',
            )}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* 2. Search Bar in Gray Container matching Figma */}
      <div className="bg-[#F5F5F5] p-3">
        <form onSubmit={handleSearchSubmit} className="relative">
          <input
            type="text"
            value={searchInput}
            onChange={(e) => {
              setSearchInput(e.target.value);
            }}
            placeholder={t('orders.searchPlaceholder')}
            className="w-full rounded-sm border border-gray-200 bg-white px-4 py-2 text-sm text-gray-900 outline-none placeholder:text-gray-400 focus:border-gray-300"
          />
        </form>
      </div>

      {/* 3. Orders List */}
      {isLoading ? (
        <div className="flex h-64 items-center justify-center">
          <div className="h-8 w-8 animate-spin rounded-full border-2 border-[#1E4D2B] border-t-transparent" />
        </div>
      ) : orders.length === 0 ? (
        <div className="py-16 text-center">
          <Package className="mx-auto mb-3 h-10 w-10 text-gray-300" />
          <p className="text-sm text-gray-500">{t('orders.noOrders')}</p>
        </div>
      ) : (
        <div className="space-y-4">
          {orders.map((order) => (
            <div key={order.id} className="rounded-sm border border-gray-200 bg-white">
              {/* Order Shop Header */}
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-gray-100 p-4">
                <div className="flex items-center gap-2.5">
                  <Store className="h-4 w-4 text-gray-700" />
                  <span className="text-sm font-bold text-gray-900">{order.vendorName}</span>
                  <Link
                    to={`/vendors/${order.vendorSlug}`}
                    className="rounded bg-[#1E4D2B] px-2 py-0.5 text-xs font-medium text-white hover:bg-[#166534]"
                  >
                    {t('orders.viewShop')}
                  </Link>
                </div>

                <div className="flex items-center gap-2">
                  <span className="text-xs font-semibold text-gray-500">
                    {order.shippingCarrier
                      ? `${order.shippingCarrier.toUpperCase()} | `
                      : 'OCOPIFY BƯU CHÍNH | '}
                  </span>
                  <span className="text-xs font-bold uppercase tracking-wide text-[#1E4D2B]">
                    {order.statusLabel}
                  </span>
                </div>
              </div>

              {/* Order Items */}
              <div className="divide-y divide-gray-100 px-4">
                {order.items.map((item) => (
                  <div key={item.id} className="flex items-start gap-4 py-4">
                    <div className="relative h-20 w-20 shrink-0 overflow-hidden rounded-sm border border-gray-200 bg-slate-50">
                      {item.thumbnailUrl ? (
                        <img
                          src={item.thumbnailUrl}
                          alt={item.name}
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        <div className="flex h-full w-full items-center justify-center text-gray-400">
                          <Package className="h-6 w-6" />
                        </div>
                      )}
                    </div>

                    <div className="flex flex-1 flex-col justify-between self-stretch">
                      <div>
                        <h4 className="line-clamp-1 text-sm font-medium text-gray-900">
                          {item.name}
                        </h4>
                        <p className="mt-0.5 text-xs text-gray-500">{item.variantName}</p>
                        <p className="mt-1 text-xs text-gray-500">x{item.quantity}</p>
                      </div>
                    </div>

                    <div className="text-right">
                      <span className="text-sm font-medium text-gray-900">
                        {formatVnd(item.priceMinor)}
                      </span>
                    </div>
                  </div>
                ))}
              </div>

              {/* Order Footer */}
              <div className="border-t border-gray-100 p-4">
                <div className="mb-4 text-right">
                  <span className="mr-2 text-sm text-gray-500">{t('orders.totalAmount')}</span>
                  <span className="text-lg font-bold text-[#1E4D2B]">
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
                    className="rounded-sm border border-gray-300 bg-white px-4 py-2 text-sm font-normal text-gray-700 transition-colors hover:bg-gray-50"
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
                    className="rounded-sm bg-[#1E4D2B] px-5 py-2 text-sm font-medium text-white transition-colors hover:bg-[#166534]"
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
