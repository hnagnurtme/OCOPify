import { ArrowRight, Flame } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';

import type { FlashSaleProductItem } from '@/features/home/types';

import { CountdownTimer } from './countdown-timer';
import { ProductCard } from './product-card';

export interface FlashSaleBlockProps {
  title: string;
  endsAt: string;
  serverTime: string;
  items: readonly FlashSaleProductItem[];
  isLoading?: boolean;
}

/**
 * The flash sale band (Figma 53:529): title, countdown, "view all" and a
 * five-column grid. Lifted out of `FlashSaleSection` so a "Flash Sale (Đếm
 * ngược)" block of the admin-managed home sections (Q39) draws the same band
 * under its own title.
 */
export function FlashSaleBlock({
  title,
  endsAt,
  serverTime,
  items,
  isLoading = false,
}: FlashSaleBlockProps) {
  const { t } = useTranslation('home');

  return (
    <section className="max-w-storefront mx-auto px-4 py-6 sm:px-6 sm:py-8 lg:px-8">
      {/* Header với đồng hồ đếm ngược matching Figma flash_sale.png - Không viền bao ngoài */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3 sm:gap-4">
          <div className="flex items-center gap-2">
            <Flame className="text-terracotta fill-terracotta/20 size-6 animate-pulse" />
            <h2 className="text-foreground text-heading sm:text-title font-black tracking-tight">
              {title}
            </h2>
          </div>

          {/* Countdown timer terracotta boxes */}
          <CountdownTimer endsAt={endsAt} serverTime={serverTime} />
        </div>

        <Link
          to="/catalog?flashSale=true"
          className="text-terracotta text-label sm:text-body inline-flex items-center gap-1 font-bold transition-all hover:underline"
        >
          <span>{t('flashSale.viewAll')}</span>
          <ArrowRight className="size-4" />
        </Link>
      </div>

      {/* 5 columns Grid matching Figma 5 Horizontal Compact Flash Sale Items */}
      <div className="mt-5">
        {isLoading ? (
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
            {['skeleton-1', 'skeleton-2', 'skeleton-3', 'skeleton-4', 'skeleton-5'].map(
              (slotId) => (
                <div
                  key={slotId}
                  className="rounded-overlay bg-sunken/60 aspect-square animate-pulse"
                />
              ),
            )}
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
            {items.map((item) => (
              <ProductCard
                key={item.id}
                product={item.product}
                salePriceMinor={item.salePriceMinor}
                discountPercent={item.discountPercent}
                trackingSource="HOME_FLASH_SALE"
              />
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
