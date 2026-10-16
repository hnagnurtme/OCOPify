import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';

import type { VendorCollectionDetailItem } from '@/features/vendors/types';

export interface VendorCollectionHeroProps {
  collection: VendorCollectionDetailItem;
  vendorSlug: string;
}

export function VendorCollectionHero({ collection, vendorSlug }: VendorCollectionHeroProps) {
  const { t } = useTranslation('vendor');

  const directCover =
    collection.cover && typeof collection.cover === 'object' && 'url' in collection.cover
      ? (collection.cover as { url: string }).url
      : null;
  const firstProdThumb = collection.products[0]?.thumbnail?.url ?? null;
  const coverUrl = directCover ?? firstProdThumb ?? '/hero-tea-farm.png';

  const vendorName = collection.vendor.displayName;

  return (
    <div className="rounded-surface shadow-raised relative mb-8 overflow-hidden bg-gray-950 text-white">
      {/* Background Banner */}
      <img
        src={coverUrl}
        alt={collection.title}
        className="absolute inset-0 h-full w-full object-cover opacity-60"
      />
      <div className="absolute inset-0 bg-gradient-to-r from-black/90 via-black/75 to-black/40" />

      {/* Content */}
      <div className="relative z-10 max-w-4xl p-6 sm:p-10 md:p-12">
        {/* Breadcrumb matching Figma */}
        <nav className="mb-3 flex flex-wrap items-center gap-2 text-xs font-medium text-gray-300 sm:text-sm">
          <Link to={`/vendors/${vendorSlug}`} className="transition-colors hover:text-white">
            {t('breadcrumb.storefront')}
          </Link>
          <span className="text-gray-400">&gt;</span>
          <Link
            to={`/vendors/${vendorSlug}?tab=collections`}
            className="transition-colors hover:text-white"
          >
            {t('breadcrumb.collections')}
          </Link>
          <span className="text-gray-400">&gt;</span>
          <span className="truncate font-medium text-white">{collection.title}</span>
        </nav>

        {/* Title */}
        <h1 className="drop-shadow-xs text-2xl font-bold tracking-tight text-white sm:text-3xl md:text-4xl">
          {collection.title}
        </h1>

        {/* Subtitle */}
        <div className="mt-2 text-xs font-semibold text-[#22C55E] sm:text-sm">
          {collection.productCount} {t('collections.productsCount')} •{' '}
          {t('collections.collectionOf', { name: vendorName })}
        </div>

        {/* Description */}
        {collection.description && (
          <p className="mt-4 max-w-3xl text-xs leading-relaxed text-gray-200 sm:text-sm md:text-base">
            {collection.description}
          </p>
        )}
      </div>
    </div>
  );
}
