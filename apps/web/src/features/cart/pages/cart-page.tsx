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
    <div className="bg-background flex min-h-screen flex-col">
      {/* 1. Global Storefront Header */}
      <StorefrontHeader />

      {/* 2. Main Cart Content */}
      <main className="max-w-storefront mx-auto w-full flex-1 px-4 py-6 sm:px-6 lg:px-8">
        {/* Breadcrumb & Title */}
        <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
          <div>
            <nav className="text-label text-muted-foreground flex items-center gap-1.5">
              <Link to="/" className="hover:text-primary transition-colors">
                {t('breadcrumb.home')}
              </Link>
              <ChevronRight className="size-3.5" />
              <span className="text-foreground font-semibold">{t('breadcrumb.cart')}</span>
            </nav>

            <h1 className="text-title text-foreground mt-2 flex items-center gap-2.5 font-extrabold">
              <span>{t('title')}</span>
              {cart && (
                <span className="text-body text-muted-foreground font-semibold">
                  {t('page.totalItems', { count: cart.totalDistinctItems })}
                </span>
              )}
            </h1>
          </div>

          {isFetching && !isLoading && (
            <div className="text-label text-primary flex items-center gap-1.5 font-semibold">
              <RefreshCw className="size-3.5 animate-spin" />
              <span>{t('page.syncing')}</span>
            </div>
          )}
        </div>

        {/* Content States */}
        {isLoading ? (
          <CartSkeleton />
        ) : isError ? (
          <div className="rounded-overlay border-destructive-border bg-destructive-light border p-6 text-center">
            <p className="text-body text-destructive font-bold">
              {t('page.loadError', {
                message: error.message || t('page.defaultErrorMessage'),
              })}
            </p>
            <button
              type="button"
              onClick={() => {
                void refetch();
              }}
              className="rounded-overlay bg-primary text-label hover:bg-primary-hover mt-4 px-5 py-2.5 font-bold text-white"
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
