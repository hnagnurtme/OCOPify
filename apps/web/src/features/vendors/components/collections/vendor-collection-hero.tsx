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
    <div className="rounded-surface shadow-raised bg-base-950 relative mb-8 overflow-hidden text-white">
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
        <nav className="text-label sm:text-body text-muted-foreground mb-3 flex flex-wrap items-center gap-2 font-medium">
          <Link to={`/vendors/${vendorSlug}`} className="transition-colors hover:text-white">
            {t('breadcrumb.storefront')}
          </Link>
          <span className="text-muted-foreground">&gt;</span>
          <Link
            to={`/vendors/${vendorSlug}?tab=collections`}
            className="transition-colors hover:text-white"
          >
            {t('breadcrumb.collections')}
          </Link>
          <span className="text-muted-foreground">&gt;</span>
          <span className="truncate font-medium text-white">{collection.title}</span>
        </nav>

        {/* Title */}
        <h1 className="drop-shadow-xs text-title sm:text-display md:text-display font-bold tracking-tight text-white">
          {collection.title}
        </h1>

        {/* Subtitle */}
        <div className="text-label sm:text-body text-primary-500 mt-2 font-semibold">
          {collection.productCount} {t('collections.productsCount')} •{' '}
          {t('collections.collectionOf', { name: vendorName })}
        </div>

        {/* Description */}
        {collection.description && (
          <p className="text-label sm:text-body md:text-body text-muted-foreground mt-4 max-w-3xl leading-relaxed">
            {collection.description}
          </p>
        )}
      </div>
    </div>
  );
}
