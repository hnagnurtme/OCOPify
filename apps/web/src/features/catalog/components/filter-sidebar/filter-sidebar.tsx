import { Check, Filter, RotateCcw } from 'lucide-react';
import { useMemo } from 'react';

import { useCatalogFacets } from '@/features/catalog/api';
import type { CatalogFilterState } from '@/features/catalog/types';
import { cn } from '@/lib/utils';
import { Button, Divider } from '@/shared/ui';

import { PriceRangeFilter } from './price-range-filter';
import { RegionProvinceFilter } from './region-province-filter';
import { StarRatingFilter } from './star-rating-filter';

export interface FilterSidebarProps {
  filters: CatalogFilterState;
  totalResults: number;
  onToggleStar: (star: 3 | 4 | 5) => void;
  onSelectRegion: (regionCode: string) => void;
  onToggleProvince: (provinceCode: string) => void;
  onApplyPriceRange: (min?: number, max?: number) => void;
  onResetAll: () => void;
  onApplyFilters?: () => void;
  className?: string | undefined;
}

export function FilterSidebar({
  filters,
  totalResults,
  onToggleStar,
  onSelectRegion,
  onToggleProvince,
  onApplyPriceRange,
  onResetAll,
  onApplyFilters,
  className,
}: FilterSidebarProps) {
  const { data: facets } = useCatalogFacets(filters);

  const starCounts = useMemo(
    () => (facets ? Object.fromEntries(facets.stars.map((s) => [s.value, s.count])) : undefined),
    [facets],
  );
  const provinceCounts = useMemo(
    () => (facets ? Object.fromEntries(facets.provinces.map((p) => [p.code, p.count])) : undefined),
    [facets],
  );

  return (
    <aside
      className={cn(
        'bg-background border-border/60 rounded-surface shadow-xs flex flex-col gap-6 border p-4 sm:p-5',
        className,
      )}
    >
      {/* 1. Header */}
      <div className="border-border/40 flex items-center justify-between border-b pb-3">
        <div className="flex items-center gap-2">
          <Filter className="text-primary size-5" />
          <h2 className="text-body text-foreground font-bold">Bộ Lọc Nâng Cao</h2>
        </div>

        <button
          type="button"
          onClick={onResetAll}
          className="text-muted-foreground hover:text-primary text-caption flex cursor-pointer items-center gap-1 font-semibold transition-colors"
        >
          <RotateCcw className="size-3" />
          <span>Đặt lại</span>
        </button>
      </div>

      {/* 2. Star Rating Filter */}
      <StarRatingFilter
        selectedStars={filters.stars}
        onToggleStar={onToggleStar}
        facetCounts={starCounts}
      />

      <Divider />

      {/* 3. Region & Province Filter */}
      <RegionProvinceFilter
        selectedRegion={filters.region}
        selectedProvinces={filters.provinces}
        onSelectRegion={onSelectRegion}
        onToggleProvince={onToggleProvince}
        provinceCounts={provinceCounts}
      />

      <Divider />

      {/* 4. Price Range Filter */}
      <PriceRangeFilter
        minPrice={filters.minPrice}
        maxPrice={filters.maxPrice}
        onApplyPrice={onApplyPriceRange}
      />

      {/* 5. Action CTA buttons matching Figma Node 306:12670 */}
      <div className="flex flex-col gap-2.5 pt-2">
        <Button
          type="button"
          variant="primary"
          onClick={onApplyFilters}
          className="rounded-surface shadow-raised flex items-center justify-center gap-2 py-2.5 font-bold"
        >
          <Check className="size-4" />
          <span>Áp Dụng Bộ Lọc ({String(totalResults)})</span>
        </Button>

        <Button
          type="button"
          variant="outline"
          onClick={onResetAll}
          className="rounded-surface text-caption py-2 font-semibold"
        >
          Thiết Lập Lại Tất Cả
        </Button>
      </div>
    </aside>
  );
}
