import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';

import type { VendorCollectionDetailItem } from '@/features/vendors/types';

export interface VendorRelatedCollectionsProps {
  collections: VendorCollectionDetailItem['otherCollections'];
  vendorSlug: string;
}

export function VendorRelatedCollections({
  collections,
  vendorSlug,
}: VendorRelatedCollectionsProps) {
  const { t } = useTranslation('vendor');

  if (collections.length === 0) return null;

  return (
    <section className="mb-8 mt-12">
      <h2 className="text-heading sm:text-heading text-foreground mb-5 font-bold">
        {t('collections.otherCollections')}
      </h2>

      <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 md:grid-cols-3">
        {collections.map((col) => {
          const directCover =
            col.cover && typeof col.cover === 'object' && 'url' in col.cover
              ? (col.cover as { url: string }).url
              : null;
          const coverUrl = directCover ?? '/hero-tea-farm.png';

          return (
            <Link
              key={col.id}
              to={`/vendors/${vendorSlug}/collections/${col.slug}`}
              className="shadow-2xs rounded-surface hover:shadow-raised border-border group flex flex-col overflow-hidden border bg-white p-3 transition-all duration-200"
            >
              <div className="rounded-control bg-muted relative aspect-[16/9] w-full overflow-hidden">
                <img
                  src={coverUrl}
                  alt={col.title}
                  className="group-hover:scale-102 h-full w-full object-cover transition-transform duration-300"
                />
              </div>

              <div className="flex items-center justify-between px-1 pt-3">
                <h3 className="text-body sm:text-body text-foreground group-hover:text-primary truncate font-bold transition-colors">
                  {col.title}
                </h3>
                <span className="rounded-pill text-label bg-primary-50 text-primary shrink-0 px-2.5 py-0.5 font-semibold">
                  {col.productCount} {t('collections.productsCount')}
                </span>
              </div>
            </Link>
          );
        })}
      </div>
    </section>
  );
}
