import { useTranslation } from 'react-i18next';

import { VendorPagination } from '@/features/vendors/components/shared/vendor-pagination';
import type { VendorCollectionItem } from '@/features/vendors/types';

import { VendorCollectionCard } from './vendor-collection-card';

export interface VendorCollectionsListProps {
  collections: VendorCollectionItem[] | undefined;
  isLoading: boolean;
  vendorSlug: string;
  currentPage: number;
  totalPages: number;
  onPageChange: (page: number) => void;
}

export function VendorCollectionsList({
  collections,
  isLoading,
  vendorSlug,
  currentPage,
  totalPages,
  onPageChange,
}: VendorCollectionsListProps) {
  const { t } = useTranslation('vendor');

  if (isLoading) {
    return (
      <div className="grid grid-cols-1 gap-6 py-4 md:grid-cols-2">
        {[1, 2, 3, 4, 5, 6].map((i) => (
          <div
            key={i}
            className="rounded-surface aspect-[16/11] w-full animate-pulse bg-gray-100"
          />
        ))}
      </div>
    );
  }

  if (!collections || collections.length === 0) {
    return (
      <div className="py-16 text-center text-gray-500">
        <p className="text-base font-semibold">{t('collections.empty')}</p>
      </div>
    );
  }

  return (
    <div className="py-2">
      <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
        {collections.map((collection) => (
          <VendorCollectionCard
            key={collection.id}
            collection={collection}
            vendorSlug={vendorSlug}
          />
        ))}
      </div>

      <VendorPagination
        currentPage={currentPage}
        totalPages={totalPages}
        onPageChange={onPageChange}
      />
    </div>
  );
}
