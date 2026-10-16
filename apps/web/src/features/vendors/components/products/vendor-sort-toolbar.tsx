import { ChevronRight } from 'lucide-react';
import { useTranslation } from 'react-i18next';

import type { ProductSortOption } from '@/features/vendors/types';

export interface VendorSortToolbarProps {
  currentSort: ProductSortOption;
  onSortChange: (sort: ProductSortOption) => void;
}

export function VendorSortToolbar({ currentSort, onSortChange }: VendorSortToolbarProps) {
  const { t } = useTranslation('vendor');

  const handlePriceClick = () => {
    if (currentSort === 'price_asc') {
      onSortChange('price_desc');
    } else {
      onSortChange('price_asc');
    }
  };

  const isPriceActive = currentSort === 'price_asc' || currentSort === 'price_desc';

  return (
    <div className="mb-6 flex flex-wrap items-center gap-2.5">
      <span className="text-label sm:text-body mr-1 font-medium text-gray-500">
        {t('sort.sortBy')}:
      </span>

      {/* 1. Phổ biến */}
      <button
        type="button"
        onClick={() => {
          onSortChange('popular');
        }}
        className={`rounded-control text-label sm:text-body px-4 py-1.5 font-semibold transition-colors ${
          currentSort === 'popular'
            ? 'bg-[#1E4D2B] text-white'
            : 'border border-gray-200 bg-white text-gray-700 hover:bg-gray-50'
        }`}
      >
        {t('sort.popular')}
      </button>

      {/* 2. Mới nhất */}
      <button
        type="button"
        onClick={() => {
          onSortChange('newest');
        }}
        className={`rounded-control text-label sm:text-body px-4 py-1.5 font-semibold transition-colors ${
          currentSort === 'newest'
            ? 'bg-[#1E4D2B] text-white'
            : 'border border-gray-200 bg-white text-gray-700 hover:bg-gray-50'
        }`}
      >
        {t('sort.newest')}
      </button>

      {/* 3. Bán chạy */}
      <button
        type="button"
        onClick={() => {
          onSortChange('bestselling');
        }}
        className={`rounded-control text-label sm:text-body px-4 py-1.5 font-semibold transition-colors ${
          currentSort === 'bestselling'
            ? 'bg-[#1E4D2B] text-white'
            : 'border border-gray-200 bg-white text-gray-700 hover:bg-gray-50'
        }`}
      >
        {t('sort.bestSelling')}
      </button>

      {/* 4. Giá: > */}
      <button
        type="button"
        onClick={handlePriceClick}
        className={`rounded-control text-label sm:text-body flex items-center gap-1 border px-4 py-1.5 font-semibold transition-colors ${
          isPriceActive
            ? 'border-[#1E4D2B] bg-[#1E4D2B] text-white'
            : 'border-gray-200 bg-white text-gray-700 hover:bg-gray-50'
        }`}
      >
        <span>
          {currentSort === 'price_desc'
            ? t('sort.priceDesc')
            : currentSort === 'price_asc'
              ? t('sort.priceAsc')
              : t('sort.price')}
        </span>
        <ChevronRight className="size-3.5 opacity-70" />
      </button>
    </div>
  );
}
