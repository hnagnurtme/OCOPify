import { ArrowRight, Flame } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';

import { useCurrentFlashSale, useFlashSaleProducts } from '@/features/home/api';
import { CountdownTimer, ProductCard } from '@/features/home/components/shared';

export function FlashSaleSection() {
  const { t } = useTranslation('home');
  const { data: campaign, isLoading: isCampaignLoading } = useCurrentFlashSale();
  const { data: products = [], isLoading: isProductsLoading } = useFlashSaleProducts(
    campaign?.id,
    10,
  );

  if (isCampaignLoading) {
    return (
      <section className="mx-auto max-w-[1400px] px-4 py-6 sm:px-6 sm:py-8 lg:px-8">
        <div className="rounded-overlay h-72 w-full animate-pulse bg-slate-200/50" />
      </section>
    );
  }

  // Tự động ẩn nếu không có chiến dịch Flash Sale đang diễn ra
  if (!campaign || products.length === 0) return null;

  return (
    <section className="mx-auto max-w-[1400px] px-4 py-6 sm:px-6 sm:py-8 lg:px-8">
      {/* Header với đồng hồ đếm ngược matching Figma flash_sale.png - Không viền bao ngoài */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3 sm:gap-4">
          <div className="flex items-center gap-2">
            <Flame className="text-terracotta fill-terracotta/20 size-6 animate-pulse" />
            <h2 className="text-foreground text-heading sm:text-title font-black tracking-tight">
              {campaign.name || t('flashSale.defaultTitle')}
            </h2>
          </div>

          {/* Countdown timer terracotta boxes */}
          <CountdownTimer endsAt={campaign.endsAt} serverTime={campaign.serverTime} />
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
        {isProductsLoading ? (
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
            {['skeleton-1', 'skeleton-2', 'skeleton-3', 'skeleton-4', 'skeleton-5'].map(
              (slotId) => (
                <div
                  key={slotId}
                  className="rounded-overlay aspect-square animate-pulse bg-slate-200/60"
                />
              ),
            )}
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
            {products.slice(0, 10).map((item) => (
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
