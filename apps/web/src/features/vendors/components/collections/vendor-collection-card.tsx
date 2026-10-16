import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';

import type { VendorCollectionItem } from '@/features/vendors/types';

export interface VendorCollectionCardProps {
  collection: VendorCollectionItem;
  vendorSlug: string;
}

export function VendorCollectionCard({ collection, vendorSlug }: VendorCollectionCardProps) {
  const { t } = useTranslation('vendor');

  const directCover =
    collection.cover && typeof collection.cover === 'object' && 'url' in collection.cover
      ? (collection.cover as { url: string }).url
      : null;
  const firstThumbnail = collection.previewThumbnails[0] ?? null;
  const coverUrl = directCover ?? firstThumbnail ?? '/hero-tea-farm.png';

  return (
    <Link
      to={`/vendors/${vendorSlug}/collections/${collection.slug}`}
      className="shadow-2xs rounded-surface hover:shadow-raised border-border group flex flex-col overflow-hidden border bg-white p-4 transition-all duration-200"
    >
      {/* 1. Collection Banner Image */}
      <div className="rounded-surface bg-base-900 relative aspect-[16/9] w-full overflow-hidden">
        <img
          src={coverUrl}
          alt={collection.title}
          className="group-hover:scale-102 h-full w-full object-cover transition-transform duration-500"
        />
        {/* Dark gradient overlay */}
        <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/30 to-transparent" />

        {/* Title and Product count inside banner */}
        <div className="absolute bottom-4 left-4 right-4 flex items-end justify-between gap-3">
          <h3 className="drop-shadow-xs text-body sm:text-heading font-bold leading-tight text-white">
            {collection.title}
          </h3>
          <span className="shadow-xs rounded-inner text-label bg-primary shrink-0 px-2.5 py-0.5 font-semibold text-white">
            {collection.productCount} {t('collections.productsCount')}
          </span>
        </div>
      </div>

      {/* 2. Bottom Preview Section: "XEM NHANH SẢN PHẨM NỔI BẬT" */}
      <div className="flex flex-col gap-2 pt-3.5">
        <div className="text-muted-foreground text-caption font-semibold uppercase tracking-wider">
          {t('collections.quickPreview')}
        </div>

        {/* Product circle thumbnails */}
        <div className="flex items-center gap-2">
          {collection.previewThumbnails.length > 0 ? (
            collection.previewThumbnails.map((thumbUrl, idx) => (
              <div
                key={thumbUrl}
                className="shadow-2xs rounded-pill bg-muted size-9 shrink-0 overflow-hidden border border-white"
              >
                <img
                  src={thumbUrl}
                  alt={`Sản phẩm ${String(idx + 1)}`}
                  className="h-full w-full object-cover"
                />
              </div>
            ))
          ) : (
            <div className="text-label text-muted-foreground py-1 italic">
              {t('collections.emptyProducts')}
            </div>
          )}

          {/* Remaining count badge +N */}
          {collection.remainingProductCount > 0 && (
            <div className="rounded-pill text-label bg-primary-50 text-primary flex size-9 shrink-0 items-center justify-center font-bold">
              +{collection.remainingProductCount}
            </div>
          )}
        </div>
      </div>
    </Link>
  );
}
