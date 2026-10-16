import { ChevronRight } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import type { VendorCategoryItem } from '@/features/vendors/types';

export interface VendorSidebarFilterProps {
  categories?: VendorCategoryItem[] | undefined;
  isLoadingCategories?: boolean | undefined;
  selectedCategorySlug: string | undefined;
  onSelectCategory: (slug: string | undefined) => void;
  minPrice: number | undefined;
  maxPrice: number | undefined;
  onApplyPriceFilter: (min: number | undefined, max: number | undefined) => void;
}

export function VendorSidebarFilter({
  categories = [],
  isLoadingCategories = false,
  selectedCategorySlug,
  onSelectCategory,
  minPrice,
  maxPrice,
  onApplyPriceFilter,
}: VendorSidebarFilterProps) {
  const { t } = useTranslation('vendor');

  const [minInput, setMinInput] = useState<string>(
    minPrice !== undefined ? String(minPrice / 1000) : '',
  );
  const [maxInput, setMaxInput] = useState<string>(
    maxPrice !== undefined ? String(maxPrice / 1000) : '',
  );

  const handleApplyPrice = (e: React.SyntheticEvent<HTMLFormElement>) => {
    e.preventDefault();
    const minVal = minInput ? Number(minInput) * 1000 : undefined;
    const maxVal = maxInput ? Number(maxInput) * 1000 : undefined;
    onApplyPriceFilter(minVal, maxVal);
  };

  return (
    <aside className="w-full space-y-6 lg:w-56 lg:shrink-0">
      {/* 1. Category Section */}
      <div>
        <h3 className="mb-3 text-base font-bold text-gray-900">{t('sidebar.categories')}</h3>

        {isLoadingCategories ? (
          <div className="space-y-2">
            {[1, 2, 3, 4].map((i) => (
              <div key={i} className="h-8 w-full animate-pulse rounded-md bg-gray-100" />
            ))}
          </div>
        ) : (
          <div className="space-y-1">
            {/* Option: All categories */}
            <button
              type="button"
              onClick={() => {
                onSelectCategory(undefined);
              }}
              className={`flex w-full items-center gap-2 rounded-md px-3 py-1.5 text-xs font-medium transition-colors sm:text-sm ${
                selectedCategorySlug === undefined
                  ? 'bg-[#E8F5E9] font-bold text-[#1E4D2B]'
                  : 'text-gray-700 hover:bg-gray-100'
              }`}
            >
              <ChevronRight className="h-3.5 w-3.5 shrink-0 opacity-70" />
              <span className="truncate text-left">{t('sidebar.allCategories')}</span>
            </button>

            {/* List of categories specific to this vendor */}
            {categories.map((cat) => {
              const isSelected = selectedCategorySlug === cat.slug;
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => {
                    onSelectCategory(cat.slug);
                  }}
                  className={`flex w-full items-center justify-between gap-2 rounded-md px-3 py-1.5 text-xs font-medium transition-colors sm:text-sm ${
                    isSelected
                      ? 'bg-[#E8F5E9] font-bold text-[#1E4D2B]'
                      : 'text-gray-700 hover:bg-gray-100'
                  }`}
                >
                  <div className="flex items-center gap-2 truncate">
                    <ChevronRight className="h-3.5 w-3.5 shrink-0 opacity-70" />
                    <span className="truncate text-left">{cat.name}</span>
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* 2. Price Range Filter */}
      <div className="pt-2">
        <h3 className="mb-2.5 text-sm font-bold text-gray-900">{t('sidebar.priceRange')}</h3>

        <form onSubmit={handleApplyPrice} className="space-y-2.5">
          <div className="flex items-center gap-1.5">
            <input
              type="number"
              min="0"
              step="10"
              value={minInput}
              onChange={(e) => {
                setMinInput(e.target.value);
              }}
              placeholder="₫ Tối thiểu"
              className="w-full rounded-md border border-gray-300 bg-white px-2.5 py-1.5 text-xs text-gray-900 outline-none placeholder:text-gray-400 focus:border-[#1E4D2B]"
            />
            <span className="font-semibold text-gray-400">-</span>
            <input
              type="number"
              min="0"
              step="10"
              value={maxInput}
              onChange={(e) => {
                setMaxInput(e.target.value);
              }}
              placeholder="₫ Tối đa"
              className="w-full rounded-md border border-gray-300 bg-white px-2.5 py-1.5 text-xs text-gray-900 outline-none placeholder:text-gray-400 focus:border-[#1E4D2B]"
            />
          </div>

          <button
            type="submit"
            className="shadow-2xs w-full rounded-md bg-[#1E4D2B] py-2 text-xs font-semibold text-white transition-colors hover:bg-[#163820]"
          >
            {t('sidebar.apply')}
          </button>
        </form>
      </div>
    </aside>
  );
}
