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
      className="shadow-2xs rounded-surface hover:shadow-raised group flex flex-col overflow-hidden border border-gray-200 bg-white p-4 transition-all duration-200"
    >
      {/* 1. Collection Banner Image */}
      <div className="rounded-surface relative aspect-[16/9] w-full overflow-hidden bg-gray-900">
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
          <span className="shadow-xs rounded-inner text-label shrink-0 bg-[#15803D] px-2.5 py-0.5 font-semibold text-white">
            {collection.productCount} {t('collections.productsCount')}
          </span>
        </div>
      </div>

      {/* 2. Bottom Preview Section: "XEM NHANH SẢN PHẨM NỔI BẬT" */}
      <div className="flex flex-col gap-2 pt-3.5">
        <div className="text-[11px] font-semibold uppercase tracking-wider text-gray-400">
          {t('collections.quickPreview')}
        </div>

        {/* Product circle thumbnails */}
        <div className="flex items-center gap-2">
          {collection.previewThumbnails.length > 0 ? (
            collection.previewThumbnails.map((thumbUrl, idx) => (
              <div
                key={thumbUrl}
                className="shadow-2xs rounded-pill size-9 shrink-0 overflow-hidden border border-white bg-gray-100"
              >
                <img
                  src={thumbUrl}
                  alt={`Sản phẩm ${String(idx + 1)}`}
                  className="h-full w-full object-cover"
                />
              </div>
            ))
          ) : (
            <div className="text-label py-1 italic text-gray-400">
              {t('collections.emptyProducts')}
            </div>
          )}

          {/* Remaining count badge +N */}
          {collection.remainingProductCount > 0 && (
            <div className="rounded-pill text-label flex size-9 shrink-0 items-center justify-center bg-[#E8F5E9] font-bold text-[#15803D]">
              +{collection.remainingProductCount}
            </div>
          )}
        </div>
      </div>
    </Link>
  );
}
