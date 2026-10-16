import { ChevronRight, RefreshCw } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';

import { useCart } from '@/features/cart/api';
import {
  CartEmptyState,
  CartHeaderBar,
  CartSkeleton,
  CartVendorGroupCard,
  DeliveryAddressCard,
  OrderSummaryCard,
} from '@/features/cart/components';
import { StorefrontFooter, StorefrontHeader } from '@/features/home';

export function CartPage() {
  const { t } = useTranslation('cart');
  const { data: cart, isLoading, isError, error, refetch, isFetching } = useCart();

  return (
    <div className="flex min-h-screen flex-col bg-[#F7F9F8]">
      {/* 1. Global Storefront Header */}
      <StorefrontHeader />

      {/* 2. Main Cart Content */}
      <main className="mx-auto w-full max-w-[1240px] flex-1 px-4 py-6 sm:px-6 lg:px-8">
        {/* Breadcrumb & Title */}
        <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
          <div>
            <nav className="flex items-center gap-1.5 text-xs text-[#66736B]">
              <Link to="/" className="transition-colors hover:text-[#1E6915]">
                {t('breadcrumb.home')}
              </Link>
              <ChevronRight className="h-3.5 w-3.5" />
              <span className="font-semibold text-gray-900">{t('breadcrumb.cart')}</span>
            </nav>

            <h1 className="mt-2 flex items-center gap-2.5 text-2xl font-extrabold text-[#151E19]">
              <span>{t('title')}</span>
              {cart && (
                <span className="text-sm font-semibold text-[#66736B]">
                  {t('page.totalItems', { count: cart.totalDistinctItems })}
                </span>
              )}
            </h1>
          </div>

          {isFetching && !isLoading && (
            <div className="flex items-center gap-1.5 text-xs font-semibold text-[#1E6915]">
              <RefreshCw className="h-3.5 w-3.5 animate-spin" />
              <span>{t('page.syncing')}</span>
            </div>
          )}
        </div>

        {/* Content States */}
        {isLoading ? (
          <CartSkeleton />
        ) : isError ? (
          <div className="rounded-2xl border border-red-200 bg-red-50 p-6 text-center">
            <p className="text-sm font-bold text-red-800">
              {t('page.loadError', {
                message: error.message || t('page.defaultErrorMessage'),
              })}
            </p>
            <button
              type="button"
              onClick={() => {
                void refetch();
              }}
              className="mt-4 rounded-xl bg-[#1E6915] px-5 py-2.5 text-xs font-bold text-white hover:bg-[#165010]"
            >
              {t('page.retry')}
            </button>
          </div>
        ) : !cart || cart.totalDistinctItems === 0 ? (
          <CartEmptyState />
        ) : (
          /* 2-Column Responsive Layout matching Figma 12:1336 */
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:gap-8">
            {/* Left Column: Vendor Groups (8 cols on desktop) */}
            <div className="space-y-3 lg:col-span-8">
              <CartHeaderBar
                allSelected={cart.allSelected}
                totalDistinctItems={cart.totalDistinctItems}
                selectedItemCount={cart.selectedItemCount}
              />

              {cart.vendorGroups.map((group) => (
                <CartVendorGroupCard key={group.vendor.id} group={group} />
              ))}
            </div>

            {/* Right Column: Address + Order Summary (4 cols on desktop) */}
            <div className="space-y-4 lg:col-span-4">
              <DeliveryAddressCard deliveryAddress={cart.deliveryAddress} />
              <OrderSummaryCard summary={cart.summary} selectedItemCount={cart.selectedItemCount} />
            </div>
          </div>
        )}
      </main>

      {/* 3. Global Storefront Footer */}
      <StorefrontFooter />
    </div>
  );
}
