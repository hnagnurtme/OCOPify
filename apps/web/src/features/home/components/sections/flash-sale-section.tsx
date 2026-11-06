import { useTranslation } from 'react-i18next';

import { useCurrentFlashSale, useFlashSaleProducts } from '@/features/home/api';
import { FlashSaleBlock } from '@/features/home/components/shared';

export function FlashSaleSection() {
  const { t } = useTranslation('home');
  const { data: campaign, isLoading: isCampaignLoading } = useCurrentFlashSale();
  const { data: products = [], isLoading: isProductsLoading } = useFlashSaleProducts(
    campaign?.id,
    10,
  );

  if (isCampaignLoading) {
    return (
      <section className="max-w-storefront mx-auto px-4 py-6 sm:px-6 sm:py-8 lg:px-8">
        <div className="rounded-overlay bg-sunken/50 h-72 w-full animate-pulse" />
      </section>
    );
  }

  // Tự động ẩn nếu không có chiến dịch Flash Sale đang diễn ra
  if (!campaign || products.length === 0) return null;

  return (
    <FlashSaleBlock
      title={campaign.name || t('flashSale.defaultTitle')}
      endsAt={campaign.endsAt}
      serverTime={campaign.serverTime}
      items={products.slice(0, 10)}
      isLoading={isProductsLoading}
    />
  );
}
