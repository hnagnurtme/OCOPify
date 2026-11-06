import { useTranslation } from 'react-i18next';

import { useHomeSections } from '@/features/home/api';
import {
  FlashSaleBlock,
  ProductCard,
  SectionHeader,
  VendorCard,
} from '@/features/home/components/shared';
import type { HomeSectionItem } from '@/features/home/types';

/**
 * The blocks an admin arranges in "Quản lý hiển thị → Phân khu Nổi bật"
 * (plan/09 Q39), in their order, under the page's fixed sections. Each reuses
 * the card its kind already has on this page: `ProductCard` for a carousel,
 * the flash sale band for a flash sale, `VendorCard` for a brand list.
 *
 * Nothing is drawn while loading or on error: these blocks are extras, and a
 * skeleton for a list of unknown length would only push the page around.
 */
export function HomeSectionsBlock() {
  const { data: sections = [] } = useHomeSections();

  if (sections.length === 0) return null;

  return (
    <>
      {sections.map((section) => (
        <HomeSectionView key={section.id} section={section} />
      ))}
    </>
  );
}

function HomeSectionView({ section }: { section: HomeSectionItem }) {
  const { t } = useTranslation('home');

  if (section.displayType === 'FLASH_SALE') {
    if (section.flashSale === null) return null;
    return (
      <FlashSaleBlock
        title={section.title}
        endsAt={section.flashSale.campaign.endsAt}
        serverTime={section.flashSale.campaign.serverTime}
        items={section.flashSale.items}
      />
    );
  }

  if (section.displayType === 'BRAND_LIST') {
    return (
      <section
        aria-label={section.title}
        className="max-w-storefront mx-auto px-4 py-4 sm:px-6 sm:py-6 lg:px-8"
      >
        <SectionHeader
          title={section.title}
          viewAllLink="/vendors"
          viewAllText={t('vendors.viewAll')}
        />
        <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
          {section.vendors.map((vendor) => (
            <VendorCard key={vendor.id} vendor={vendor} />
          ))}
        </div>
      </section>
    );
  }

  return (
    <section
      aria-label={section.title}
      className="max-w-storefront mx-auto px-4 py-4 sm:px-6 sm:py-6 lg:px-8"
    >
      <SectionHeader title={section.title} />
      <ul
        aria-label={t('homeSections.carouselLabel', { title: section.title })}
        className="flex snap-x gap-4 overflow-x-auto pb-2"
      >
        {section.products.map((product) => (
          <li key={product.id} className="w-44 shrink-0 snap-start sm:w-52">
            <ProductCard product={product} trackingSource="HOME_FEATURED" />
          </li>
        ))}
      </ul>
    </section>
  );
}
